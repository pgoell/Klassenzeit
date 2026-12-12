import { expect, note, page, until } from "../tools.ts";

const words = "Bei uns gibt es eine nullte Stunde.";

/** From the page of a school: writes and says something, and comes back to unsent words. */
export async function giveFeedback(view: Bun.WebView) {
  const { pictures, press, shows } = page(view);
  const button = ".bar .button.quiet:not(.avatar + *)";
  await view.click(button);
  await shows(".popup h2", "Was passt nicht?");
  await view.click(".popup [type=submit]");
  await shows(".popup [role=alert]", "Bitte schreiben Sie etwas, oder nehmen Sie etwas auf.");
  await view.click(".popup textarea");
  await view.type(words);
  await press("Sprachnachricht aufnehmen");
  await shows(".popup .recording", "Aufnahme beenden (0:01)");
  await pictures("feedback-recording");
  await view.press("Escape");
  await until("the dialog is gone", async () => (await view.evaluate<boolean>("!document.querySelector('.popup')")) || undefined);
  await view.click(button);
  expect("words kept after Escape", await view.evaluate("document.querySelector('.popup textarea').value"), words);
  await shows(".popup .sound", "Aufnahme löschen");
  note("ok    closing the dialog ends the recording and keeps it");
  await pictures("feedback-recorded");
  await view.evaluate("document.querySelector('footer a').click()");
  await shows("h1", "Impressum");
  await view.evaluate("history.back()");
  await until("the page of the school", async () => (await view.evaluate<boolean>(`!!document.querySelector("${button}")`)) || undefined);
  await view.click(button);
  expect("words kept after another page", await view.evaluate("document.querySelector('.popup textarea').value"), words);
  await press("Sprachnachricht aufnehmen");
  await shows(".popup .recording", "Aufnahme beenden (0:01)");
  await press("Aufnahme beenden (0:01)");
  await shows(".popup .sound", "Aufnahme löschen");
  await press("Abschicken");
  await shows(".popup [role=status]", "Danke!");
  await view.press("Escape");
  await until("the dialog is gone", async () => (await view.evaluate<boolean>("!document.querySelector('.popup')")) || undefined);
}

/** From the start page of the admin, who reads the one piece of feedback, plays it and deletes it. */
export async function readFeedback(view: Bun.WebView, planner: string) {
  const { pictures, press, shows } = page(view);
  await view.click('.head a[href="/feedback"]');
  await shows(".feedback .words", words);
  await shows(".feedback .state", `${planner} · Lindenschule · /schools/`);
  await press("Anhören");
  const seconds = await until("the recording plays", async () => (await view.evaluate<number>("document.querySelector('.feedback audio').currentTime")) || undefined);
  note(`ok    the recording plays: ${seconds} s after a moment`);
  await pictures("feedback-admin");
  await press("Löschen");
  await shows(".start", "Noch hat niemand etwas geschrieben.");
  await view.click(".bar .brand");
  await shows("h1", "Schulen");
}
