import { Command, Component, UiSchema, Validation } from "@effect/ui";
import { Html, HtmlCommand, HtmlSubscription } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";
import { Field } from "../../../accounts/Field.ts";
import { colourOf } from "../../colours/colours.ts";
import { Subject, Subjects, SubjectsTag } from "./Subjects.ts";

const SubjectValidation = Validation.make({
  name: {
    required: "Bitte geben Sie den Namen des Fachs ein.",
    isEmpty: (name) => name.trim() === "",
    rules: [],
  },
});

const formOf = (name: string) => SubjectValidation.init({ name });

/** A name the server refused may be free by now, so it may be sent again. */
const tryAgain = (form: typeof SubjectValidation.State.Type) =>
  SubjectValidation.change(form, "name", form.values.name);

const NameInput = Html.ref("SubjectForm.name", "input");

export const SubjectFormMessage = UiSchema.TaggedEnum({
  UpdatedName: { value: Schema.String },
  SubmittedForm: {},
  ClickedCancel: {},
  ClickedRemove: {},
  ClickedKeep: {},
  ConfirmedRemove: {},
  SucceededSaveSubject: {},
  FailedSaveSubject: { name: Schema.String, reason: Schema.String },
});

export const SubjectFormEvents = UiSchema.TaggedEnum({
  /** The server has something to answer, so the form has to stay until `Settled`. */
  StartedSaving: {},
  Settled: {},
  Saved: {},
  Cancelled: {},
  RequestedRemove: {},
});

export class SaveSubject extends Command.Service<SaveSubject>()("subjects/SaveSubject", {
  args: { school: Schema.Number, subject: Schema.NullOr(Schema.Number), name: Schema.String },
  success: SubjectFormMessage,
  mode: "queue",
  invalidates: () => [SubjectsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const subjects = yield* Subjects;
      return ({ school, subject, name }) =>
        (subject === null
          ? subjects.add(school, name)
          : subjects.rename(school, subject, name)
        ).pipe(
          Effect.match({
            onSuccess: () => SubjectFormMessage.SucceededSaveSubject(),
            onFailure: ({ reason }) => SubjectFormMessage.FailedSaveSubject({ name, reason }),
          }),
        );
    }),
  );
}

/**
 * The panel beside the list: renames a subject, or adds one when there is none to rename.
 * People type one subject after another, so adding empties the input at once and does not
 * wait for the server. A name it refuses comes back into the input, unless the next one is
 * there already.
 */
