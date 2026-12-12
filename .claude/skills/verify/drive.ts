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
  await counter(view);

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

async function counter(view: Bun.WebView) {
  const count = () => view.evaluate<string>("document.querySelector('#app div p:has(+ button)').textContent");
  const press = async (label: "+" | "-", wanted: string) => {
    const before = await count();
    await view.click(label === "-" ? "#app p + button" : "#app p + button + button");
    const after = await until(`count changes after ${label}`, async () => {
      const now = await count();
      return now === before ? undefined : now;
    }, 3_000);
    expect(`count after ${label}`, after, wanted);
  };

  expect("button labels", await view.evaluate("[...document.querySelectorAll('#app p + button, #app p + button + button')].map((b) => b.textContent).join(' ')"), "- +");
  expect("count at start", await count(), "0");
  await press("+", "1");
  await press("+", "2");
  await press("-", "1");
  await Bun.write(join(evidence, "counter.png"), await view.screenshot());
  await press("-", "0");
  await press("-", "-1");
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
  env: { ...process.env, KLASSENZEIT_ADDR: `127.0.0.1:${port}`, KLASSENZEIT_URL: url.slice(0, -1), DATABASE_URL: new URL(database, process.env.DATABASE_URL).href },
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
