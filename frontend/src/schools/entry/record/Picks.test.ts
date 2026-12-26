import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { Picks, stillThere } from "./Picks.ts";

const makeHost = (count: number) =>
  Html.component({
    name: "PicksHost",
    model: Schema.Struct({ picked: Schema.Array(Schema.Number) }),
    message: Schema.Struct({ picked: Schema.Array(Schema.Number) }),
  }).make({
    init: () => ({ picked: [1] }),
    update: (_, { picked }) => ({ picked }),
    view: (h, { picked }) =>
      Picks(h, {
        label: "Fächer",
        add: "Fach hinzufügen",
        options: Array.from({ length: count }, (_, index) => ({
          id: index + 1,
          name: `Fach ${index + 1}`,
          colour: "#fce7b2",
        })),
        picked,
        onChange: (next) => ({ picked: next }),
      }),
  });

describe("stillThere", () => {
  it("leaves out what someone else has deleted", () => {
    assert.deepStrictEqual(stillThere([2, 3], [{ id: 1 }, { id: 2 }]), [2]);
  });
});

describe("Picks", () => {
  it.effect("toggles compact lists with one click", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(makeHost(3), {});
      const one = HtmlLocator.role("button", { name: "Fach 1" });
      const two = HtmlLocator.role("button", { name: "Fach 2" });
      s.expect(one)
        .toHaveAttribute("aria-pressed", "true")
        .expect(two)
        .toHaveAttribute("aria-pressed", "false")
        .click(two)
        .expect(two)
        .toHaveAttribute("aria-pressed", "true")
        .click(one)
        .expect(one)
        .toHaveAttribute("aria-pressed", "false");
    }),
  );

  it.effect("uses chips and a menu for long lists", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(makeHost(20), {});
      s.change(HtmlLocator.label("Fach hinzufügen"), "2")
        .expect(HtmlLocator.role("button", { name: "Fach 2 entfernen" }))
        .toExist()
        .click(HtmlLocator.role("button", { name: "Fach 1 entfernen" }))
        .expect(HtmlLocator.role("button", { name: "Fach 1 entfernen" }))
        .toBeAbsent();
    }),
  );
});
