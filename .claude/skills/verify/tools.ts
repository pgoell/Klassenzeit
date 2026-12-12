import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

export const root = join(import.meta.dir, "../../..");
export const evidence = join(root, "target/verify", new Date().toISOString().replace(/[:.]/g, "-"));
mkdirSync(evidence, { recursive: true });

const transcript: string[] = [];
export function note(line: string) {
  console.log(line);
  transcript.push(line);
}

export function expect(what: string, actual: unknown, wanted: unknown) {
  if (actual !== wanted) {
    throw new Error(`${what}: got ${JSON.stringify(actual)}, want ${JSON.stringify(wanted)}`);
  }
  note(`ok    ${what}: ${JSON.stringify(actual)}`);
}

export function run(...cmd: string[]) {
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

export async function until<T>(what: string, read: () => Promise<T | undefined>, ms = 20_000): Promise<T> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const value = await read().catch(() => undefined);
    if (value !== undefined) return value;
    await Bun.sleep(50);
  }
  throw new Error(`${what}: not within ${ms} ms`);
}

export function page(view: Bun.WebView) {
  const read = (selector: string) =>
    view.evaluate<string | undefined>(`document.querySelector(${JSON.stringify(selector)})?.textContent`);
  const fromMenu = async (menu: string, label: string, text: string) => {
    await until(`"${text}" in the menu "${label}"`, async () => (await view.evaluate<boolean>(`[...(${menu}?.options ?? [])].some((one) => one.text === ${JSON.stringify(text)})`)) || undefined);
    await view.evaluate(`(() => { const menu = ${menu}; menu.value = [...menu.options].find((one) => one.text === ${JSON.stringify(text)}).value; menu.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  };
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
    /** Clicks the button with this text, wherever it stands. */
    press: async (text: string) => {
      const marked = `[...document.querySelectorAll("button")].find((one) => one.textContent === ${JSON.stringify(text)} && !one.disabled)`;
      await until(`a button "${text}"`, async () => (await view.evaluate<boolean>(`!!${marked}`)) || undefined);
      await view.evaluate(`(document.querySelector("[data-press]")?.removeAttribute("data-press"), ${marked}.setAttribute("data-press", ""))`);
      await view.click("[data-press]");
    },
    /** Opens the page of the school whose address ends like this, through the bar. */
    open: async (end: string) => {
      const link = `.bar nav a[href$="${end}"]`;
      await until(`a link to ${end}`, async () => (await view.evaluate<boolean>(`!!document.querySelector('${link}')`)) || undefined);
      await view.evaluate(`document.querySelector('${link}').scrollIntoView()`);
      await view.click(link);
    },
    /** Replaces what stands in the input whose label starts like this. */
    write: async (label: string, text: string) => {
      const input = `[...document.querySelectorAll(".edit label")].find((one) => one.textContent.startsWith(${JSON.stringify(label)})).querySelector("input")`;
      await until(`an input "${label}"`, async () => (await view.evaluate<boolean>(`!!${input}`)) || undefined);
      await view.evaluate(`(${input}.focus(), ${input}.select())`);
      await view.type(text);
    },
    /** Chooses an entry of the menu that adds something, by its text. */
    pick: (label: string, text: string) => fromMenu(`document.querySelector('select[aria-label="${label}"]')`, label, text),
    /** Chooses an entry of a menu whose label starts like this, by its text. */
    choose: (label: string, text: string) =>
      fromMenu(`[...document.querySelectorAll(".edit label")].find((one) => one.textContent.startsWith(${JSON.stringify(label)}))?.querySelector("select")`, label, text),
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


/** Keeps what was noted so far with the rest of the evidence. */
export const keepTranscript = () => writeFileSync(join(evidence, "transcript.txt"), `${transcript.join("\n")}\n`);

export const port = await freePort();
export const url = `http://127.0.0.1:${port}/`;
export const admin = `admin-${Date.now()}@example.com`;
const mailbox = "http://127.0.0.1:58025";

export async function mailedLink(email: string, subject: string) {
  const query = encodeURIComponent(`to:${email} subject:"${subject}"`);
  const id = await until(`a mail "${subject}"`, async () => {
    const found = await (await fetch(`${mailbox}/api/v1/search?query=${query}`)).json();
    return found.messages[0]?.ID as string | undefined;
  });
  const { Text } = await (await fetch(`${mailbox}/api/v1/message/${id}`)).json();
  note(`ok    mail to ${email}: ${JSON.stringify(subject)}`);
  return /http\S+/.exec(Text)![0];
}
