import { Router } from "@effect/ui";
import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { SchoolForm, SchoolFormEvents } from "./SchoolForm.ts";
import { DeleteSchool, SchoolSettingsMessage, SchoolSettingsNoDeps } from "./SchoolSettings.ts";

const school = { id: 1, name: "Lindenschule", state: "HE" as const, planners: [] };
const button = (name: string) => HtmlLocator.role("button", { name });

describe("SchoolSettings", () => {
  it.effect("deletes a school only after a second click, then leaves its page", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolSettingsNoDeps, { school });
      s.click(button("Schule löschen")).resolve(HtmlCommand.Focus, { found: true });
      assert.deepStrictEqual(s.pending, []);
      s.click(button("Endgültig löschen")).expectExact(DeleteSchool);
      assert.deepStrictEqual(s.pending[0]?.command.args, { school: 1 });
      s.resolve(DeleteSchool, SchoolSettingsMessage.SucceededDeleteSchool())
        .expectExact(Router.Replace)
        .resolve(Router.Replace, "navigated");
    }),
  );

  it.effect("keeps the school, also when the server does not delete it", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolSettingsNoDeps, { school });
      s.click(button("Schule löschen"))
        .resolve(HtmlCommand.Focus, { found: true })
        .click(button("Endgültig löschen"))
        .resolve(DeleteSchool, SchoolSettingsMessage.FailedDeleteSchool({ reason: "Down." }))
        .resolve(HtmlCommand.Focus, { found: true })
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Down.")
        .click(button("Behalten"))
        .resolve(HtmlCommand.Focus, { found: true })
        .expect(button("Schule löschen"))
        .toExist();
      assert.deepStrictEqual(s.pending, []);
    }),
  );

  it.effect("shows the form until the school is saved", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolSettingsNoDeps, { school });
      s.click(button("Schule bearbeiten"))
        .expect(button("Schule löschen"))
        .toBeAbsent()
        .childEmit(SchoolForm, SchoolFormEvents.Saved())
        .resolve(HtmlCommand.Focus, { found: true })
        .expect(button("Schule bearbeiten"))
        .toExist();
    }),
  );
});
