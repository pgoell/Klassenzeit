import { page } from "../tools.ts";

/** On a school with subjects: adds a classroom and a gym, tries a name twice,
 * and adds a pool that is free in two lessons. */
export async function rooms(view: Bun.WebView) {
  const { choose, open, pick, pictures, press, shows, write } = page(view);
  await open("/rooms");
  await shows("h1", "Räume");
  await press("Raum hinzufügen");
  await write("Name", "204");
  await press("Hinzufügen");
  await shows(".records tbody", "2041 KlasseImmer");
  await press("Raum hinzufügen");
  await write("Name", "Turnhalle");
  await write("Wie viele", "3");
  await pick("Fach hinzufügen", "Musik");
  await press("Hinzufügen");
  await shows(".records tbody tr:last-child", "TurnhalleMusik3 Klassen");
  await press("Turnhalle");
  await pictures("rooms");
  await write("Name", "204");
  await press("Speichern");
  await shows(".edit [role=alert]", "Einen Raum mit diesem Namen gibt es schon.");
  await press("Abbrechen");
  await press("Raum hinzufügen");
  await write("Name", "Schwimmbad");
  await choose("Verfügbar", "Nur in bestimmten Stunden");
  for (const lesson of [3, 4]) await view.click(`.presence [aria-label="Dienstag, ${lesson}. Stunde verfügbar"]`);
  await press("Hinzufügen");
  await shows(".records tbody", "Schwimmbad1 KlasseDi 3., 4. Std.");
  const [x, y] = await view.evaluate<[number, number]>(`(() => { const week = document.querySelector(".records tbody tr:nth-child(2) .mini-week").getBoundingClientRect(); return [week.x + week.width / 2, week.y + week.height / 2]; })()`);
  await view.click(x, y);
  await shows(".edit h2", "Schwimmbad");
  await pictures("pool");
  await press("Abbrechen");
}
