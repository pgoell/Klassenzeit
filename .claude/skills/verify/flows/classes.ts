import { page } from "../tools.ts";

/** On a school with everything else: adds a Stundentafel and a class, which then need their parts. */
export async function classes(view: Bun.WebView) {
  const { choose, open, pick, pictures, press, shows, write } = page(view);
  await open("/classes");
  await shows(".hint", "Legen Sie deshalb zuerst die Stundentafeln an.");
  await view.click(".hint a");
  await shows("h1", "Stundentafeln");
  await press("Stundentafel hinzufügen");
  await write("Von Klasse", "3");
  await write("bis Klasse", "4");
  await write("Deutsch", "6,5");
  await write("Musik", "1");
  await shows(".hours p", "Zusammen7,5");
  await press("Hinzufügen");
  await shows(".records tbody tr", "Grundschule, Klasse 3 und 4Deutsch 6,5Musik 17,5");
  await press("Grundschule, Klasse 3 und 4");
  await pictures("curricula");

  await open("/classes");
  await press("Klasse hinzufügen");
  await write("Name", "3a");
  await choose("Klassenraum", "204");
  await pick("Lehrkraft hinzufügen", "Yilmaz (Yil)");
  await press("Hinzufügen");
  await shows(".records tbody tr", "3aGrundschule, Klasse 3 und 4Yilmaz2047,5Deutsch 6,5, Musik 1");

  await press("Klasse hinzufügen");
  await write("Name", "3b");
  await pick("Fach anpassen", "Musik (1)");
  await write("Musik", "0");
  await pick("Fach anpassen", "Sport");
  await write("Sport", "3");
  await shows(".hours p", "Zusammen9,5");
  await press("Hinzufügen");
  await shows(
    ".records tbody tr:nth-child(2)",
    "3bGrundschule, Klasse 3 und 4 · angepasst9,5Deutsch 6,5, Sport 3",
  );
  await press("3b");
  await pictures("classes");

  await open("/rooms");
  await press("204");
  await press("Löschen");
  await view.click(".confirm .button:last-child");
  await shows(".edit [role=alert]", "Dieser Raum ist noch der Klassenraum einer Klasse.");
}
