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

function cli() {
  const build = run("cargo", "build", "--quiet");
  expect("cargo build exit code", build.exitCode, 0);
  const { exitCode, stdout } = run("target/debug/klassenzeit");
  expect("klassenzeit exit code", exitCode, 0);
  expect("klassenzeit stdout", stdout, "klassenzeit\n");
}

async function counter(view: Bun.WebView) {
  const count = () => view.evaluate<string>("document.querySelector('#app p').textContent");
  const press = async (label: "+" | "-", wanted: string) => {
    const before = await count();
    await view.click(`#app button:nth-of-type(${label === "-" ? 1 : 2})`);
    const after = await until(`count changes after ${label}`, async () => {
      const now = await count();
      return now === before ? undefined : now;
    }, 3_000);
    expect(`count after ${label}`, after, wanted);
  };

  expect("button labels", await view.evaluate("[...document.querySelectorAll('#app button')].map((b) => b.textContent).join(' ')"), "- +");
  expect("count at start", await count(), "0");
  await press("+", "1");
  await press("+", "2");
  await press("-", "1");
  await Bun.write(join(evidence, "counter.png"), await view.screenshot());
  await press("-", "0");
  await press("-", "-1");
}

const port = await freePort();
const url = `http://127.0.0.1:${port}/`;
const server = Bun.spawn(["mise", "run", "fe:dev", "--", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
  cwd: root,
  detached: true,
  stdout: Bun.file(join(evidence, "vite.log")),
  stderr: Bun.file(join(evidence, "vite.err.log")),
});
const pageErrors: string[] = [];
let failed = false;

try {
  note(`build ${run("git", "describe", "--always", "--dirty").stdout.trim()} at ${url}`);
  const html = await until("vite answers", async () => (await fetch(url)).text());
  expect("page title", /<title>(.*)<\/title>/.exec(html)?.[1], "klassenzeit");

  await using view = new Bun.WebView({
    backend: { type: "chrome", url: false },
    console: (type, ...args) => {
      if (type === "error") pageErrors.push(args.map(String).join(" "));
    },
  });
  await view.navigate(url);
  await until("app renders", async () => (await view.evaluate<boolean>("!!document.querySelector('#app p')")) || undefined);
  note("ok    doctor: our vite serves this checkout and the app renders");

  if (!doctorOnly) {
    cli();
    await counter(view);
  }
  expect("errors in the page console", pageErrors.join("\n"), "");
} catch (error) {
  failed = true;
  note(`FAIL  ${error instanceof Error ? error.message : error}`);
} finally {
  if (server.exitCode === null) process.kill(-server.pid, "SIGTERM");
  await server.exited;
  writeFileSync(join(evidence, "transcript.txt"), `${transcript.join("\n")}\n`);
  console.log(`evidence in ${relative(process.cwd(), evidence)}`);
}
process.exit(failed ? 1 : 0);
