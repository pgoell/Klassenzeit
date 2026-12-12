#!/usr/bin/env bun
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join, relative } from "node:path";

const root = join(import.meta.dir, "../../..");
const evidence = join(root, "target/verify", new Date().toISOString().replace(/[:.]/g, "-"));
const doctorOnly = process.argv.includes("--doctor");
mkdirSync(evidence, { recursive: true });

const transcript: string[] = [];
function note(line: string) {
  console.log(line);
  transcript.push(line);
}

function expect(what: string, actual: unknown, wanted: unknown) {
  if (actual !== wanted) {
    throw new Error(`${what}: got ${JSON.stringify(actual)}, want ${JSON.stringify(wanted)}`);
  }
  note(`ok    ${what}: ${JSON.stringify(actual)}`);
}

function run(...cmd: string[]) {
  const { exitCode, stdout, stderr } = Bun.spawnSync(cmd, { cwd: root });
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
}

function freePort() {
  return new Promise<number>((resolve) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}

async function until<T>(what: string, read: () => Promise<T | undefined>, ms = 20_000): Promise<T> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const value = await read().catch(() => undefined);
    if (value !== undefined) return value;
    await Bun.sleep(50);
  }
  throw new Error(`${what}: not within ${ms} ms`);
}

async function http(url: string) {
  const health = await fetch(new URL("/api/health", url));
  expect("health route", `${health.status} ${await health.text()}`, "200 ok");
  expect("unknown API route", (await fetch(new URL("/api/gone", url))).status, 404);
  expect("a path the page routes gets the page", (await fetch(new URL("/some/route", url))).headers.get("content-type"), "text/html");
}

function page(view: Bun.WebView) {
  const read = (selector: string) =>
    view.evaluate<string | undefined>(`document.querySelector(${JSON.stringify(selector)})?.textContent`);
  return {
    read,
    /** Waits until an element that matches holds the text. */
    shows: async (selector: string, text: string) => {
      const found = await until(`${selector} shows "${text}"`, async () => {
        const now = await read(selector);
        return now?.includes(text) ? now : undefined;
      });
      note(`ok    ${selector}: ${JSON.stringify(found)}`);
    },
    fill: async (type: "email" | "password", text: string) => {
      await until(`${type} input`, async () => (await view.evaluate<boolean>(`!!document.querySelector("input[type=${type}]:enabled")`)) || undefined);
      await view.evaluate(`document.querySelector("input[type=${type}]").select()`);
      await view.click(`input[type=${type}]`);
      await view.evaluate(`document.querySelector("input[type=${type}]").select()`);
      await view.type(text);
    },
    submit: () => view.click("button[type=submit]"),
    picture: async (name: string) => void (await Bun.write(join(evidence, name), await view.screenshot())),
    /** The page as it is on a phone too, as `<name>-phone.png`. */
    pictures: async (name: string) => {
      for (const [suffix, width, height] of [["-phone", 390, 844], ["", 1280, 900]] as const) {
        await view.resize(width, height);
        await Bun.write(join(evidence, `${name}${suffix}.png`), await view.screenshot());
      }
    },
  };
}

async function mailedLink(email: string, subject: string) {
  const query = encodeURIComponent(`to:${email} subject:"${subject}"`);
  const id = await until(`a mail "${subject}"`, async () => {
    const found = await (await fetch(`${mailbox}/api/v1/search?query=${query}`)).json();
    return found.messages[0]?.ID as string | undefined;
  });
  const { Text } = await (await fetch(`${mailbox}/api/v1/message/${id}`)).json();
  note(`ok    mail to ${email}: ${JSON.stringify(subject)}`);
  return /http\S+/.exec(Text)![0];
}

