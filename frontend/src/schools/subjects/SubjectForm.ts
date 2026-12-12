import { Command, Component, UiSchema, Validation } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";
import { Field } from "../../accounts/Field.ts";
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
  SucceededSaveSubject: {},
  FailedSaveSubject: { name: Schema.String, reason: Schema.String },
});

export const SubjectFormEvents = UiSchema.TaggedEnum({ Saved: {}, Cancelled: {} });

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
 * Renames a subject, or adds one when there is none to rename. People type one subject after
 * another, so adding empties the input at once and does not wait for the server. A name it
 * refuses comes back into the input, unless the next one is there already.
 */
export const SubjectFormNoDeps = Html.component({
  name: "SubjectForm",
  props: Schema.Struct({ school: Schema.Number, subject: Schema.NullOr(Subject) }),
  model: Schema.Struct({ form: SubjectValidation.State, refused: Schema.String }),
  message: SubjectFormMessage,
  events: SubjectFormEvents,
  restore: false,
}).make({
  init: ($) => {
    const { subject } = $.props;
    const start = $.set({ form: formOf(subject?.name ?? ""), refused: "" });
    return subject === null
      ? start
      : start.run(HtmlCommand.Focus.make({ ref: NameInput }).pipe(Command.asNoop));
  },
  update: {
    UpdatedName: ($, { value }) =>
      $.evolve({ form: (form) => SubjectValidation.change(form, "name", value) }),
    SubmittedForm: ($) => {
      const form = SubjectValidation.submit(tryAgain($.model.form));
      return Option.match(SubjectValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ name }) =>
          $.set({ form: $.props.subject === null ? formOf("") : form, refused: "" }).run(
            SaveSubject.make({
              school: $.props.school,
              subject: $.props.subject?.id ?? null,
              name: name.trim(),
            }),
          ),
      });
    },
    ClickedCancel: ($) => $.emit(SubjectFormEvents.Cancelled()),
    SucceededSaveSubject: ($) => $.emit(SubjectFormEvents.Saved()),
    FailedSaveSubject: ($, { name, reason }) => {
      const typed = $.model.form.values.name.trim();
      return typed === "" || typed === name
        ? $.evolve({ form: SubjectValidation.reject(formOf(name), { name: [reason] }) })
        : $.evolve({ refused: `${name}: ${reason}` });
    },
  },
  view: (h, model) => {
    const { subject } = h.props;
    const { name } = SubjectValidation.validate(model.form).fields;
    return h.form
      .class("inline")
      .attr("novalidate", "")
      .on("submit", SubjectFormMessage.SubmittedForm())
      .children(
        Field(h, {
          label: subject === null ? "Neues Fach" : `Neuer Name für ${subject.name}`,
          type: "text",
          autocomplete: "off",
          ref: NameInput,
          field: name,
          value: name.value,
          disabled: false,
          onInput: (value) => SubjectFormMessage.UpdatedName({ value }),
        }),
        h.button
          .class("button")
          .attr("type", "submit")
          .children(subject === null ? "Hinzufügen" : "Speichern"),
        subject !== null &&
          h.button
            .class("button quiet")
            .attr("type", "button")
            .on("click", SubjectFormMessage.ClickedCancel())
            .children("Abbrechen"),
        model.refused !== "" && h.p.attr("role", "alert").children(model.refused),
      );
  },
});

export const SubjectForm = SubjectFormNoDeps.pipe(
  Component.provide(SaveSubject.layer.pipe(Layer.provide(Subjects.layerHttp))),
);
