import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { after, suggestion } from "./suggestion.ts";
import { SaveTerm, TimesFormMessage, TimesFormNoDeps } from "./TimesForm.ts";

const button = (name: string) => HtmlLocator.role("button", { name });
const week = [1, 2, 3, 4, 5];
const initial = {
  starts: "2026-08-01",
  ends: "2027-01-31",
  periods: [{ number: 1, starts: "08:00", ends: "08:45", weekdays: week }],
};

describe("TimesForm", () => {
  it.effect("changes times and days, adds a lesson and saves all of it", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TimesFormNoDeps, {
        school: 1,
        stored: initial,
        entered: [],
      });
      s.type(HtmlLocator.label("Ende der 1. Stunde"), "08:50")
        .click(button("Freitag, 1. Stunde findet statt"))
        .click(button("Stunde hinzufügen"))
        .click(button("Speichern"))
        .expectExact(SaveTerm);
      assert.deepStrictEqual(s.pending[0]?.command.args, {
        school: 1,
        term: {
          ...initial,
          periods: [
            { number: 1, starts: "08:00", ends: "08:50", weekdays: [1, 2, 3, 4] },
            { number: 2, starts: "08:50", ends: "09:35", weekdays: week },
          ],
        },
      });
      s.resolve(SaveTerm, TimesFormMessage.FailedSaveTerm({ reason: "No." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("No.")
        .click(button("Letzte Stunde entfernen"))
        .click(button("Speichern"))
        .resolve(SaveTerm, TimesFormMessage.SucceededSaveTerm())
        .expect(HtmlLocator.role("status"))
        .toHaveText("Gespeichert");
    }),
  );

  it.effect("says when a teacher's absence goes with a lesson", () =>
    Effect.gen(function* () {
      const entered = [{ weekday: 5, period: 1 }];
      const s = yield* HtmlScene.make(TimesFormNoDeps, { school: 1, stored: initial, entered });
      const notice = Locator.text("geht dieser Eintrag verloren");
      s.expect(notice)
        .toBeAbsent()
        .click(button("Freitag, 1. Stunde findet statt"))
        .expect(notice)
        .toExist();
    }),
  );

  it.effect("toggles a whole weekday column at once", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TimesFormNoDeps, {
        school: 1,
        stored: initial,
        entered: [],
      });
      const friday = button("Freitag, 1. Stunde findet statt");
      s.expect(friday)
        .toHaveAttribute("aria-pressed", "true")
        .click(button("Ganzen Freitag umschalten"))
        .expect(friday)
        .toHaveAttribute("aria-pressed", "false")
        .click(button("Ganzen Freitag umschalten"))
        .expect(friday)
        .toHaveAttribute("aria-pressed", "true");
    }),
  );

  it.effect("suggests times to a school that has none", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TimesFormNoDeps, { school: 1, stored: null, entered: [] });
      s.expect(HtmlLocator.label("Beginn der 6. Stunde")).toHaveValue("12:25");
    }),
  );

  it("suggests the half-year that runs", () => {
    for (const [today, starts, ends] of [
      ["2026-12-13", "2026-08-01", "2027-01-31"],
      ["2027-01-31", "2026-08-01", "2027-01-31"],
      ["2027-02-01", "2027-02-01", "2027-07-31"],
      ["2027-08-01", "2027-08-01", "2028-01-31"],
    ]) {
      const term = suggestion(new Date(`${today}T12:00`));
      assert.deepStrictEqual([term.starts, term.ends], [starts, ends]);
    }
  });

  it("puts a new lesson after the last one, within the day", () => {
    assert.deepStrictEqual(after("12:25"), { starts: "12:25", ends: "13:10" });
    assert.deepStrictEqual(after("23:30"), { starts: "23:30", ends: "23:59" });
  });
});
