import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { SaveSchool, SchoolFormEvents, SchoolFormMessage, SchoolFormNoDeps } from "./SchoolForm.ts";

const name = HtmlLocator.label("Name");
const state = HtmlLocator.role("combobox");
const create = HtmlLocator.role("button", { name: "Anlegen" });

describe("SchoolForm", () => {
  it.effect("creates a school", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolFormNoDeps, { school: null });
      s.resolve(HtmlCommand.Focus, { found: true });
      s.type(name, " Lindenschule ")
        .change(state, "HE")
        .click(create)
        .emitted(SchoolFormEvents.StartedSaving())
        .expectExact(SaveSchool);
      assert.deepStrictEqual(s.pending[0]?.command.args, {
        school: null,
        name: "Lindenschule",
        state: "HE",
      });
      s.resolve(SaveSchool, SchoolFormMessage.SucceededSaveSchool())
        .emitted(SchoolFormEvents.Saved())
        .expect(HtmlLocator.role("alert"))
        .toBeAbsent();
    }),
  );

  it.effect("sends a school again that the server did not take", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolFormNoDeps, { school: null });
      s.resolve(HtmlCommand.Focus, { found: true });
      s.type(name, "Lindenschule")
        .change(state, "HE")
        .click(create)
        .emitted(SchoolFormEvents.StartedSaving())
        .resolve(SaveSchool, SchoolFormMessage.FailedSaveSchool({ reason: "Down." }))
        .emitted(SchoolFormEvents.Refused())
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Down.")
        .click(create)
        .emitted(SchoolFormEvents.StartedSaving())
        .expectExact(SaveSchool)
        .resolve(SaveSchool, SchoolFormMessage.SucceededSaveSchool())
        .emitted(SchoolFormEvents.Saved());
    }),
  );

  it.effect("takes a name of spaces for none", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolFormNoDeps, { school: null });
      s.resolve(HtmlCommand.Focus, { found: true });
      s.type(name, "   ")
        .change(state, "HE")
        .click(create)
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Bitte geben Sie den Namen der Schule ein.");
      assert.deepStrictEqual(s.pending, []);
    }),
  );

  it.effect("changes a school, starting from what it is", () =>
    Effect.gen(function* () {
      const school = { id: 1, name: "Lindenschule", state: "HE" as const, planners: [] };
      const s = yield* HtmlScene.make(SchoolFormNoDeps, { school });
      s.resolve(HtmlCommand.Focus, { found: true })
        .expect(name)
        .toHaveValue("Lindenschule")
        .type(name, "Bergschule")
        .click(HtmlLocator.role("button", { name: "Abbrechen" }))
        .emitted(SchoolFormEvents.Cancelled())
        .click(HtmlLocator.role("button", { name: "Speichern" }))
        .emitted(SchoolFormEvents.StartedSaving())
        .expect(HtmlLocator.role("button", { name: "Abbrechen" }))
        .toBeDisabled()
        .expectExact(SaveSchool);
      assert.deepStrictEqual(s.pending[0]?.command.args, {
        school: 1,
        name: "Bergschule",
        state: "HE",
      });
      s.resolve(SaveSchool, SchoolFormMessage.SucceededSaveSchool()).emitted(
        SchoolFormEvents.Saved(),
      );
    }),
  );

  it.effect("asks for the state", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolFormNoDeps, { school: null });
      s.resolve(HtmlCommand.Focus, { found: true });
      s.type(name, "Lindenschule")
        .click(create)
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Bitte wählen Sie das Bundesland.");
      assert.deepStrictEqual(s.pending, []);
    }),
  );
});
