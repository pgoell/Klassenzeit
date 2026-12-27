import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import {
  ColourModeMessage,
  ColourModeNoDeps,
  ColourPicker,
  colourOf,
  colourStyle,
  SetColourBy,
} from "./colours.ts";

const pickerHost = Html.component({
  name: "PickerHost",
  model: Schema.Struct({ colour: Schema.NullOr(Schema.String) }),
  message: Schema.Struct({ colour: Schema.NullOr(Schema.String) }),
}).make({
  init: () => ({ colour: null }),
  update: (_, { colour }) => ({ colour }),
  view: (h, { colour }) =>
    ColourPicker(h, {
      value: colour,
      preview: "Adler",
      onPick: (next) => ({ colour: next }),
      onClear: () => ({ colour: null }),
    }),
});

describe("colours", () => {
  it("gives known subjects their fixed pastel and hashes others stably", () => {
    assert.strictEqual(colourOf("Mathematik"), "#d3e7fc");
    assert.strictEqual(colourOf("Ev. Religion"), "#d9e4ee");
    assert.strictEqual(colourOf("Informatik"), colourOf("Informatik"));
  });

  it("uses dark ink on pastels and white ink on dark custom colours", () => {
    assert.strictEqual(colourStyle("#fce7b2"), "background:#fce7b2");
    assert.strictEqual(colourStyle("#1e3a5f"), "background:#1e3a5f;color:#ffffff");
  });
});

describe("ColourPicker", () => {
  it.effect("picks a swatch, accepts a custom colour and clears back to none", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(pickerHost, {});
      const none = HtmlLocator.role("button", { name: "Keine Farbe" });
      const first = HtmlLocator.role("button", { name: "Gelb" });
      s.expect(none)
        .toHaveAttribute("aria-pressed", "true")
        .click(first)
        .expect(first)
        .toHaveAttribute("aria-pressed", "true")
        .expect(none)
        .toHaveAttribute("aria-pressed", "false")
        .type(HtmlLocator.label("Eigene Farbe"), "#1e3a5f")
        .expect(first)
        .toHaveAttribute("aria-pressed", "false")
        .click(none)
        .expect(none)
        .toHaveAttribute("aria-pressed", "true");
    }),
  );
});

describe("ColourMode", () => {
  it.effect("switches a school from subject colours to teacher colours and reports refusals", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(ColourModeNoDeps, {
        school: 4,
        value: "subjects",
        disabled: false,
      });
      const subjects = HtmlLocator.role("button", { name: "Fächer" });
      const teachers = HtmlLocator.role("button", { name: "Lehrkräfte" });
      s.expect(subjects)
        .toHaveAttribute("aria-pressed", "true")
        .expect(teachers)
        .toHaveAttribute("aria-pressed", "false")
        .click(subjects);
      assert.deepStrictEqual(s.pending, []);

      s.click(teachers).expectExact(SetColourBy).expect(teachers).toBeDisabled();
      assert.deepStrictEqual(s.pending[0]?.command.args, { school: 4, colourBy: "teachers" });
      s.resolve(SetColourBy, ColourModeMessage.FailedSetColourBy({ reason: "Server weg." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Server weg.")
        .expect(teachers)
        .toBeDisabled(false)
        .click(teachers)
        .expectExact(SetColourBy)
        .resolve(SetColourBy, ColourModeMessage.SucceededSetColourBy())
        .expect(HtmlLocator.role("alert"))
        .toBeAbsent();
    }),
  );
});
