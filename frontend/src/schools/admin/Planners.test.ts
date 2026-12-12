import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { AddPlanner, PlannersMessage, PlannersNoDeps, RemovePlanner } from "./Planners.ts";

const email = HtmlLocator.label("E-Mail-Adresse für die Stundenplanung");
const add = HtmlLocator.role("button", { name: "Hinzufügen" });
const school = {
  id: 1,
  name: "Lindenschule",
  state: "HE" as const,
  planners: [{ id: 7, email: "ada@example.com" }],
};

describe("Planners", () => {
  it.effect("adds a planner, and shows why the server refused one", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(PlannersNoDeps, { school });
      s.type(email, "bob@example.com").click(add).expectExact(AddPlanner);
      assert.deepStrictEqual(s.pending[0]?.command.args, { school: 1, email: "bob@example.com" });
      s.resolve(AddPlanner, PlannersMessage.FailedAddPlanner({ reason: "No account." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("No account.")
        .click(add)
        .resolve(AddPlanner, PlannersMessage.SucceededAddPlanner())
        .expect(email)
        .toHaveValue("");
    }),
  );

  it.effect("removes a planner", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(PlannersNoDeps, { school });
      s.click(HtmlLocator.role("button", { name: "ada@example.com entfernen" })).expectExact(
        RemovePlanner,
      );
      assert.deepStrictEqual(s.pending[0]?.command.args, { school: 1, account: 7 });
      s.resolve(RemovePlanner, PlannersMessage.FailedRemovePlanner({ reason: "Down." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Down.");
    }),
  );
});
