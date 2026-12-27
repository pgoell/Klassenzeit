import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { Refused } from "../../../accounts/Api.ts";
import { SubjectForm, SubjectFormEvents } from "./SubjectForm.ts";
import { RemoveSubject, SubjectListMessage, SubjectListNoDeps } from "./SubjectList.ts";

const subjects = [
  { id: 7, name: "Deutsch" },
  { id: 8, name: "Sport" },
];
const school = {
  colour_by: "subjects" as const,
  subjects,
  classes: [{ id: 1, name: "3a", curriculum: 5, room: null, teachers: [], subjects: [] }],
  curricula: [
    {
      id: 5,
      track: "Grundschule",
      first_grade: 3,
      last_grade: 4,
      subjects: [{ subject: 7, hours: 5.5 }],
    },
  ],
  rooms: [{ id: 4, name: "Turnhalle", units_at_once: 2, subjects: [8], lessons: null }],
  teachers: [
    {
      id: 7,
      name: "Adler",
      short: "Adl",
      colour: "#d3e7fc",
      hours: 25,
      subjects: [7],
      absences: [],
    },
  ],
  term: null,
};
const row = (name: string) => HtmlLocator.role("button", { name });
const alert = HtmlLocator.role("alert");

describe("SubjectList", () => {
  it.effect("says how much the classes need of a subject, who teaches it and where", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("subjects", subjects).loaded("data", school);
      for (const text of ["5,5", "Adler", "Turnhalle"]) s.expect(Locator.text(text)).toExist();
      s.expect(Locator.text("Deutsch")).toHaveAttribute("style", "background:#fce7b2");
    }),
  );

  it.effect("drops subject colours and colours teacher chips when colouring by teachers", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("subjects", subjects)
        .loaded("data", { ...school, colour_by: "teachers" })
        .expect(row("Deutsch"))
        .toHaveAttribute("style", false)
        .expect(Locator.text("Adler"))
        .toHaveAttribute("style", "background:#d3e7fc");
    }),
  );

  it.effect("keeps the list and says so when what belongs to the subjects does not load", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("subjects", subjects)
        .loadFailed("data", new Refused({ reason: "down" }))
        .expect(alert)
        .toHaveText("Stunden, Lehrkräfte und Räume lassen sich gerade nicht laden.")
        .expect(row("Sport"))
        .toExist();
    }),
  );

  it.effect("opens the subject that is clicked and closes it after the rename", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("data", school)
        .loaded("subjects", subjects)
        .click(row("Deutsch"))
        .expect(row("Deutsch"))
        .toHaveAttribute("aria-current", "true")
        .childEmit(SubjectForm, "7", SubjectFormEvents.Saved())
        .resolve(HtmlCommand.Focus, { found: true });
      assert.throws(() => s.childEmit(SubjectForm, "7", SubjectFormEvents.Saved()), /no child/);
    }),
  );

  it.effect("keeps the panel open while one subject after another is added", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("data", school)
        .loaded("subjects", [])
        .click(row("Fach hinzufügen"))
        .childEmit(SubjectForm, "new", SubjectFormEvents.Saved())
        .loaded("subjects", subjects)
        .childEmit(SubjectForm, "new", SubjectFormEvents.Cancelled())
        .resolve(HtmlCommand.Focus, { found: true });
      assert.throws(() => s.childEmit(SubjectForm, "new", SubjectFormEvents.Saved()), /no child/);
    }),
  );

  it.effect("says so when the open subject goes away", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("data", school)
        .loaded("subjects", subjects)
        .click(row("Deutsch"))
        .loaded("subjects", subjects.slice(1))
        .expect(alert)
        .toHaveText("Dieses Fach gibt es nicht mehr.");
    }),
  );

  it.effect("removes a subject, and says why when it cannot", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("data", school)
        .loaded("subjects", subjects)
        .click(row("Sport"))
        .childEmit(SubjectForm, "8", SubjectFormEvents.RequestedRemove())
        .expectExact(RemoveSubject);
      assert.deepStrictEqual(s.pending[0]?.command.args, { school: 1, subject: 8 });
      s.resolve(RemoveSubject, SubjectListMessage.FailedRemoveSubject({ reason: "Down." }))
        .expect(alert)
        .toHaveText("Down.")
        .childEmit(SubjectForm, "8", SubjectFormEvents.RequestedRemove())
        .resolve(RemoveSubject, SubjectListMessage.SucceededRemoveSubject({ subject: 8 }))
        .resolve(HtmlCommand.Focus, { found: true })
        .loaded("subjects", subjects.slice(0, 1))
        .expect(alert)
        .toBeAbsent();
    }),
  );

  it.effect("keeps the list and the open subject when it does not load again", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("data", school)
        .loaded("subjects", subjects)
        .click(row("Deutsch"))
        .loadFailed("subjects", new Refused({ reason: "down" }))
        .expect(alert)
        .toHaveText("Die Fächer lassen sich gerade nicht laden.")
        .expect(row("Sport"))
        .toExist()
        .childEmit(SubjectForm, "7", SubjectFormEvents.Cancelled())
        .resolve(HtmlCommand.Focus, { found: true });
    }),
  );

  it.effect("keeps the form until the server has answered", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("data", school)
        .loaded("subjects", subjects)
        .click(row("Fach hinzufügen"))
        .childEmit(SubjectForm, "new", SubjectFormEvents.StartedSaving())
        .expect(row("Deutsch"))
        .toBeDisabled()
        .childEmit(SubjectForm, "new", SubjectFormEvents.Settled())
        .click(row("Deutsch"))
        .childEmit(SubjectForm, "7", SubjectFormEvents.Cancelled())
        .resolve(HtmlCommand.Focus, { found: true });
    }),
  );

  it.effect("frees the list when the subject that is being renamed goes away", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("data", school)
        .loaded("subjects", subjects)
        .click(row("Deutsch"))
        .childEmit(SubjectForm, "7", SubjectFormEvents.StartedSaving())
        .expect(row("Sport"))
        .toBeDisabled()
        .loaded("subjects", subjects.slice(1))
        .expect(row("Sport"))
        .toBeDisabled(false)
        .click(row("Sport"))
        .expect(row("Fach hinzufügen"))
        .toBeDisabled(false);
    }),
  );
});
