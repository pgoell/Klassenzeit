import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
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
      const s = yield* HtmlScene.make(SubjectFormNoDeps, { school: 1, subject: null });
      s.resolve(HtmlCommand.Focus, { found: true });
      const name = HtmlLocator.label("Name");
      s.type(name, " Deutsch ").click(add).expectExact(SaveSubject);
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
        .expect(name)
        .toHaveValue("Sport");
    }),
  );

  it.effect("keeps a refused name, says why and sends it again", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectFormNoDeps, { school: 1, subject: null });
      s.resolve(HtmlCommand.Focus, { found: true });
      s.type(HtmlLocator.label("Name"), "Deutsch")
        .click(add)
        .resolve(
          SaveSubject,
          SubjectFormMessage.FailedSaveSubject({ name: "Deutsch", reason: "Taken." }),
        )
        .expect(alert)
        .toHaveText("Taken.")
        .expect(HtmlLocator.label("Name"))
        .toHaveValue("Deutsch")
        .click(add)
        .resolve(SaveSubject, SubjectFormMessage.SucceededSaveSubject())
        .emitted(SubjectFormEvents.Saved());
    }),
  );

  it.effect("says which name was refused when the next one is already typed", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectFormNoDeps, { school: 1, subject: null });
      s.resolve(HtmlCommand.Focus, { found: true });
      const name = HtmlLocator.label("Name");
      s.type(name, "Deutsch")
        .click(add)
        .type(name, "Sport")
        .resolve(
          SaveSubject,
          SubjectFormMessage.FailedSaveSubject({ name: "Deutsch", reason: "Taken." }),
        )
        .expect(alert)
        .toHaveText("Deutsch: Taken.")
        .expect(name)
        .toHaveValue("Sport");
    }),
  );

  it.effect("takes a name of spaces for none", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectFormNoDeps, { school: 1, subject: null });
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
      const s = yield* HtmlScene.make(SubjectFormNoDeps, { school: 1, subject });
      const name = HtmlLocator.label("Name");
      s.resolve(HtmlCommand.Focus, { found: true })
        .expect(name)
        .toHaveValue("Deutsch")
        .type(name, "Sport")
        .click(save)
        .expectExact(SaveSubject);
      assert.deepStrictEqual(s.pending[0]?.command.args, { school: 1, subject: 7, name: "Sport" });
      s.resolve(SaveSubject, SubjectFormMessage.SucceededSaveSubject())
        .emitted(SubjectFormEvents.Saved())
        .click(HtmlLocator.role("button", { name: "Abbrechen" }))
        .emitted(SubjectFormEvents.Cancelled());
    }),
  );
});
