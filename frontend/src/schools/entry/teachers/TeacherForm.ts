import { UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Option, Schema } from "effect";
import { Field } from "../../../accounts/Field.ts";
import { Picks, stillThere } from "../record/Picks.ts";
import { RecordPanel } from "../record/RecordPanel.ts";
import { Data, Teacher, takesPlace } from "../SchoolData.ts";
import { colourOf } from "../subjects/colour.ts";

/** "13,5" as Germans write it, or nothing when it is no number of hours. */
const hoursOf = (typed: string) => {
  const text = typed.trim().replace(",", ".");
  return /^\d{1,2}(\.\d{1,2})?$/.test(text) ? Number(text) : undefined;
};

const TeacherValidation = Validation.make({
  name: {
    required: "Bitte geben Sie einen Namen ein.",
    isEmpty: (name) => name.trim() === "",
    rules: [],
  },
  short: {
    required: "Es fehlt.",
    isEmpty: (short) => short.trim() === "",
    rules: [],
  },
  hours: {
    required: "Bitte geben Sie die Stunden pro Woche ein.",
    rules: [
      [(hours) => hoursOf(hours) !== undefined, "Bitte geben Sie eine Zahl wie 25 oder 13,5 ein."],
    ],
  },
});

const days = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag"] as const;

export const TeacherFormMessage = UiSchema.TaggedEnum({
  UpdatedName: { value: Schema.String },
  UpdatedShort: { value: Schema.String },
  UpdatedHours: { value: Schema.String },
  ChangedSubjects: { subjects: Schema.Array(Schema.Number) },
  ToggledLesson: { weekday: Schema.Number, period: Schema.Number },
  SubmittedPanel: {},
  ChangedWaiting: { waiting: Schema.Boolean },
  ClosedPanel: {},
});

export const TeacherFormEvents = UiSchema.TaggedEnum({
  ChangedWaiting: { waiting: Schema.Boolean },
  Closed: {},
});

/** Suggests the first letters of a new name until someone types other ones. */
const shortOf = (name: string) => name.trim().slice(0, 3);

export const TeacherForm = Html.component({
  name: "TeacherForm",
  props: Schema.Struct({ school: Schema.Number, data: Data, teacher: Schema.NullOr(Teacher) }),
  model: Schema.Struct({
    form: TeacherValidation.State,
    subjects: Teacher.fields.subjects,
    absences: Teacher.fields.absences,
  }),
  message: TeacherFormMessage,
  events: TeacherFormEvents,
  restore: false,
}).make({
  init: ($) => {
    const { teacher } = $.props;
    return {
      form: TeacherValidation.init({
        name: teacher?.name ?? "",
        short: teacher?.short ?? "",
        hours: `${teacher?.hours ?? ""}`.replace(".", ","),
      }),
      subjects: teacher?.subjects ?? [],
      absences: teacher?.absences ?? [],
    };
  },
  update: {
    UpdatedName: ($, { value }) => {
      const { name, short } = $.model.form.values;
      const form = TeacherValidation.change($.model.form, "name", value);
      return $.evolve({
        form:
          $.props.teacher === null && short === shortOf(name)
            ? TeacherValidation.change(form, "short", shortOf(value))
            : form,
      });
    },
    UpdatedShort: ($, { value }) =>
      $.evolve({ form: (form) => TeacherValidation.change(form, "short", value) }),
    UpdatedHours: ($, { value }) =>
      $.evolve({ form: (form) => TeacherValidation.change(form, "hours", value) }),
    ChangedSubjects: ($, { subjects }) => $.evolve({ subjects }),
    ToggledLesson: ($, { weekday, period }) =>
      $.evolve({
        absences: (absences) => {
          const others = absences.filter((one) => one.weekday !== weekday || one.period !== period);
          return others.length < absences.length ? others : [...absences, { weekday, period }];
        },
      }),
    SubmittedPanel: ($) => $.evolve({ form: TeacherValidation.submit }),
    ChangedWaiting: ($, { waiting }) => $.emit(TeacherFormEvents.ChangedWaiting({ waiting })),
    ClosedPanel: ($) => $.emit(TeacherFormEvents.Closed()),
  },
  view: (h, { form, subjects, absences }) => {
    const { school, data, teacher } = h.props;
    const { fields } = TeacherValidation.validate(form);
    const valid = Option.getOrNull(
      TeacherValidation.validate(TeacherValidation.submit(form)).value,
    );
    const periods = data.term?.periods ?? [];
    const away = (weekday: number, period: number) =>
      absences.some((one) => one.weekday === weekday && one.period === period);
    return RecordPanel(h, {
      props: {
        school,
        kind: "teachers",
        id: teacher?.id ?? null,
        title: teacher?.name ?? "Neue Lehrkraft",
        body: valid && {
          name: valid.name,
          short: valid.short,
          hours: hoursOf(valid.hours),
          subjects: stillThere(subjects, data.subjects),
          absences: absences.filter((absence) => takesPlace(periods, absence)),
        },
      },
      onEmit: {
        Submitted: () => TeacherFormMessage.SubmittedPanel(),
        ChangedWaiting: ({ waiting }) => TeacherFormMessage.ChangedWaiting({ waiting }),
        Closed: () => TeacherFormMessage.ClosedPanel(),
      },
      slots: {
        fields: [
          h.div.class("two").children(
            Field(h, {
              label: "Name",
              type: "text",
              autocomplete: "off",
              field: fields.name,
              value: form.values.name,
              disabled: false,
              onInput: (value) => TeacherFormMessage.UpdatedName({ value }),
            }),
            Field(h, {
              label: "Kürzel",
              type: "text",
              autocomplete: "off",
              field: fields.short,
              value: form.values.short,
              disabled: false,
              onInput: (value) => TeacherFormMessage.UpdatedShort({ value }),
            }),
          ),
          Field(h, {
            label: "Deputat (Stunden pro Woche)",
            type: "text",
            autocomplete: "off",
            field: fields.hours,
            value: form.values.hours,
            disabled: false,
            onInput: (value) => TeacherFormMessage.UpdatedHours({ value }),
          }),
          Picks(h, {
            label: "Fächer",
            add: "Fach hinzufügen",
            options: data.subjects.map((one) => ({ ...one, colour: colourOf(one.name) })),
            picked: subjects,
            onChange: (subjects) => TeacherFormMessage.ChangedSubjects({ subjects }),
          }),
          h.fieldset.children(
            h.legend("Anwesenheit"),
            h.p
              .class("state")
              .children("Tippen Sie auf die Stunden, in denen die Lehrkraft nicht da ist."),
            h.div.class("presence").children(
              h.span(),
              days.map((day) => h.span.key(day).children(day.slice(0, 2))),
              [...new Set(periods.map(({ number }) => number))].flatMap((period) => [
                h.b.key(`${period}`).children(`${period}`),
                ...days.map((day, index) => {
                  const weekday = index + 1;
                  const there = !away(weekday, period);
                  const key = `${period} ${day}`;
                  return takesPlace(periods, { weekday, period })
                    ? h.button
                        .key(key)
                        .class("cell")
                        .attrs({
                          type: "button",
                          "aria-pressed": there ? "true" : "false",
                          "aria-label": `${day}, ${period}. Stunde verfügbar`,
                        })
                        .on("click", TeacherFormMessage.ToggledLesson({ weekday, period }))
                        .children(there ? "" : "×")
                    : h.span.key(key);
                }),
              ]),
            ),
          ),
        ],
      },
    });
  },
});
