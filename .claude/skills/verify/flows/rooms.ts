import { page } from "../tools.ts";

/** On a school with subjects: adds a classroom and a gym, and changes the gym. */
export async function rooms(view: Bun.WebView) {
  const { open, pick, pictures, press, shows, write } = page(view);
  await open("/rooms");
  await shows("h1", "Räume");
  await press("Raum hinzufügen");
  await write("Name", "204");
  await press("Hinzufügen");
  await shows(".records tbody", "2041");
  await press("Raum hinzufügen");
  await write("Name", "Turnhalle");
  await write("Wie viele", "3");
  await pick("Fach hinzufügen", "Musik");
  await press("Hinzufügen");
  await shows(".records tbody tr:last-child", "TurnhalleMusik3");
  await press("Turnhalle");
  await pictures("rooms");
  await write("Name", "204");
  await press("Speichern");
  await shows(".edit [role=alert]", "Einen Raum mit diesem Namen gibt es schon.");
  await press("Abbrechen");
}
