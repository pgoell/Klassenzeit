import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { Icon } from "../../pages/frame/Icons.ts";
import { ColourBy, DataTag, SchoolData } from "../entry/SchoolData.ts";

const subjectColours = {
  Deutsch: "#fce7b2",
  Mathe: "#d3e7fc",
  Englisch: "#fad8d0",
  Französisch: "#e4dcfa",
  Physik: "#cbeceb",
  Biologie: "#d6eed1",
  Geschichte: "#eedec7",
  Erdkunde: "#e4ebc1",
  Sport: "#fddcc0",
  Kunst: "#f9d6e8",
  Musik: "#eed5f5",
  Religion: "#d9e4ee",
  Klassenrat: "#eae7df",
};

/** Selectable pastel swatches for teachers, matching the visual weight of subject colours. */
export const palette: ReadonlyArray<{ readonly name: string; readonly hex: string }> = [
  { name: "Gelb", hex: subjectColours.Deutsch },
  { name: "Hellblau", hex: subjectColours.Mathe },
  { name: "Koralle", hex: subjectColours.Englisch },
  { name: "Flieder", hex: subjectColours.Französisch },
  { name: "Türkis", hex: subjectColours.Physik },
  { name: "Grün", hex: subjectColours.Biologie },
  { name: "Sand", hex: subjectColours.Geschichte },
  { name: "Limette", hex: subjectColours.Erdkunde },
  { name: "Pfirsich", hex: subjectColours.Sport },
  { name: "Rosa", hex: subjectColours.Kunst },
  { name: "Violett", hex: subjectColours.Musik },
  { name: "Blaugrau", hex: subjectColours.Religion },
  { name: "Steingrau", hex: subjectColours.Klassenrat },
  { name: "Minze", hex: "#c9f0df" },
  { name: "Lavendel", hex: "#d8e0fc" },
  { name: "Himbeere", hex: "#fbd5dc" },
];

/**
 * The colour of a subject wherever it shows. "Mathematik" and "Ev. Religion" take the one of
 * the subject in their name. Any other name always gets the same one of these.
 */
export const colourOf = (subject: string): string => {
  const known = Object.entries(subjectColours).find(([name]) => subject.includes(name));
  if (known !== undefined) return known[1];
  const all = Object.values(subjectColours);
  const sum = [...subject].reduce((sum, letter) => sum * 31 + (letter.codePointAt(0) ?? 0), 7);
  return all[sum % all.length] ?? subjectColours.Klassenrat;
};

