import { note, page, until } from "../tools.ts";

/** From the start page to the first school: adds subjects, renames the last one there and deletes it. */
export async function subjects(view: Bun.WebView, who: string, names: string[]) {
  const { pictures, shows } = page(view);
  const listed = () => view.evaluate<string>("[...document.querySelectorAll('.records .subject')].map((name) => name.textContent).join()");
  const becomes = async (what: string, wanted: (now: string) => boolean) => {
    note(`ok    ${who} ${what}: ${JSON.stringify(await until(`${who} ${what}`, async () => { const now = await listed(); return wanted(now) ? now : undefined; }))}`);
  };
  const focused = async (what: string, selector: string) => {
    await until(`${what} has the focus`, async () => (await view.evaluate<boolean>(`!!document.activeElement?.matches(${JSON.stringify(selector)})`)) || undefined);
    note(`ok    ${what} has the focus`);
  };

  await view.click(".schools tbody a");
  await shows("h1", "Fächer");
  await shows(".place", "Lindenschule");
  await until("the tab names the school", async () => (await view.evaluate<boolean>("document.title === 'Lindenschule · Klassenzeit'")) || undefined);
  await view.click(".head button");
  await focused("the name of the new subject", ".edit input");
  for (const name of names) {
    await view.type(name);
    await view.press("Enter");
  }
  for (const name of names) await becomes(`adds ${name} without waiting`, (now) => now.split(",").includes(name));
  await view.type(names[0]!);
  await view.press("Enter");
  await shows(".edit [role=alert]", "Dieses Fach gibt es schon.");
  await pictures(`subjects-${who.split(" ")[1]}`);

  if (who === "the admin") {
    await view.evaluate(`(() => { const now = fetch; window.fetch = (...all) => new Promise((done) => setTimeout(done, 300)).then(() => now(...all)); })()`);
    await view.evaluate("document.querySelector('.edit input').select()");
    for (const name of ["Chor", "Werken"]) {
      await view.type(name);
      await view.press("Enter");
    }
    await view.click(".edit [type=button]");
    await until("the panel closes once both are saved", async () => (await view.evaluate<boolean>("!document.querySelector('.edit') && /Chor.*Werken/.test(document.querySelector('.records').textContent)")) || undefined);
    note("ok    the panel closes once both are saved");
  }

  await view.click(".records tbody tr:last-child button");
  await focused("the name of the open subject", ".edit input");
  await view.evaluate("document.querySelector('.edit input').select()");
  await view.type("Zeichnen");
  await pictures(`rename-${who.split(" ")[1]}`);
  await view.press("Enter");
  await becomes("renames the last one", (now) => now.endsWith("Zeichnen"));
  await focused("the row of the renamed subject", ".records tbody tr:last-child button");
  await view.click(".records tbody tr:last-child button");
  await shows(".edit h2", "Zeichnen");
  await view.click(".edit .plain");
  await shows(".confirm", "Zeichnen löschen?");
  await view.click(".confirm .button:last-child");
  await becomes("deletes it", (now) => !now.includes("Zeichnen"));
}
