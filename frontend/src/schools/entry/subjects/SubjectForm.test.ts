import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
  SaveSubject,
  SubjectFormEvents,
  SubjectFormMessage,
  SubjectFormNoDeps,
} from "./SubjectForm.ts";

const add = HtmlLocator.role("button", { name: "Hinzufügen" });
const save = HtmlLocator.role("button", { name: "Speichern" });
const alert = HtmlLocator.role("alert");

describe("SubjectForm", () => {
  it.effect("adds a subject and is empty for the next one", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectFormNoDeps, {
        school: 1,
        subject: null,
        coloured: true,
      });
      s.resolve(HtmlCommand.Focus, { found: true });
      const name = HtmlLocator.label("Name");
      s.type(name, " Deutsch ")
        .click(add)
        .emitted(SubjectFormEvents.StartedSaving())
        .expectExact(SaveSubject);
      assert.deepStrictEqual(s.pending[0]?.command.args, {
        school: 1,
        subject: null,
        name: "Deutsch",
      });
      s.expect(name)
        .toHaveValue("")
        .type(name, "Sport")
        .resolve(SaveSubject, SubjectFormMessage.SucceededSaveSubject())
        .emitted(SubjectFormEvents.Saved())
        .emitted(SubjectFormEvents.Settled())
        .expect(name)
        .toHaveValue("Sport");
    }),
  );

  it.effect("keeps a refused name, says why and sends it again", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectFormNoDeps, {
        school: 1,
        subject: null,
        coloured: true,
      });
      s.resolve(HtmlCommand.Focus, { found: true });
      s.type(HtmlLocator.label("Name"), "Deutsch")
        .click(add)
        .emitted(SubjectFormEvents.StartedSaving())
        .resolve(
          SaveSubject,
          SubjectFormMessage.FailedSaveSubject({ name: "Deutsch", reason: "Taken." }),
        )
        .emitted(SubjectFormEvents.Settled())
        .expect(alert)
        .toHaveText("Taken.")
        .expect(HtmlLocator.label("Name"))
        .toHaveValue("Deutsch")
        .click(add)
        .emitted(SubjectFormEvents.StartedSaving())
        .resolve(SaveSubject, SubjectFormMessage.SucceededSaveSubject())
        .emitted(SubjectFormEvents.Saved())
        .emitted(SubjectFormEvents.Settled());
    }),
  );

  it.effect("says which name was refused when the next one is already typed", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectFormNoDeps, {
        school: 1,
        subject: null,
        coloured: true,
      });
      s.resolve(HtmlCommand.Focus, { found: true });
      const name = HtmlLocator.label("Name");
      s.type(name, "Deutsch")
        .click(add)
        .emitted(SubjectFormEvents.StartedSaving())
        .type(name, "Sport")
        .resolve(
          SaveSubject,
          SubjectFormMessage.FailedSaveSubject({ name: "Deutsch", reason: "Taken." }),
        )
        .emitted(SubjectFormEvents.Settled())
        .expect(alert)
        .toHaveText("Deutsch: Taken.")
        .expect(name)
        .toHaveValue("Sport");
    }),
  );

  it.effect("takes a name of spaces for none", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectFormNoDeps, {
        school: 1,
        subject: null,
        coloured: true,
      });
      s.resolve(HtmlCommand.Focus, { found: true });
      s.type(HtmlLocator.label("Name"), "   ")
        .click(add)
        .expect(alert)
        .toHaveText("Bitte geben Sie den Namen des Fachs ein.");
      assert.deepStrictEqual(s.pending, []);
    }),
  );

  it.effect("starts a rename in the input with the old name", () =>
    Effect.gen(function* () {
      const subject = { id: 7, name: "Deutsch" };
      const s = yield* HtmlScene.make(SubjectFormNoDeps, { school: 1, subject, coloured: true });
      const name = HtmlLocator.label("Name");
      s.resolve(HtmlCommand.Focus, { found: true })
        .expect(name)
        .toHaveValue("Deutsch")
        .type(name, "Sport")
        .click(save)
        .emitted(SubjectFormEvents.StartedSaving())
        .expectExact(SaveSubject);
      assert.deepStrictEqual(s.pending[0]?.command.args, { school: 1, subject: 7, name: "Sport" });
      s.resolve(SaveSubject, SubjectFormMessage.SucceededSaveSubject())
        .emitted(SubjectFormEvents.Saved())
        .emitted(SubjectFormEvents.Settled())
        .click(HtmlLocator.role("button", { name: "Abbrechen" }))
        .emitted(SubjectFormEvents.Cancelled());
    }),
  );

  it.effect("closes only when every name is saved", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectFormNoDeps, {
        school: 1,
        subject: null,
        coloured: true,
      });
      const name = HtmlLocator.label("Name");
      s.resolve(HtmlCommand.Focus, { found: true })
        .type(name, "Chor")
        .click(add)
        .emitted(SubjectFormEvents.StartedSaving())
        .click(HtmlLocator.role("button", { name: "Fertig" }))
        .resolve(SaveSubject, SubjectFormMessage.SucceededSaveSubject())
        .emitted(SubjectFormEvents.Saved())
        .emitted(SubjectFormEvents.Settled())
        .emitted(SubjectFormEvents.Cancelled());
    }),
  );

  it.effect("stays open when a name is refused after a click on Fertig", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectFormNoDeps, {
        school: 1,
        subject: null,
        coloured: true,
      });
      s.resolve(HtmlCommand.Focus, { found: true })
        .type(HtmlLocator.label("Name"), "Chor")
        .click(add)
        .emitted(SubjectFormEvents.StartedSaving())
        .click(HtmlLocator.role("button", { name: "Fertig" }))
        .resolve(
          SaveSubject,
          SubjectFormMessage.FailedSaveSubject({ name: "Chor", reason: "Taken." }),
        )
        .emitted(SubjectFormEvents.Settled())
        .expect(alert)
        .toHaveText("Taken.");
    }),
  );

  it.effect("asks before it deletes, as teachers and rooms may have the subject", () =>
    Effect.gen(function* () {
      const subject = { id: 7, name: "Deutsch" };
      const s = yield* HtmlScene.make(SubjectFormNoDeps, { school: 1, subject, coloured: true });
      const button = (name: string) => HtmlLocator.role("button", { name });
      s.resolve(HtmlCommand.Focus, { found: true })
        .click(button("Fach löschen"))
        .click(button("Behalten"))
        .click(button("Fach löschen"))
        .click(button("Löschen"))
        .emitted(SubjectFormEvents.RequestedRemove());
    }),
  );

  it.effect("shows no colour preview when the school colours teachers instead", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectFormNoDeps, {
        school: 1,
        subject: { id: 7, name: "Deutsch" },
        coloured: false,
      });
      s.resolve(HtmlCommand.Focus, { found: true }).expect(Locator.text("Farbe:")).toBeAbsent();
    }),
  );
});
