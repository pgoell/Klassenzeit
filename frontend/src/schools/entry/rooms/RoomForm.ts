import { UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Option, Schema } from "effect";
import { Field } from "../../../accounts/Field.ts";
import { colourOf } from "../../colours/colours.ts";
import { includes, LessonGrid, toggled, toggledDay } from "../record/lessons.ts";
import { Picks, stillThere } from "../record/Picks.ts";
import { RecordPanel } from "../record/RecordPanel.ts";
import { Data, Room, takesPlace } from "../SchoolData.ts";

const RoomValidation = Validation.make({
  name: {
    required: "Bitte geben Sie einen Namen oder eine Nummer ein.",
    isEmpty: (name) => name.trim() === "",
    rules: [],
  },
  unitsAtOnce: {
    required: "Bitte geben Sie eine Zahl ein.",
    rules: [[(typed) => /^\s*[1-9]\d?\s*$/.test(typed), "Bitte geben Sie eine Zahl ab 1 ein."]],
  },
});

export const RoomFormMessage = UiSchema.TaggedEnum({
  UpdatedName: { value: Schema.String },
  UpdatedUnitsAtOnce: { value: Schema.String },
  ChangedSubjects: { subjects: Schema.Array(Schema.Number) },
  ChangedLimited: { limited: Schema.Boolean },
  ToggledLesson: { weekday: Schema.Number, period: Schema.Number },
  ToggledDay: { weekday: Schema.Number },
  SubmittedPanel: {},
  ChangedWaiting: { waiting: Schema.Boolean },
  SavedAndNextPanel: {},
  ClosedPanel: {},
});

export const RoomFormEvents = UiSchema.TaggedEnum({
  ChangedWaiting: { waiting: Schema.Boolean },
  SavedAndNext: {},
  Closed: {},
});

export const RoomForm = Html.component({
  name: "RoomForm",
  props: Schema.Struct({ school: Schema.Number, data: Data, room: Schema.NullOr(Room) }),
  model: Schema.Struct({
    form: RoomValidation.State,
    subjects: Room.fields.subjects,
    lessons: Room.fields.lessons,
  }),
  message: RoomFormMessage,
  events: RoomFormEvents,
  restore: false,
}).make({
  init: ($) => ({
    form: RoomValidation.init({
      name: $.props.room?.name ?? "",
      unitsAtOnce: `${$.props.room?.units_at_once ?? 1}`,
    }),
    subjects: $.props.room?.subjects ?? [],
    lessons: $.props.room?.lessons ?? null,
  }),
  update: {
    UpdatedName: ($, { value }) =>
      $.evolve({ form: (form) => RoomValidation.change(form, "name", value) }),
    UpdatedUnitsAtOnce: ($, { value }) =>
      $.evolve({ form: (form) => RoomValidation.change(form, "unitsAtOnce", value) }),
    ChangedSubjects: ($, { subjects }) => $.evolve({ subjects }),
    ChangedLimited: ($, { limited }) => $.evolve({ lessons: limited ? [] : null }),
    ToggledLesson: ($, { weekday, period }) =>
      $.evolve({ lessons: (lessons) => toggled(lessons ?? [], { weekday, period }) }),
    ToggledDay: ($, { weekday }) =>
      $.evolve({
        lessons: (lessons) =>
          toggledDay(lessons ?? [], $.props.data.term?.periods ?? [], weekday, true),
      }),
    SubmittedPanel: ($) => $.evolve({ form: RoomValidation.submit }),
    ChangedWaiting: ($, { waiting }) => $.emit(RoomFormEvents.ChangedWaiting({ waiting })),
    SavedAndNextPanel: ($) => $.emit(RoomFormEvents.SavedAndNext()),
    ClosedPanel: ($) => $.emit(RoomFormEvents.Closed()),
  },
  view: (h, { form, subjects, lessons }) => {
    const { school, data, room } = h.props;
    const periods = data.term?.periods ?? [];
    const { fields } = RoomValidation.validate(form);
    const valid = Option.getOrNull(RoomValidation.validate(RoomValidation.submit(form)).value);
    return RecordPanel(h, {
      props: {
        school,
        kind: "rooms",
        id: room?.id ?? null,
        title: room?.name ?? "Neuer Raum",
        body: valid && {
          name: valid.name,
          units_at_once: Number(valid.unitsAtOnce),
          subjects: stillThere(subjects, data.subjects),
          lessons: lessons?.filter((lesson) => takesPlace(periods, lesson)) ?? null,
        },
      },
      onEmit: {
        Submitted: () => RoomFormMessage.SubmittedPanel(),
        ChangedWaiting: ({ waiting }) => RoomFormMessage.ChangedWaiting({ waiting }),
        SavedAndNext: () => RoomFormMessage.SavedAndNextPanel(),
        Closed: () => RoomFormMessage.ClosedPanel(),
      },
      slots: {
        fields: [
          Field(h, {
            label: "Name oder Nummer",
            type: "text",
            autocomplete: "off",
            field: fields.name,
            value: form.values.name,
            disabled: false,
            onInput: (value) => RoomFormMessage.UpdatedName({ value }),
          }),
          Field(h, {
            label: "Wie viele Klassen passen gleichzeitig hinein?",
            type: "text",
            autocomplete: "off",
            field: fields.unitsAtOnce,
            value: form.values.unitsAtOnce,
            disabled: false,
            onInput: (value) => RoomFormMessage.UpdatedUnitsAtOnce({ value }),
          }),
          Picks(h, {
            label: "Fachraum für",
            add: "Fach hinzufügen",
            options:
              data.colour_by === "subjects"
                ? data.subjects.map((one) => ({ ...one, colour: colourOf(one.name) }))
                : data.subjects,
            picked: subjects,
            onChange: (subjects) => RoomFormMessage.ChangedSubjects({ subjects }),
          }),
          h.p.class("state").children("Ein gewöhnliches Klassenzimmer braucht hier kein Fach."),
          data.term !== null &&
            h.label.children(
              "Verfügbar",
              h.select
                .attr("aria-label", "Verfügbar")
                .value(lessons === null ? "always" : "limited")
                .on("change", ({ value }) =>
                  RoomFormMessage.ChangedLimited({ limited: value === "limited" }),
                )
                .children(
                  h.option.attr("value", "always").children("Immer"),
                  h.option.attr("value", "limited").children("Nur in bestimmten Stunden"),
                ),
            ),
          lessons !== null &&
            h.div.children(
              h.p
                .class("state")
                .children("Tippen Sie auf die Stunden, in denen Sie den Raum nutzen können."),
              LessonGrid(h, {
                periods,
                isFree: (lesson) => includes(lessons, lesson),
                onToggle: (lesson) => RoomFormMessage.ToggledLesson(lesson),
                onToggleDay: (weekday) => RoomFormMessage.ToggledDay({ weekday }),
              }),
            ),
        ],
      },
    });
  },
});