async function accounts(view: Bun.WebView) {
  const { fill, picture, shows, submit } = page(view);
  const email = `ada-${Date.now()}@example.com`;
  const open = (path: string) => view.navigate(new URL(path, url).href);
  const startPage = async (after: string) => {
    await until(`the start page after ${after}`, async () => (await view.evaluate<boolean>("!!document.querySelector('.avatar') && !document.querySelector('.popup') && location.pathname === '/'")) || undefined);
    note(`ok    ${after} ends on the start page, logged in and with no dialog`);
  };

  await picture("landing.png");
  await view.click(".hero .button");
  await shows(".popup h2", "Registrieren");
  await view.click(".popup .aside a");
  await shows(".popup h2", "Anmelden");
  await view.press("Escape");
  await until("Escape closes the dialog", async () => (await view.evaluate<boolean>("!document.querySelector('.popup') && location.pathname === '/'")) || undefined);
  note("ok    Escape closes the dialog and leaves the start page");
  await view.click("header .button");
  await shows(".popup h2", "Anmelden");
  await view.press("Escape");
  await until("focus is back on the link that opened the dialog", async () => (await view.evaluate<boolean>("document.activeElement?.matches('header .button')")) || undefined);
  note("ok    closing the dialog gives focus back to the link that opened it");

  await open("/signup");
  await fill("email", email);
  await picture("sign-up.png");
  await submit();
  await shows("[role=status]", `Wir haben einen Link an ${email} geschickt`);
  const link = await mailedLink(email, "Finish signing up");
  await view.navigate(link);
  await fill("password", "too short");
  await submit();
  await shows("[role=alert]", "mindestens 12 Zeichen");
  await fill("password", "correct horse battery");
  await submit();
  await shows(`.avatar[title="${email}"] + button`, "Abmelden");
  await view.navigate(url);
  await shows(`.avatar[title="${email}"] + button`, "Abmelden");

  await view.click("header button");
  await shows("header .button", "Anmelden");

  await open("/forgot");
  await fill("email", email);
  await submit();
  await shows("[role=status]", `Wenn es zu ${email} ein Konto gibt`);
  await view.navigate(await mailedLink(email, "Choose a new password"));
  await fill("password", "staple battery horse");
  await submit();
  await shows(`.avatar[title="${email}"] + button`, "Abmelden");
  await view.click("header button");
  await shows("header .button", "Anmelden");

  await view.navigate(link);
  await fill("password", "correct horse battery");
  await submit();
  await shows("[role=alert]", "Dieser Link wurde schon benutzt");

  await open("/login");
  await fill("email", email);
  await fill("password", "correct horse battery");
  await submit();
  await shows("[role=alert]", "Die E-Mail-Adresse oder das Passwort ist falsch.");
  await picture("wrong-password.png");
  await fill("password", "staple battery horse");
  await submit();
  await startPage("logging in");

  for (const path of ["/login", "/signup"]) {
    await open(path);
    await startPage(`${path} while logged in`);
  }
  await open("/forgot");
  await shows(".popup h2", "Passwort vergessen?");
  await shows(`.avatar[title="${email}"] + button`, "Abmelden");
  await picture("forgot-logged-in.png");
  await view.click(".popup .aside a");
  await startPage('"Zur Anmeldung" while logged in');
  await view.click("header button");
  await shows("header .button", "Anmelden");
  expect("dialogs after logging out", await view.evaluate("document.querySelectorAll('.popup').length"), 0);
}

async function legal(view: Bun.WebView) {
  const { picture, shows } = page(view);
  const open = (path: string) => view.navigate(new URL(path, url).href);
  const pages = { impressum: "Impressum", datenschutz: "Datenschutz" };
  for (const [from, links] of [["/", "footer"], ["/password", "footer"], ["/some/route", "footer"], ["/login", ".popup"], ["/signup", ".popup"], ["/forgot", ".popup"]]) {
    for (const [path, title] of Object.entries(pages)) {
      await open(from!);
      const link = `${links} a[href="/${path}"]`;
      await until(`${link} on ${from}`, async () => (await view.evaluate<boolean>(`!!document.querySelector(${JSON.stringify(link)})`)) || undefined);
      await view.evaluate(`document.querySelector(${JSON.stringify(link)}).scrollIntoView()`);
      await view.click(link);
      await shows("h1", title);
      expect(`${from} leads to the top of`, await view.evaluate("`${location.pathname} ${scrollY} ${document.title}`"), `/${path} 0 ${title} · Klassenzeit`);
    }
  }
  for (const [device, width, height] of [["desktop", 1280, 800], ["phone", 360, 740]] as const) {
    await view.resize(width, height);
    await open("/");
    await shows(".hero h1", "Stundenplan");
    expect(`the links are in view on the ${device} landing page`, await view.evaluate("document.querySelector('footer').getBoundingClientRect().bottom <= innerHeight"), true);
    await picture(`landing-${device}.png`);
    await open("/signup");
    await shows(".popup .legal-links", "Datenschutz");
    await picture(`sign-up-${device}.png`);
    for (const path of Object.keys(pages)) {
      await open(`/${path}`);
      await shows("h1", pages[path as keyof typeof pages]);
      expect(`/${path} fits the ${device} width`, await view.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
      const tall = await view.evaluate<number>("document.documentElement.scrollHeight");
      await view.resize(width, Math.max(tall, height));
      await picture(`${path}-${device}.png`);
      await view.resize(width, height);
    }
  }
  const answers = await Promise.all(["/", "/datenschutz", "/api/session"].map((path) => fetch(new URL(path, url))));
  expect("cookies set without a login", answers.flatMap((answer) => answer.headers.getSetCookie()).length, 0);
  expect("local and session storage", await view.evaluate("localStorage.length + sessionStorage.length"), 0);
  expect("hosts that the page loads from", await view.evaluate("[...new Set(performance.getEntriesByType('resource').map((entry) => new URL(entry.name).host))].join() === location.host"), true);
}

async function guessing() {
  const guess = async () =>
    (await fetch(new URL("/api/session", url), {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "203.0.113.7" },
      body: JSON.stringify({ email: "nobody@example.com", password: "a wrong password" }),
    })).status;
  const answers = [];
  for (let n = 0; n < 21; n++) answers.push(await guess());
  expect("20 wrong passwords, then one more", `${new Set(answers.slice(0, 20)).size === 1 && answers[0]} ${answers[20]}`, "401 429");
}

