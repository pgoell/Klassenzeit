import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { RecordPanel, RecordPanelEvents } from "../record/RecordPanel.ts";
import { ClassesPageNoDeps } from "./ClassesPage.ts";
import { ClassForm, ClassFormEvents } from "./ClassForm.ts";
import { CurriculaPageNoDeps } from "./CurriculaPage.ts";
import { CurriculumForm } from "./CurriculumForm.ts";
import { nameOf, sumOf } from "./curricula.ts";

const third = {
  id: 5,
  track: "Grundschule",
  first_grade: 3,
  last_grade: 4,
  subjects: [
    { subject: 1, hours: 6.5 },
    { subject: 2, hours: 1 },
  ],
};
const data = {
  colour_by: "subjects" as const,
  subjects: [
    { id: 1, name: "Deutsch" },
    { id: 2, name: "Musik" },
  ],
  classes: [{ id: 9, name: "3a", curriculum: 5, room: 4, teachers: [7] }],
  curricula: [third],
  rooms: [{ id: 4, name: "204", units_at_once: 1, subjects: [], lessons: null }],
  teachers: [
    {
      id: 7,
      name: "Adler",
      short: "Adl",
      colour: "#d3e7fc",
      hours: 25,
      subjects: [],
      absences: [],
    },
  ],
  term: { starts: "2026-08-01", ends: "2027-01-31", periods: [] },
};
const button = (name: string) => HtmlLocator.role("button", { name });

describe("ClassesPage", () => {
  it.effect("names what belongs to a class, and opens it", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(ClassesPageNoDeps, { school: 1 });
      s.loaded("data", data);
      for (const text of ["Adler", "204", "Grundschule, Klasse 3 und 4", "Deutsch 6,5, Musik 1"]) {
        s.expect(Locator.text(text)).toExist();
      }
      s.click(button("3a"))
        .childEmit(ClassForm, "9", ClassFormEvents.Closed())
        .resolve(HtmlCommand.Focus, { found: true });
    }),
  );

  it.effect("uses teacher colours and a plain hours bar when colouring by teachers", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(ClassesPageNoDeps, { school: 1 });
      s.loaded("data", { ...data, colour_by: "teachers" })
        .expect(Locator.text("7,5"))
        .toExist()
        .expect(Locator.text("Deutsch 6,5, Musik 1"))
        .toBeAbsent()
        .expect(Locator.text("Adler"))
        .toHaveAttribute("style", "background:#d3e7fc");
    }),
  );

  it.effect("asks for a Stundentafel first", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(ClassesPageNoDeps, { school: 1 });
      s.loaded("data", { ...data, classes: [], curricula: [] })
        .expect(HtmlLocator.role("link", { name: "Stundentafeln" }))
        .toHaveAttribute("href", "/schools/1/curricula")
        .expect(button("Klasse hinzufügen"))
        .toBeAbsent();
    }),
  );
});

describe("ClassForm", () => {
  it.effect("takes the only Stundentafel, and says when there is none chosen", () =>
    Effect.gen(function* () {
      const one = yield* HtmlScene.make(ClassForm, { school: 1, data, one: null });
      one.expect(HtmlLocator.label("Stundentafel")).toHaveValue("5");
      const two = { ...data, curricula: [third, { ...third, id: 6, first_grade: 1 }] };
      const s = yield* HtmlScene.make(ClassForm, { school: 1, data: two, one: null });
      s.childEmit(RecordPanel, RecordPanelEvents.Submitted())
        .expect(Locator.text("Bitte wählen Sie eine Stundentafel."))
        .toExist();
    }),
  );
});

describe("CurriculaPage", () => {
  it.effect("shows the hours of each subject and all together", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(CurriculaPageNoDeps, { school: 1 });
      s.loaded("data", data)
        .expect(Locator.text("Deutsch 6,5"))
        .toExist()
        .expect(Locator.text("7,5"))
        .toExist();
    }),
  );

  it.effect("asks for the subjects first", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(CurriculaPageNoDeps, { school: 1 });
      s.loaded("data", { ...data, subjects: [] })
        .expect(HtmlLocator.role("link", { name: "Fächer" }))
        .toHaveAttribute("href", "/schools/1");
    }),
  );
});

describe("CurriculumForm", () => {
  it.effect("adds up the hours and says which are no number", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(CurriculumForm, { school: 1, data, curriculum: third });
      s.expect(Locator.text("7,5"))
        .toExist()
        .type(HtmlLocator.label("Deutsch"), "5")
        .expect(Locator.text("6"))
        .toExist()
        .type(HtmlLocator.label("Musik"), "zwei")
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Bitte geben Sie bei Musik eine Zahl wie 4 oder 1,5 ein.");
    }),
  );

  it.effect("is for one grade until the last one is typed", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(CurriculumForm, { school: 1, data, curriculum: null });
      s.type(HtmlLocator.label("Von Klasse"), "3")
        .expect(HtmlLocator.label("bis Klasse"))
        .toHaveValue("3")
        .type(HtmlLocator.label("bis Klasse"), "2")
        .childEmit(RecordPanel, RecordPanelEvents.Submitted())
        .expect(Locator.text("Das ist vor der ersten Klassenstufe."))
        .toExist();
    }),
  );
});

describe("curricula", () => {
  it("names the grades and adds fractions", () => {
    assert.strictEqual(nameOf({ ...third, last_grade: 3 }), "Grundschule, Klasse 3");
    assert.strictEqual(nameOf({ ...third, first_grade: 1 }), "Grundschule, Klasse 1 bis 4");
    assert.strictEqual(sumOf([0.1, 0.2]), 0.3);
  });
});
