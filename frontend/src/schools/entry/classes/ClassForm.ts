import { UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Option, Schema } from "effect";
import { Field } from "../../../accounts/Field.ts";
import { colourOf } from "../../colours/colours.ts";
import { hoursInGerman, hoursOf } from "../record/hours.ts";
import { Picks, stillThere } from "../record/Picks.ts";
import { RecordPanel } from "../record/RecordPanel.ts";
import { Class, Data } from "../SchoolData.ts";
import { nameOf, subjectsOf, sumOf } from "./curricula.ts";

const ClassValidation = Validation.make({
  name: {
    required: "Bitte geben Sie den Namen der Klasse ein, etwa 3a.",
    isEmpty: (name) => name.trim() === "",
    rules: [],
  },
  curriculum: { required: "Bitte wählen Sie eine Stundentafel.", rules: [] },
  room: { rules: [] },
});

export const ClassFormMessage = UiSchema.TaggedEnum({
  UpdatedName: { value: Schema.String },
  ChangedCurriculum: { value: Schema.String },
  ChangedRoom: { value: Schema.String },
  ChangedTeachers: { teachers: Schema.Array(Schema.Number) },
  AddedOverride: { value: Schema.String },
  UpdatedOverride: { subject: Schema.Number, value: Schema.String },
  RemovedOverride: { subject: Schema.Number },
  SubmittedPanel: {},
  ChangedWaiting: { waiting: Schema.Boolean },
  SavedAndNextPanel: {},
  ClosedPanel: {},
});

export const ClassFormEvents = UiSchema.TaggedEnum({
  ChangedWaiting: { waiting: Schema.Boolean },
  SavedAndNext: {},
  Closed: {},
});