export const SubjectFormNoDeps = Html.component({
  name: "SubjectForm",
  props: Schema.Struct({
    school: Schema.Number,
    subject: Schema.NullOr(Subject),
    coloured: Schema.Boolean,
  }),
  model: Schema.Struct({
    form: SubjectValidation.State,
    /** How many names the server has not answered yet. */
    saving: Schema.Number,
    /** Close as soon as it has, unless it refuses one. */
    closing: Schema.Boolean,
    asking: Schema.Boolean,
    refused: Schema.Array(Schema.Struct({ name: Schema.String, reason: Schema.String })),
  }),
  message: SubjectFormMessage,
  events: SubjectFormEvents,
  restore: false,
}).make({
  init: ($) =>
    $.set({
      form: formOf($.props.subject?.name ?? ""),
      saving: 0,
      closing: false,
      asking: false,
      refused: [],
    }).run(HtmlCommand.Focus.make({ ref: NameInput }).pipe(Command.asNoop)),
  update: {
    UpdatedName: ($, { value }) =>
      $.evolve({ form: (form) => SubjectValidation.change(form, "name", value) }),
    SubmittedForm: ($) => {
      const { subject, school } = $.props;
      const { saving } = $.model;
      if (subject !== null && saving > 0) return $.model;
      const form = SubjectValidation.submit(tryAgain($.model.form));
      return Option.match(SubjectValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: (valid) => {
          const name = valid.name.trim();
          return $.evolve({
            form: subject === null ? formOf("") : form,
            saving: saving + 1,
            refused: (refused) => refused.filter((one) => one.name !== name),
          })
            .emit(SubjectFormEvents.StartedSaving())
            .run(SaveSubject.make({ school, subject: subject?.id ?? null, name }));
        },
      });
    },
    ClickedCancel: ($) =>
      $.model.saving > 0 ? $.evolve({ closing: true }) : $.emit(SubjectFormEvents.Cancelled()),
    ClickedRemove: ($) => $.evolve({ asking: true }),
    ClickedKeep: ($) => $.evolve({ asking: false }),
    ConfirmedRemove: ($) => $.evolve({ asking: false }).emit(SubjectFormEvents.RequestedRemove()),
    SucceededSaveSubject: ($) => {
      const saving = $.model.saving - 1;
      const step = $.evolve({ saving }).emit(SubjectFormEvents.Saved());
      if (saving > 0) return step;
      const settled = step.emit(SubjectFormEvents.Settled());
      return $.model.closing ? settled.emit(SubjectFormEvents.Cancelled()) : settled;
    },
    FailedSaveSubject: ($, { name, reason }) => {
      const saving = $.model.saving - 1;
      const typed = $.model.form.values.name.trim();
      const step =
        typed === "" || typed === name
          ? $.evolve({
              saving,
              closing: false,
              form: SubjectValidation.reject(formOf(name), { name: [reason] }),
            })
          : $.evolve({
              saving,
              closing: false,
              refused: (refused) => [
                ...refused.filter((one) => one.name !== name),
                { name, reason },
              ],
            });
      return saving > 0 ? step : step.emit(SubjectFormEvents.Settled());
    },
  },
  subscriptions: ({ model }) => [
    !model.asking &&
      HtmlSubscription.shortcuts([
        { key: "Escape", message: SubjectFormMessage.ClickedCancel(), whileTyping: true },
      ]),
  ],
  view: (h, model) => {
    const { subject } = h.props;
    const { name } = SubjectValidation.validate(model.form).fields;
    const preview = name.value.trim();
    return h.section
      .class("edit")
      .attr("aria-labelledby", "edit-title")
      .children(
        h.h2.id("edit-title").children(subject === null ? "Neues Fach" : subject.name),
        h.form
          .attr("novalidate", "")
          .on("submit", SubjectFormMessage.SubmittedForm())
          .children(
            Field(h, {
              label: "Name",
              type: "text",
              autocomplete: "off",
              ref: NameInput,
              field: name,
              value: name.value,
              disabled: false,
              onInput: (value) => SubjectFormMessage.UpdatedName({ value }),
            }),
            h.props.coloured &&
              preview !== "" &&
              h.div
                .class("subject-preview")
                .attr("aria-hidden", "true")
                .children(
                  "Farbe:",
                  h.span
                    .class("subject")
                    .attr("style", `background:${colourOf(preview)}`)
                    .children(preview),
                ),
            subject === null &&
              h.p.class("state").children("Tipp: Mit Enter direkt das nächste Fach eintragen."),
            model.refused.map((one) =>
              h.p.key(one.name).attr("role", "alert").children(`${one.name}: ${one.reason}`),
            ),
            h.div.class("end").children(
              h.button
                .class("button quiet")
                .attr("type", "button")
                .on("click", SubjectFormMessage.ClickedCancel())
                .children(subject === null ? "Fertig" : "Abbrechen"),
              h.button
                .class("button")
                .attr("type", "submit")
                .children(subject === null ? "Hinzufügen" : "Speichern"),
            ),
          ),
        subject !== null &&
          model.asking &&
          h.div
            .class("confirm")
            .attrs({ role: "group", "aria-labelledby": "confirm-remove" })
            .children(
              h.p
                .id("confirm-remove")
                .children(
                  `${subject.name} löschen? Das Fach verschwindet auch bei Lehrkräften und Räumen.`,
                ),
              h.div
                .class("end")
                .children(
                  h.button
                    .class("button quiet")
                    .on("click", SubjectFormMessage.ClickedKeep())
                    .children("Behalten"),
                  h.button
                    .class("button danger")
                    .on("click", SubjectFormMessage.ConfirmedRemove())
                    .children("Löschen"),
                ),
            ),
        subject !== null &&
          !model.asking &&
          h.button
            .class("plain danger-link")
            .disabled(model.saving > 0)
            .on("click", SubjectFormMessage.ClickedRemove())
            .children("Fach löschen"),
      );
  },
});

export const SubjectForm = SubjectFormNoDeps.pipe(
  Component.provide(SaveSubject.layer.pipe(Layer.provide(Subjects.layerHttp))),
);
