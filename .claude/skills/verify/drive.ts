#!/usr/bin/env bun
import { join, relative } from "node:path";
import { accounts, guessing } from "./flows/accounts.ts";
import { schools } from "./flows/schools.ts";
import { http, legal } from "./flows/server.ts";
import { admin, evidence, expect, keepTranscript, note, port, root, run, until, url } from "./tools.ts";

const doctorOnly = process.argv.includes("--doctor");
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
    backend: {
      type: "chrome",
      url: false,
      argv: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    },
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
  keepTranscript();
  console.log(`evidence in ${relative(process.cwd(), evidence)}`);
}
process.exit(failed ? 1 : 0);
