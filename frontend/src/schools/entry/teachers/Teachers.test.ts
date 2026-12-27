import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { lessonsInShort } from "../record/lessons.ts";
import { RecordPanel, RecordPanelEvents } from "../record/RecordPanel.ts";
import { TeacherForm, TeacherFormEvents } from "./TeacherForm.ts";
import { TeachersPageNoDeps } from "./TeachersPage.ts";

const week = [1, 2, 3, 4, 5];
const periods = [1, 2, 3, 4].map((number) => ({
  number,
  starts: "08:00",
  ends: "08:45",
  weekdays: number === 4 ? [1, 2] : week,
}));
const adler = {
  id: 7,
  name: "Adler",
  short: "Adl",
  colour: null as string | null,
  hours: 13.5,
  subjects: [2],
  absences: [{ weekday: 2, period: 4 }],
};
const data = {
  colour_by: "subjects" as const,
  subjects: [
    { id: 1, name: "Deutsch" },
    { id: 2, name: "Musik" },
  ],
  classes: [],
  curricula: [],
  rooms: [],
  teachers: [adler],
  term: { starts: "2026-08-01", ends: "2027-01-31", periods },
};
const button = (name: string) => HtmlLocator.role("button", { name });

describe("TeachersPage", () => {
  it.effect("opens a teacher and closes the form again", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TeachersPageNoDeps, { school: 1 });
      s.loaded("data", data)
        .expect(Locator.text("13,5"))
        .toExist()
        .expect(Locator.text("Di 4. Std."))
        .toExist()
        .click(button("Adler"))
        .childEmit(TeacherForm, "7", TeacherFormEvents.Closed())
        .resolve(HtmlCommand.Focus, { found: true })
        .click(button("Lehrkraft hinzufügen"))
        .childEmit(TeacherForm, "new", TeacherFormEvents.Closed())
        .resolve(HtmlCommand.Focus, { found: true });
    }),
  );

  it.effect("opens nothing else while a teacher waits for the server", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TeachersPageNoDeps, { school: 1 });
      s.loaded("data", data)
        .click(button("Adler"))
        .childEmit(TeacherForm, "7", TeacherFormEvents.ChangedWaiting({ waiting: true }))
        .expect(button("Adler"))
        .toBeAbsent()
        .expect(button("Lehrkraft hinzufügen"))
        .toBeAbsent()
        .childEmit(TeacherForm, "7", TeacherFormEvents.ChangedWaiting({ waiting: false }))
        .click(button("Adler"));
    }),
  );

  it.effect("asks for the times first", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TeachersPageNoDeps, { school: 1 });
      s.loaded("data", { ...data, teachers: [], term: null })
        .expect(HtmlLocator.role("link", { name: "Zeiten" }))
        .toHaveAttribute("href", "/schools/1/times")
        .expect(button("Lehrkraft hinzufügen"))
        .toBeAbsent();
    }),
  );

  it.effect("filters long lists by name or subject", () =>
    Effect.gen(function* () {
      const many = [
        adler,
        ...[1, 2, 3, 4, 5].map((n) => ({
          ...adler,
          id: 10 + n,
          name: `Lehrkraft ${n}`,
          short: `L${n}`,
          subjects: [1],
        })),
      ];
      const s = yield* HtmlScene.make(TeachersPageNoDeps, { school: 1 });
      s.loaded("data", { ...data, teachers: many })
        .type(HtmlLocator.label("Lehrkräfte durchsuchen"), "Musik")
        .expect(button("Adler"))
        .toExist()
        .expect(button("Lehrkraft 1"))
        .toBeAbsent()
        .click(button("Zurücksetzen"))
        .expect(button("Lehrkraft 1"))
        .toExist();
    }),
  );

  it.effect("shows the teacher's chosen colour and uncoloured subjects in teacher mode", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TeachersPageNoDeps, { school: 1 });
      s.loaded("data", {
        ...data,
        colour_by: "teachers",
        teachers: [{ ...adler, colour: "#d6eed1" }],
      })
        .expect(Locator.text("Adler"))
        .toHaveAttribute("style", "background:#d6eed1")
        .expect(Locator.text("Musik"))
        .toHaveAttribute("style", false);
    }),
  );
});

