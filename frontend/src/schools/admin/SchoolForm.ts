import { Command, Component, UiSchema, Validation } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";
import { Field } from "../../accounts/Field.ts";
import { School, Schools, SchoolsTag, states } from "../Schools.ts";

const SchoolValidation = Validation.make({
  name: {
    required: "Bitte geben Sie den Namen der Schule ein.",
    isEmpty: (name) => name.trim() === "",
    rules: [],
  },
  state: { required: "Bitte wählen Sie das Bundesland.", rules: [] },
});

const formOf = (school: typeof School.Type | null) =>
  SchoolValidation.init({ name: school?.name ?? "", state: school?.state ?? "" });

const NameInput = Html.ref("SchoolForm.name", "input");

/** A name is refused also when the server did not answer, so it may be sent again. */
const tryAgain = (form: typeof SchoolValidation.State.Type) =>
  SchoolValidation.change(form, "name", form.values.name);

export const SchoolFormMessage = UiSchema.TaggedEnum({
  UpdatedName: { value: Schema.String },
  ChangedState: { value: Schema.String },
  SubmittedForm: {},
  ClickedCancel: {},
  SucceededSaveSchool: {},
  FailedSaveSchool: { reason: Schema.String },
});

export const SchoolFormEvents = UiSchema.TaggedEnum({ Saved: {}, Cancelled: {} });

export class SaveSchool extends Command.Service<SaveSchool>()("schools/SaveSchool", {
  args: { school: Schema.NullOr(Schema.Number), name: Schema.String, state: Schema.String },
  success: SchoolFormMessage,
  invalidates: () => [SchoolsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const schools = yield* Schools;
      return ({ school, name, state }) =>
        (school === null ? schools.create(name, state) : schools.change(school, name, state)).pipe(
          Effect.match({
            onSuccess: () => SchoolFormMessage.SucceededSaveSchool(),
            onFailure: ({ reason }) => SchoolFormMessage.FailedSaveSchool({ reason }),
          }),
        );
    }),
  );
}

/** Changes a school, or creates one when there is none to change. */
export const SchoolFormNoDeps = Html.component({
  name: "SchoolForm",
  props: Schema.Struct({ school: Schema.NullOr(School) }),
  model: Schema.Struct({ form: SchoolValidation.State, sending: Schema.Boolean }),
  message: SchoolFormMessage,
  events: SchoolFormEvents,
  restore: false,
}).make({
  init: ($) => {
    const { school } = $.props;
    const start = $.set({ form: formOf(school), sending: false });
    return school === null
      ? start
      : start.run(HtmlCommand.Focus.make({ ref: NameInput }).pipe(Command.asNoop));
  },
  update: {
    UpdatedName: ($, { value }) =>
      $.evolve({ form: (form) => SchoolValidation.change(form, "name", value) }),
    ChangedState: ($, { value }) =>
      $.evolve({ form: (form) => SchoolValidation.change(form, "state", value) }),
    SubmittedForm: ($) => {
      if ($.model.sending) return $.model;
      const form = SchoolValidation.submit(tryAgain($.model.form));
      return Option.match(SchoolValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ name, state }) =>
          $.set({ form, sending: true }).run(
            SaveSchool.make({ school: $.props.school?.id ?? null, name: name.trim(), state }),
          ),
      });
    },
    ClickedCancel: ($) => $.emit(SchoolFormEvents.Cancelled()),
    SucceededSaveSchool: ($) =>
      $.set({ form: formOf(null), sending: false }).emit(SchoolFormEvents.Saved()),
    FailedSaveSchool: ($, { reason }) =>
      $.evolve({
        sending: false,
        form: (form) => SchoolValidation.reject(form, { name: [reason] }),
      }),
  },
  view: (h, model) => {
    const { school } = h.props;
    const { name, state } = SchoolValidation.validate(model.form).fields;
    return h.form
      .attr("novalidate", "")
      .on("submit", SchoolFormMessage.SubmittedForm())
      .children(
        h.h2(school === null ? "Schule anlegen" : "Schule bearbeiten"),
        Field(h, {
          label: "Name der Schule",
          type: "text",
          autocomplete: "off",
          ref: NameInput,
          field: name,
          value: name.value,
          disabled: model.sending,
          onInput: (value) => SchoolFormMessage.UpdatedName({ value }),
        }),
        h.div.class("field").children(
          h.label.children(
            "Bundesland",
            h.select
              .attrs({ "aria-invalid": state._tag === "Invalid" ? "true" : undefined })
              .value(state.value)
              .disabled(model.sending)
              .on("change", ({ value }) => SchoolFormMessage.ChangedState({ value }))
              .children(
                h.option.attr("value", "").children("Bitte wählen"),
                Object.entries(states).map(([code, label]) =>
                  h.option.attr("value", code).children(label),
                ),
              ),
          ),
          state._tag === "Invalid" && h.p.attr("role", "alert").children(state.errors.join(" ")),
        ),
        h.div.class("actions").children(
          h.button
            .class("button")
            .attr("type", "submit")
            .disabled(model.sending)
            .children(school === null ? "Schule anlegen" : "Speichern"),
          school !== null &&
            h.button
              .class("button quiet")
              .attr("type", "button")
              .on("click", SchoolFormMessage.ClickedCancel())
              .children("Abbrechen"),
        ),
      );
  },
});

export const SchoolForm = SchoolFormNoDeps.pipe(
  Component.provide(SaveSchool.layer.pipe(Layer.provide(Schools.layerHttp))),
);
