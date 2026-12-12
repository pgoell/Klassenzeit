import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { CreateSchool, NewSchoolMessage, NewSchoolNoDeps } from "./NewSchool.ts";

const name = HtmlLocator.label("Name der Schule");
const state = HtmlLocator.role("combobox");
const create = HtmlLocator.role("button", { name: "Schule anlegen" });

describe("NewSchool", () => {
  it.effect("creates a school and empties the form for the next one", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(NewSchoolNoDeps, {});
      s.type(name, " Lindenschule ").change(state, "HE").click(create).expectExact(CreateSchool);
      assert.deepStrictEqual(s.pending[0]?.command.args, { name: "Lindenschule", state: "HE" });
      s.resolve(CreateSchool, NewSchoolMessage.SucceededCreateSchool())
        .expect(name)
        .toHaveValue("")
        .expect(HtmlLocator.role("alert"))
        .toBeAbsent();
    }),
  );

  it.effect("sends a school again that the server did not take", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(NewSchoolNoDeps, {});
      s.type(name, "Lindenschule")
        .change(state, "HE")
        .click(create)
        .resolve(CreateSchool, NewSchoolMessage.FailedCreateSchool({ reason: "Down." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Down.")
        .click(create)
        .expectExact(CreateSchool)
        .resolve(CreateSchool, NewSchoolMessage.SucceededCreateSchool());
    }),
  );

  it.effect("takes a name of spaces for none", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(NewSchoolNoDeps, {});
      s.type(name, "   ")
        .change(state, "HE")
        .click(create)
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Bitte geben Sie den Namen der Schule ein.");
      assert.deepStrictEqual(s.pending, []);
    }),
  );

  it.effect("asks for the state", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(NewSchoolNoDeps, {});
      s.type(name, "Lindenschule")
        .click(create)
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Bitte wählen Sie das Bundesland.");
      assert.deepStrictEqual(s.pending, []);
    }),
  );
});
