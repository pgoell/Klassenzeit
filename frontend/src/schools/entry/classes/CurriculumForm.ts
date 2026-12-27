import { UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Option, Schema } from "effect";
import { Field } from "../../../accounts/Field.ts";
import { colourOf } from "../../colours/colours.ts";
import { hoursInGerman, hoursOf } from "../record/hours.ts";
import { RecordPanel } from "../record/RecordPanel.ts";
import { Curriculum, Data } from "../SchoolData.ts";
import { nameOf, sumOf } from "./curricula.ts";

const isGrade = (typed: string) => /^\s*([1-9]|1[0-3])\s*$/.test(typed);

const CurriculumValidation = Validation.make({
  track: {
    required: "Bitte geben Sie den Bildungsgang ein.",
    isEmpty: (track) => track.trim() === "",
    rules: [],
  },
  first: {
    required: "Bitte geben Sie eine Klassenstufe ein.",
    rules: [[isGrade, "Bitte geben Sie eine Zahl von 1 bis 13 ein."]],
  },
  last: {
    required: "Bitte geben Sie eine Klassenstufe ein.",
    rules: [
      [isGrade, "Bitte geben Sie eine Zahl von 1 bis 13 ein."],
      [(last, { first }) => Number(last) >= Number(first), "Das ist vor der ersten Klassenstufe."],
    ],
  },
});

export const CurriculumFormMessage = UiSchema.TaggedEnum({
  UpdatedTrack: { value: Schema.String },
  UpdatedFirst: { value: Schema.String },
  UpdatedLast: { value: Schema.String },
  UpdatedHours: { subject: Schema.Number, value: Schema.String },
  SubmittedPanel: {},
  ChangedWaiting: { waiting: Schema.Boolean },
  SavedAndNextPanel: {},
  ClosedPanel: {},
});

export const CurriculumFormEvents = UiSchema.TaggedEnum({
  ChangedWaiting: { waiting: Schema.Boolean },
  SavedAndNext: {},
  Closed: {},
});

/** For which grades a Stundentafel is, and the hours of each subject as they are typed. */
export const CurriculumForm = Html.component({
  name: "CurriculumForm",
  props: Schema.Struct({
    school: Schema.Number,
    data: Data,
    curriculum: Schema.NullOr(Curriculum),
  }),
  model: Schema.Struct({
    form: CurriculumValidation.State,
    hours: Schema.Record(Schema.String, Schema.String),
  }),
  message: CurriculumFormMessage,
  events: CurriculumFormEvents,
  restore: false,
}).make({
  init: ($) => {
    const { curriculum, data } = $.props;
    return {
      form: CurriculumValidation.init({
        track: curriculum?.track ?? data.curricula.at(-1)?.track ?? "Grundschule",
        first: `${curriculum?.first_grade ?? ""}`,
        last: `${curriculum?.last_grade ?? ""}`,
      }),
      hours: Object.fromEntries(
        curriculum?.subjects.map(({ subject, hours }) => [`${subject}`, hoursInGerman(hours)]) ??
          [],
      ),
    };
  },
  update: {
    UpdatedTrack: ($, { value }) =>
      $.evolve({ form: (form) => CurriculumValidation.change(form, "track", value) }),
    UpdatedFirst: ($, { value }) => {
      const { first, last } = $.model.form.values;
      const form = CurriculumValidation.change($.model.form, "first", value);
      return $.evolve({
        form: last === first ? CurriculumValidation.change(form, "last", value) : form,
      });
    },
    UpdatedLast: ($, { value }) =>
      $.evolve({ form: (form) => CurriculumValidation.change(form, "last", value) }),
    UpdatedHours: ($, { subject, value }) =>
      $.evolve({ hours: (hours) => ({ ...hours, [`${subject}`]: value }) }),
    SubmittedPanel: ($) => $.evolve({ form: CurriculumValidation.submit }),
    ChangedWaiting: ($, { waiting }) => $.emit(CurriculumFormEvents.ChangedWaiting({ waiting })),
    SavedAndNextPanel: ($) => $.emit(CurriculumFormEvents.SavedAndNext()),
    ClosedPanel: ($) => $.emit(CurriculumFormEvents.Closed()),
  },
  view: (h, { form, hours }) => {
    const { school, data, curriculum } = h.props;
    const { fields } = CurriculumValidation.validate(form);
    const valid = Option.getOrNull(
      CurriculumValidation.validate(CurriculumValidation.submit(form)).value,
    );
    const typed = data.subjects
      .map(({ id, name }) => ({ subject: id, name, text: (hours[`${id}`] ?? "").trim() }))
      .filter(({ text }) => text !== "");
    const wrong = typed.filter(({ text }) => hoursOf(text) === undefined);
    const subjects = typed
      .map(({ subject, text }) => ({ subject, hours: hoursOf(text) ?? 0 }))
      .filter(({ hours }) => hours > 0);
    return RecordPanel(h, {
      props: {
        school,
        kind: "curricula",
        id: curriculum?.id ?? null,
        title: curriculum === null ? "Neue Stundentafel" : nameOf(curriculum),
        body:
          valid !== null && wrong.length === 0
            ? {
                track: valid.track,
                first_grade: Number(valid.first),
                last_grade: Number(valid.last),
                subjects,
              }
            : null,
      },
      onEmit: {
        Submitted: () => CurriculumFormMessage.SubmittedPanel(),
        ChangedWaiting: ({ waiting }) => CurriculumFormMessage.ChangedWaiting({ waiting }),
        SavedAndNext: () => CurriculumFormMessage.SavedAndNextPanel(),
        Closed: () => CurriculumFormMessage.ClosedPanel(),
      },
      slots: {
        fields: [
          Field(h, {
            label: "Bildungsgang, etwa Grundschule",
            type: "text",
            autocomplete: "off",
            field: fields.track,
            value: form.values.track,
            disabled: false,
            onInput: (value) => CurriculumFormMessage.UpdatedTrack({ value }),
          }),
          h.div.class("pair").children(
            Field(h, {
              label: "Von Klasse",
              type: "text",
              autocomplete: "off",
              field: fields.first,
              value: form.values.first,
              disabled: false,
              onInput: (value) => CurriculumFormMessage.UpdatedFirst({ value }),
            }),
            Field(h, {
              label: "bis Klasse",
              type: "text",
              autocomplete: "off",
              field: fields.last,
              value: form.values.last,
              disabled: false,
              onInput: (value) => CurriculumFormMessage.UpdatedLast({ value }),
            }),
          ),
          h.fieldset.children(
            h.legend("Stunden pro Woche"),
            h.div.class("hours").children(
              data.subjects.map(({ id, name }) =>
                h.label.key(`${id}`).children(
                  h.span
                    .class("chip")
                    .attr(
                      "style",
                      data.colour_by === "subjects" ? `background:${colourOf(name)}` : undefined,
                    )
                    .children(name),
                  h.input
                    .attrs({ type: "text", inputmode: "decimal", autocomplete: "off" })
                    .value(hours[`${id}`] ?? "")
                    .on("input", ({ value }) =>
                      CurriculumFormMessage.UpdatedHours({ subject: id, value }),
                    ),
                ),
              ),
              h.p.children(
                "Zusammen",
                h.b(hoursInGerman(sumOf(subjects.map(({ hours }) => hours)))),
              ),
            ),
          ),
          wrong.length > 0 &&
            h.p
              .attr("role", "alert")
              .children(
                `Bitte geben Sie bei ${wrong.map(({ name }) => name).join(", ")} eine Zahl wie 4 oder 1,5 ein.`,
              ),
        ],
      },
    });
  },
});