const channel = (hex: string, at: number) => {
  const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

/** Background and contrasting text colour so even dark custom picks stay legible. */
export const colourStyle = (colour: string): string => {
  const luminance =
    0.2126 * channel(colour, 1) + 0.7152 * channel(colour, 3) + 0.0722 * channel(colour, 5);
  return luminance < 0.21 ? `background:${colour};color:#ffffff` : `background:${colour}`;
};

/** Swatch palette plus custom colour input for choosing one teacher's colour. */
export const ColourPicker = <M>(
  h: Html.H<M>,
  field: {
    readonly value: string | null;
    readonly preview: string;
    readonly onPick: (colour: string) => M;
    readonly onClear: () => M;
  },
) => {
  const { value, onPick, onClear } = field;
  const preview = field.preview.trim();
  const custom = value !== null && !palette.some(({ hex }) => hex === value);
  return h.fieldset.class("colour-picker").children(
    h.legend("Farbe"),
    preview !== "" &&
      h.div
        .class("subject-preview")
        .attr("aria-hidden", "true")
        .children(
          "Vorschau:",
          h.span
            .class(value === null ? "chip" : "subject")
            .attr("style", value === null ? undefined : colourStyle(value))
            .children(preview),
        ),
    h.div.class("swatches").children(
      h.button
        .class(value === null ? "swatch swatch-none picked" : "swatch swatch-none")
        .attrs({
          type: "button",
          "aria-label": "Keine Farbe",
          "aria-pressed": value === null ? "true" : "false",
        })
        .on("click", onClear())
        .children(value === null ? Icon(h, "check", 13) : null),
      palette.map(({ name, hex }) => {
        const picked = value === hex;
        return h.button
          .key(hex)
          .class(picked ? "swatch picked" : "swatch")
          .attrs({
            type: "button",
            "aria-label": name,
            "aria-pressed": picked ? "true" : "false",
            style: colourStyle(hex),
          })
          .on("click", onPick(hex))
          .children(picked ? Icon(h, "check", 13) : null);
      }),
    ),
    h.label.class(custom ? "swatch-custom picked" : "swatch-custom").children(
      h.input
        .attrs({ type: "color", "aria-label": "Eigene Farbe" })
        .value(value ?? subjectColours.Mathe)
        .on("input", ({ value: hex }) => onPick(hex)),
      h.span("Eigene Farbe wählen"),
    ),
  );
};

export const ColourModeMessage = UiSchema.TaggedEnum({
  ClickedSubjects: {},
  ClickedTeachers: {},
  SucceededSetColourBy: {},
  FailedSetColourBy: { reason: Schema.String },
});

export class SetColourBy extends Command.Service<SetColourBy>()("schools/SetColourBy", {
  args: { school: Schema.Number, colourBy: ColourBy },
  success: ColourModeMessage,
  invalidates: () => [DataTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const data = yield* SchoolData;
      return ({ school, colourBy }) =>
        data.setColourBy(school, colourBy).pipe(
          Effect.match({
            onSuccess: () => ColourModeMessage.SucceededSetColourBy(),
            onFailure: ({ reason }) => ColourModeMessage.FailedSetColourBy({ reason }),
          }),
        );
    }),
  );
}

/** Per-school toggle between subject colours and selectable teacher colours. */
export const ColourModeNoDeps = Html.component({
  name: "ColourMode",
  props: Schema.Struct({
    school: Schema.Number,
    value: ColourBy,
    disabled: Schema.Boolean,
  }),
  model: Schema.Struct({
    saving: Schema.Boolean,
    error: Schema.String,
  }),
  message: ColourModeMessage,
  restore: false,
}).make({
  init: () => ({ saving: false, error: "" }),
  update: {
    ClickedSubjects: ($) =>
      $.model.saving || $.props.disabled || $.props.value === "subjects"
        ? $.model
        : $.set({ saving: true, error: "" }).run(
            SetColourBy.make({ school: $.props.school, colourBy: "subjects" }),
          ),
    ClickedTeachers: ($) =>
      $.model.saving || $.props.disabled || $.props.value === "teachers"
        ? $.model
        : $.set({ saving: true, error: "" }).run(
            SetColourBy.make({ school: $.props.school, colourBy: "teachers" }),
          ),
    SucceededSetColourBy: ($) => $.set({ saving: false, error: "" }),
    FailedSetColourBy: ($, { reason }) => $.set({ saving: false, error: reason }),
  },
  view: (h, { saving, error }) => {
    const busy = saving || h.props.disabled;
    return h.div.class("colour-mode-wrap").children(
      h.div
        .class("colour-mode")
        .attrs({ role: "group", "aria-label": "Farben nach" })
        .children(
          h.span.class("colour-mode-label").children("Farben:"),
          h.div.class("segmented").children(
            h.button
              .attr("type", "button")
              .attr("aria-pressed", h.props.value === "subjects" ? "true" : "false")
              .disabled(busy)
              .on("click", ColourModeMessage.ClickedSubjects())
              .children("Fächer"),
            h.button
              .attr("type", "button")
              .attr("aria-pressed", h.props.value === "teachers" ? "true" : "false")
              .disabled(busy)
              .on("click", ColourModeMessage.ClickedTeachers())
              .children("Lehrkräfte"),
          ),
        ),
      error !== "" && h.p.attr("role", "alert").children(error),
    );
  },
});

export const ColourMode = ColourModeNoDeps.pipe(
  Component.provide(SetColourBy.layer.pipe(Layer.provide(SchoolData.layerHttp))),
);