const admin = `admin-${Date.now()}@example.com`;

/** A school from its creation by the admin until its planner is gone again. */
async function schools(view: Bun.WebView) {
  const { fill, pictures, shows, submit } = page(view);
  const planner = `lena-${Date.now()}@example.com`;
  const school = ".schools section:first-child";
  const signUp = async (email: string) => {
    await view.navigate(new URL("/signup", url).href);
    await fill("email", email);
    await submit();
    await view.navigate(await mailedLink(email, "Finish signing up"));
    await fill("password", "correct horse battery");
    await submit();
    await shows(`.avatar[title="${email}"] + button`, "Abmelden");
  };
  const logIn = async (email: string) => {
    await view.navigate(new URL("/login", url).href);
    await fill("email", email);
    await fill("password", "correct horse battery");
    await submit();
    await shows(`.avatar[title="${email}"] + button`, "Abmelden");
  };
  const logOut = async () => {
    await view.click("header button");
    await shows("header .button", "Anmelden");
  };

  await signUp(admin);
  await shows(".schools h2", "Schule anlegen");
  await view.click(".schools form button");
  await shows(".schools [role=alert]", "Bitte geben Sie den Namen der Schule ein.");
  await view.click(".schools input[type=text]");
  await view.type("Lindenschule");
  await view.evaluate(`(() => { const select = document.querySelector(".schools select"); select.value = "HE"; select.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await view.click(".schools form button");
  await shows(`${school} h2`, "Lindenschule");
  await shows(`${school} .state`, "Hessen");
  await fill("email", planner);
  await view.click(`${school} form button`);
  await shows(`${school} [role=alert]`, "Zu dieser Adresse gibt es noch kein Konto.");
  await logOut();

  await signUp(planner);
  await shows(".start", "Ihr Konto gehört noch zu keiner Schule.");
  await pictures("no-school");
  await logOut();

  await logIn(admin);
  await fill("email", planner);
  await view.click(`${school} form button`);
  await shows(`${school} li`, planner);
  await pictures("admin");
  await subjects(view, "the admin", ["Sport", "Ökonomie", "Deutsch"]);
  await logOut();

  await logIn(planner);
  await shows(`${school} h2`, "Lindenschule");
  expect("forms a planner sees", await view.evaluate("document.querySelectorAll('.start form').length"), 0);
  await pictures("planner");
  await subjects(view, "the planner", ["Musik"]);
  expect("buttons a planner sees to change the school", await view.evaluate("document.querySelectorAll('.actions').length"), 0);

  await view.evaluate("fetch('/api/session', { method: 'DELETE' }).then(() => dispatchEvent(new Event('focus')))");
  await shows("header .button", "Anmelden");
  note("ok    logging out in another tab empties this one when it comes to the front");

  const address = await view.evaluate<string>("location.href");
  await signUp(`stranger-${Date.now()}@example.com`);
  await view.navigate(address);
  await shows(".start", "Diese Schule gibt es nicht, oder Ihr Konto gehört nicht zu ihr.");
  await logOut();

  await logIn(admin);
  await shows(`${school} li`, planner);
  await view.click(`${school} li button`);
  await shows(`${school} .planners p`, "Noch plant niemand");

  await view.click(`${school} h2 a`);
  await shows(".actions", "Schule bearbeiten");
  await view.click(".actions button");
  await shows(".school form h2", "Schule bearbeiten");
  await pictures("edit-school");
  await view.evaluate("document.querySelector('.school form input').select()");
  await view.type("Talschule");
  await view.press("Enter");
  await shows("h1", "Talschule");
  await shows(".actions", "Schule bearbeiten");
  await view.click(".actions button:last-child");
  await shows(".confirm", "Talschule mit allen Fächern löschen?");
  await pictures("delete-school");
  await view.click(".confirm button");
  await shows("h1", "Talschule");
  await view.click(".actions button:last-child");
  await shows(".confirm", "Talschule mit allen Fächern löschen?");
  await view.click(".confirm button:last-child");
  await until("the start page after deleting the school", async () => (await view.evaluate<boolean>("location.pathname === '/' && !!document.querySelector('.schools') && document.querySelectorAll('.schools section').length === 1")) || undefined);
  note("ok    deleting the school ends on the start page, where it is gone");
  await logOut();
}

/** From the start page to the first school: adds subjects, renames the last one there and deletes it. */
async function subjects(view: Bun.WebView, who: string, names: string[]) {
  const { pictures, shows } = page(view);
  const listed = () => view.evaluate<string>("[...document.querySelectorAll('.rows span')].map((name) => name.textContent).join()");
  const becomes = async (what: string, wanted: (now: string) => boolean) => {
    note(`ok    ${who} ${what}: ${JSON.stringify(await until(`${who} ${what}`, async () => { const now = await listed(); return wanted(now) ? now : undefined; }))}`);
  };
  const focused = async (what: string, selector: string) => {
    await until(`${what} has the focus`, async () => (await view.evaluate<boolean>(`!!document.activeElement?.matches(${JSON.stringify(selector)})`)) || undefined);
    note(`ok    ${what} has the focus`);
  };

  await view.click(".schools section:first-child h2 a");
  await shows("h1", "Lindenschule");
  await shows(".subjects h2", "Fächer");
  await until("the tab names the school", async () => (await view.evaluate<boolean>("document.title === 'Lindenschule · Klassenzeit'")) || undefined);
  await view.click(".subjects > form input");
  for (const name of names) {
    await view.type(name);
    await view.press("Enter");
    await becomes(`adds ${name}`, (now) => now.split(",").includes(name));
  }
  await view.type(names[0]!);
  await view.press("Enter");
  await shows(".subjects > form [role=alert]", "Dieses Fach gibt es schon.");
  await pictures(`subjects-${who.split(" ")[1]}`);

  await view.click(".rows li:last-child button");
  await focused("the input of the rename", ".rows input");
  await view.evaluate("document.querySelector('.rows input').select()");
  await view.type("Zeichnen");
  await pictures(`rename-${who.split(" ")[1]}`);
  await view.press("Enter");
  await becomes("renames the last one", (now) => now.endsWith("Zeichnen"));
  await focused("the button that started the rename", ".rows li:last-child button");
  await view.click(".rows li:last-child button:last-child");
  await becomes("deletes it", (now) => !now.includes("Zeichnen"));
}

const mailbox = "http://127.0.0.1:58025";
const port = await freePort();
const url = `http://127.0.0.1:${port}/`;
for (const cmd of [["mise", "run", "services"], ["mise", "run", "fe:build"], ["cargo", "build", "--quiet"]]) {
  const { exitCode, stderr } = run(...cmd);
  if (exitCode !== 0) {
    console.error(`${cmd.join(" ")} failed\n${stderr}`);
    process.exit(1);
  }
}
const database = `verify_${port}_${Date.now()}`;
const psql = (sql: string) => run("docker", "compose", "exec", "-T", "postgres", "psql", "-qU", "postgres", "-c", sql);
psql(`CREATE DATABASE ${database}`);
const server = Bun.spawn(["target/debug/klassenzeit"], {
  cwd: root,
  env: { ...process.env, KLASSENZEIT_ADDR: `127.0.0.1:${port}`, KLASSENZEIT_URL: url.slice(0, -1), KLASSENZEIT_ADMIN: admin, DATABASE_URL: new URL(database, process.env.DATABASE_URL).href },
  stdout: Bun.file(join(evidence, "server.log")),
  stderr: Bun.file(join(evidence, "server.err.log")),
});
const pageErrors: string[] = [];
let failed = false;

try {
  note(`build ${run("git", "describe", "--always", "--dirty").stdout.trim()} at ${url}`);
  const html = await until("the server answers", async () => (await fetch(url)).text());
  expect("page title", /<title>(.*)<\/title>/.exec(html)?.[1], "Klassenzeit");

  await using view = new Bun.WebView({
    backend: { type: "chrome", url: false },
    console: (type, ...args) => {
      if (type === "error") pageErrors.push(args.map(String).join(" "));
    },
  });
  await view.navigate(url);
  await until("app renders", async () => (await view.evaluate<boolean>("!!document.querySelector('#app a')")) || undefined);
  note("ok    doctor: our server serves this checkout and the app renders");

  if (!doctorOnly) {
    await http(url);
    await accounts(view);
    await schools(view);
    await legal(view);
    await guessing();
  }
  expect("errors in the page console", pageErrors.join("\n"), "");
} catch (error) {
  failed = true;
  note(`FAIL  ${error instanceof Error ? error.message : error}`);
} finally {
  server.kill("SIGTERM");
  const exitCode = await server.exited;
  psql(`DROP DATABASE IF EXISTS ${database}`);
  if (exitCode !== 0) {
    failed = true;
    note(`FAIL  server exit code after SIGTERM: ${exitCode}`);
  }
  writeFileSync(join(evidence, "transcript.txt"), `${transcript.join("\n")}\n`);
  console.log(`evidence in ${relative(process.cwd(), evidence)}`);
}
process.exit(failed ? 1 : 0);
