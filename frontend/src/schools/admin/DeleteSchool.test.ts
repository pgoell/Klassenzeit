import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
  DeleteSchoolEvents,
  DeleteSchoolMessage,
  DeleteSchoolNoDeps,
  RemoveSchool,
} from "./DeleteSchool.ts";

const school = { id: 1, name: "Lindenschule", state: "HE" as const, planners: [] };
const button = (name: string) => HtmlLocator.role("button", { name });

describe("DeleteSchool", () => {
  it.effect("deletes a school only after a second click", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(DeleteSchoolNoDeps, { school });
      s.click(button("Schule löschen")).resolve(HtmlCommand.Focus, { found: true });
      assert.deepStrictEqual(s.pending, []);
      s.click(button("Endgültig löschen")).expectExact(RemoveSchool);
      assert.deepStrictEqual(s.pending[0]?.command.args, { school: 1 });
      s.resolve(RemoveSchool, DeleteSchoolMessage.SucceededRemoveSchool()).emitted(
        DeleteSchoolEvents.Deleted(),
      );
    }),
  );

  it.effect("keeps the school, also when the server does not delete it", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(DeleteSchoolNoDeps, { school });
      s.click(button("Schule löschen"))
        .resolve(HtmlCommand.Focus, { found: true })
        .click(button("Endgültig löschen"))
        .resolve(RemoveSchool, DeleteSchoolMessage.FailedRemoveSchool({ reason: "Down." }))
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
});