describe("TeacherForm", () => {
  it.effect("says what is missing", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TeacherForm, { school: 1, data, teacher: null });
      s.childEmit(RecordPanel, RecordPanelEvents.Submitted())
        .expect(Locator.text("Bitte geben Sie einen Namen ein."))
        .toExist()
        .type(HtmlLocator.label("Deputat (Stunden pro Woche)"), "viele")
        .expect(Locator.text("Bitte geben Sie eine Zahl wie 25 oder 13,5 ein."))
        .toExist();
    }),
  );

  it.effect("suggests a Kürzel until another one is typed", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TeacherForm, { school: 1, data, teacher: null });
      const name = HtmlLocator.label("Name");
      const short = HtmlLocator.label("Kürzel");
      s.type(name, "Yilmaz")
        .expect(short)
        .toHaveValue("Yil")
        .type(short, "YZ")
        .type(name, "Yildiz")
        .expect(short)
        .toHaveValue("YZ");
    }),
  );
});

describe("TeacherForm of a saved teacher", () => {
  it.effect("keeps the Kürzel when the name is corrected", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TeacherForm, { school: 1, data, teacher: adler });
      s.type(HtmlLocator.label("Name"), "Meier")
        .expect(HtmlLocator.label("Kürzel"))
        .toHaveValue("Adl");
    }),
  );
  it.effect("toggles a whole weekday at once", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(TeacherForm, { school: 1, data, teacher: adler });
      const monFirst = HtmlLocator.role("button", { name: "Montag, 1. Stunde verfügbar" });
      const monFourth = HtmlLocator.role("button", { name: "Montag, 4. Stunde verfügbar" });
      s.expect(monFirst)
        .toHaveAttribute("aria-pressed", "true")
        .click(button("Ganzen Montag umschalten"))
        .expect(monFirst)
        .toHaveAttribute("aria-pressed", "false")
        .expect(monFourth)
        .toHaveAttribute("aria-pressed", "false")
        .click(button("Ganzen Montag umschalten"))
        .expect(monFirst)
        .toHaveAttribute("aria-pressed", "true")
        .expect(monFourth)
        .toHaveAttribute("aria-pressed", "true");
    }),
  );

  it.effect("lets planners pick a teacher's colour only when the school colours teachers", () =>
    Effect.gen(function* () {
      const bySubjects = yield* HtmlScene.make(TeacherForm, { school: 1, data, teacher: adler });
      bySubjects.expect(button("Keine Farbe")).toBeAbsent();

      const byTeachers = yield* HtmlScene.make(TeacherForm, {
        school: 1,
        data: { ...data, colour_by: "teachers" },
        teacher: { ...adler, colour: "#fce7b2" },
      });
      const yellow = button("Gelb");
      const none = button("Keine Farbe");
      byTeachers
        .expect(yellow)
        .toHaveAttribute("aria-pressed", "true")
        .click(none)
        .expect(none)
        .toHaveAttribute("aria-pressed", "true")
        .expect(yellow)
        .toHaveAttribute("aria-pressed", "false");
    }),
  );
});

describe("lessonsInShort", () => {
  it("names whole days, late lessons and single ones", () => {
    const away = (...lessons: Array<[number, number]>) =>
      lessonsInShort(
        lessons.map(([weekday, period]) => ({ weekday, period })),
        periods,
      );
    assert.strictEqual(away(), "");
    assert.strictEqual(away([3, 1], [3, 2], [3, 3]), "Mi");
    assert.strictEqual(away([1, 3], [1, 4], [2, 1]), "Mo ab 3. Std., Di 1. Std.");
    assert.strictEqual(away([1, 1], [1, 3]), "Mo 1., 3. Std.");
    const saturday = { number: 1, starts: "08:00", ends: "08:45", weekdays: [6] };
    assert.strictEqual(lessonsInShort([{ weekday: 6, period: 1 }], [saturday]), "Sa");
  });
});