export const ClassForm = Html.component({
  name: "ClassForm",
  props: Schema.Struct({ school: Schema.Number, data: Data, one: Schema.NullOr(Class) }),
  model: Schema.Struct({
    form: ClassValidation.State,
    teachers: Class.fields.teachers,
    overrides: Schema.Record(Schema.String, Schema.String),
  }),
  message: ClassFormMessage,
  events: ClassFormEvents,
  restore: false,
}).make({
  init: ($) => {
    const { one, data } = $.props;
    const only = data.curricula.length === 1 ? data.curricula[0]?.id : undefined;
    return {
      form: ClassValidation.init({
        name: one?.name ?? "",
        curriculum: `${one?.curriculum ?? only ?? ""}`,
        room: `${one?.room ?? ""}`,
      }),
      teachers: one?.teachers ?? [],
      overrides: Object.fromEntries(
        one?.subjects.map(({ subject, hours }) => [`${subject}`, hoursInGerman(hours)]) ?? [],
      ),
    };
  },
  update: {
    UpdatedName: ($, { value }) =>
      $.evolve({ form: (form) => ClassValidation.change(form, "name", value) }),
    ChangedCurriculum: ($, { value }) =>
      $.evolve({ form: (form) => ClassValidation.change(form, "curriculum", value) }),
    ChangedRoom: ($, { value }) =>
      $.evolve({ form: (form) => ClassValidation.change(form, "room", value) }),
    ChangedTeachers: ($, { teachers }) => $.evolve({ teachers }),
    AddedOverride: ($, { value }) =>
      value === ""
        ? $.model
        : $.evolve({
            overrides: (overrides) =>
              value in overrides ? overrides : { ...overrides, [value]: "" },
          }),
    UpdatedOverride: ($, { subject, value }) =>
      $.evolve({ overrides: (overrides) => ({ ...overrides, [`${subject}`]: value }) }),
    RemovedOverride: ($, { subject }) =>
      $.evolve({
        overrides: (overrides) => {
          const { [`${subject}`]: _, ...rest } = overrides;
          return rest;
        },
      }),
    SubmittedPanel: ($) => $.evolve({ form: ClassValidation.submit }),
    ChangedWaiting: ($, { waiting }) => $.emit(ClassFormEvents.ChangedWaiting({ waiting })),
    SavedAndNextPanel: ($) => $.emit(ClassFormEvents.SavedAndNext()),
    ClosedPanel: ($) => $.emit(ClassFormEvents.Closed()),
  },
  view: (h, { form, teachers, overrides }) => {
    const { school, data, one } = h.props;
    const { fields } = ClassValidation.validate(form);
    const valid = Option.getOrNull(ClassValidation.validate(ClassValidation.submit(form)).value);
    const table = data.curricula.find(({ id }) => `${id}` === form.values.curriculum);
    const base = new Map(table?.subjects.map(({ subject, hours }) => [subject, hours]) ?? []);
    const entries = data.subjects
      .filter(({ id }) => `${id}` in overrides)
      .map(({ id, name }) => ({
        subject: id,
        name,
        base: base.get(id) ?? 0,
        text: overrides[`${id}`] ?? "",
      }));
    const invalid = entries.filter(({ text }) => hoursOf(text) === undefined);
    const shownWrong = invalid.filter(({ text }) => text.trim() !== "" || form.submitted);
    const subjects = entries.flatMap(({ subject, base: planned, text }) => {
      const hours = hoursOf(text);
      return hours === undefined || hours === planned ? [] : [{ subject, hours }];
    });
    const total =
      table === undefined
        ? 0
        : sumOf(
            subjectsOf(
              {
                curriculum: table.id,
                subjects: entries.flatMap(({ subject, text }) => {
                  const hours = hoursOf(text);
                  return hours === undefined ? [] : [{ subject, hours }];
                }),
              },
              data,
            ).map(({ hours }) => hours),
          );
    const left = data.subjects.filter(({ id }) => !(`${id}` in overrides));
    const option = (id: number, name: string) =>
      h.option.key(`${id}`).attr("value", `${id}`).children(name);
    return RecordPanel(h, {
      props: {
        school,
        kind: "classes",
        id: one?.id ?? null,
        title: one === null ? "Neue Klasse" : `Klasse ${one.name}`,
        body:
          valid !== null && invalid.length === 0
            ? {
                name: valid.name,
                curriculum: Number(valid.curriculum),
                room: valid.room === "" ? null : Number(valid.room),
                teachers: stillThere(teachers, data.teachers),
                subjects,
              }
            : null,
      },
      onEmit: {
        Submitted: () => ClassFormMessage.SubmittedPanel(),
        ChangedWaiting: ({ waiting }) => ClassFormMessage.ChangedWaiting({ waiting }),
        SavedAndNext: () => ClassFormMessage.SavedAndNextPanel(),
        Closed: () => ClassFormMessage.ClosedPanel(),
      },
      slots: {
        fields: [
          Field(h, {
            label: "Name",
            type: "text",
            autocomplete: "off",
            field: fields.name,
            value: form.values.name,
            disabled: false,
            onInput: (value) => ClassFormMessage.UpdatedName({ value }),
          }),
          h.div.class("field").children(
            h.label.children(
              "Stundentafel",
              h.select
                .attr("aria-label", "Stundentafel")
                .value(form.values.curriculum)
                .on("change", ({ value }) => ClassFormMessage.ChangedCurriculum({ value }))
                .children(
                  h.option.attr("value", "").children("Bitte wählen"),
                  data.curricula.map((curriculum) => option(curriculum.id, nameOf(curriculum))),
                ),
            ),
            fields.curriculum._tag === "Invalid" &&
              h.p.attr("role", "alert").children(fields.curriculum.errors.join(" ")),
          ),
          h.label.children(
            "Klassenraum",
            h.select
              .value(form.values.room)
              .on("change", ({ value }) => ClassFormMessage.ChangedRoom({ value }))
              .children(
                h.option.attr("value", "").children("Kein eigener Raum"),
                data.rooms.map(({ id, name }) => option(id, name)),
              ),
          ),
          Picks(h, {
            label: "Klassenleitung",
            add: "Lehrkraft hinzufügen",
            options: data.teachers.map(({ id, name, short, colour }) =>
              data.colour_by === "teachers" && colour !== null
                ? { id, name: `${name} (${short})`, colour }
                : { id, name: `${name} (${short})` },
            ),
            picked: teachers,
            onChange: (teachers) => ClassFormMessage.ChangedTeachers({ teachers }),
          }),
          table !== undefined &&
            data.subjects.length > 0 &&
            h.fieldset.children(
              h.legend("Abweichende Stunden"),
              h.div.class("overrides").children(
                entries.length === 0
                  ? h.p
                      .class("state")
                      .children(
                        `Wie in der Stundentafel (${hoursInGerman(total)} Stunden). Nur Fächer wählen, die hier anders sind.`,
                      )
                  : h.div.class("hours").children(
                      entries.map(({ subject, name, base: planned, text }) =>
                        h.div
                          .key(`${subject}`)
                          .class("hours-row")
                          .children(
                            h.label.children(
                              h.span
                                .class("chip")
                                .attr(
                                  "style",
                                  data.colour_by === "subjects"
                                    ? `background:${colourOf(name)}`
                                    : undefined,
                                )
                                .children(name),
                              h.input
                                .attrs({
                                  type: "text",
                                  inputmode: "decimal",
                                  autocomplete: "off",
                                  placeholder: hoursInGerman(planned),
                                })
                                .value(text)
                                .on("input", ({ value }) =>
                                  ClassFormMessage.UpdatedOverride({ subject, value }),
                                ),
                            ),
                            planned > 0 &&
                              h.span
                                .class("hours-base")
                                .children(`statt ${hoursInGerman(planned)}`),
                            h.button
                              .class("hours-reset")
                              .attrs({
                                type: "button",
                                "aria-label": `${name} wie Stundentafel`,
                              })
                              .on("click", ClassFormMessage.RemovedOverride({ subject }))
                              .children("×"),
                          ),
                      ),
                      h.p.children("Zusammen", h.b(hoursInGerman(total))),
                    ),
                left.length > 0 &&
                  h.select
                    .class("chip")
                    .attr("aria-label", "Fach anpassen")
                    .value("")
                    .on("change", ({ value }) => ClassFormMessage.AddedOverride({ value }))
                    .children(
                      h.option.attr("value", "").children("Fach anpassen"),
                      left.map(({ id, name }) => {
                        const planned = base.get(id) ?? 0;
                        return option(
                          id,
                          planned > 0 ? `${name} (${hoursInGerman(planned)})` : name,
                        );
                      }),
                    ),
              ),
              shownWrong.length > 0 &&
                h.p
                  .attr("role", "alert")
                  .children(
                    `Bitte geben Sie bei ${shownWrong.map(({ name }) => name).join(", ")} eine Zahl wie 0, 2 oder 1,5 ein.`,
                  ),
            ),
        ],
      },
    });
  },
});
