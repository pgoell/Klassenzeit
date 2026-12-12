import { expect, note, page, until } from "../tools.ts";

/** From the page of a school: takes the suggested times, changes them and finds them again. */
export async function times(view: Bun.WebView) {
  const { pictures, press, shows } = page(view);
  const tab = async (name: string) => {
    const link = `.bar nav a[href$="${name}"]`;
    await view.evaluate(`document.querySelector('${link}').scrollIntoView()`);
    await view.click(link);
  };
  const last = () => view.evaluate<string>("[...document.querySelectorAll('.times input[type=time]')].slice(-2).map((one) => one.value).join()");

  await tab("/times");
  await shows("h1", "Zeiten");
  await shows(".times .state", "Das ist ein Vorschlag.");
  expect("lessons suggested", await view.evaluate("document.querySelectorAll('.times .cell').length"), 30);
  await press("Stunde hinzufügen");
  await view.click(".row:last-child .cell:last-child");
  expect("the new lesson", await last(), "13:10,13:55");
  await press("Speichern");
  await shows(".times [role=status]", "Gespeichert");
  await pictures("times");
  await view.navigate(await view.evaluate<string>("location.href"));
  await until("the times are there again", async () => (await last()) === "13:10,13:55" || undefined);
  expect("the last lesson on Friday", await view.evaluate("document.querySelector('.row:last-child .cell:last-child').ariaPressed"), "false");
  note("ok    the saved times are there after a reload");

  await tab("/1");
  await shows("h1", "Fächer");
  await view.evaluate(`(async () => {
    const school = "/api" + location.pathname;
    const { term } = await (await fetch(school + "/data")).json();
    term.periods[0].starts = "07:30";
    await fetch(school + "/term", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(term) });
  })()`);
  await tab("/times");
  await until("the times of someone else", async () => (await view.evaluate<boolean>("document.querySelector('.times input[type=time]').value === '07:30'")) || undefined);
  note("ok    the page shows what someone else has saved since");
  await tab("/1");
  await shows("h1", "Fächer");
}
