import { note, page, until } from "../tools.ts";

/** On a school with subjects and times: adds teachers, changes one and deletes one. */
export async function teachers(view: Bun.WebView) {
  const { open, pick, pictures, press, shows, write } = page(view);
  await open("/teachers");
  await shows("h1", "Lehrkräfte");
  for (const [name, hours] of [["Yilmaz", "25"], ["Adler", "13,5"]] as const) {
    await press("Lehrkraft hinzufügen");
    await press("Hinzufügen");
    await shows(".edit [role=alert]", "Bitte geben Sie einen Namen ein.");
    await write("Name", name);
    await write("Deputat", hours);
    await pick("Fach hinzufügen", "Deutsch");
    await press("Hinzufügen");
    await shows(".records tbody", name);
  }
  await shows(".records tbody tr", "AdlerAdlDeutsch13,5Immer da");

  await press("Yilmaz");
  await pick("Fach hinzufügen", "Musik");
  for (const lesson of [5, 6, 7]) await view.click(`.presence [aria-label="Dienstag, ${lesson}. Stunde verfügbar"]`);
  await pictures("teachers");
  await press("Speichern");
  await shows(".records tbody tr:last-child", "Di ab 5. Std.");
  await until("the row has the focus", async () => (await view.evaluate<boolean>("document.activeElement?.textContent === 'Yilmaz'")) || undefined);
  note("ok    the row of the saved teacher has the focus");

  await press("Adler");
  await write("Kürzel", "Yil");
  await press("Speichern");
  await shows(".edit [role=alert]", "Dieses Kürzel hat schon eine andere Lehrkraft.");
  await press("Löschen");
  await shows(".confirm", "Adler endgültig löschen?");
  await view.click(".confirm .button:last-child");
  await until("Adler is gone", async () => (await view.evaluate<boolean>("document.querySelectorAll('.records tbody tr').length === 1 && !document.querySelector('.edit')")) || undefined);
  note("ok    a teacher is gone after the second click");
}
