import { Command, Component, UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";
import { Field } from "../../accounts/Field.ts";
import { Schools, SchoolsTag, states } from "../Schools.ts";

const SchoolValidation = Validation.make({
  name: {
    required: "Bitte geben Sie den Namen der Schule ein.",
    isEmpty: (name) => name.trim() === "",
    rules: [],
  },
  state: { required: "Bitte wählen Sie das Bundesland.", rules: [] },
});

const empty = SchoolValidation.init({ name: "", state: "" });

/** A name is refused also when the server did not answer, so it may be sent again. */
const tryAgain = (form: typeof SchoolValidation.State.Type) =>
  SchoolValidation.change(form, "name", form.values.name);

export const NewSchoolMessage = UiSchema.TaggedEnum({
  UpdatedName: { value: Schema.String },
  ChangedState: { value: Schema.String },
  SubmittedForm: {},
  SucceededCreateSchool: {},
  FailedCreateSchool: { reason: Schema.String },
});

export class CreateSchool extends Command.Service<CreateSchool>()("schools/CreateSchool", {
  args: { name: Schema.String, state: Schema.String },
  success: NewSchoolMessage,
  invalidates: () => [SchoolsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const schools = yield* Schools;
      return ({ name, state }) =>
        schools.create(name, state).pipe(
          Effect.match({
            onSuccess: () => NewSchoolMessage.SucceededCreateSchool(),
            onFailure: ({ reason }) => NewSchoolMessage.FailedCreateSchool({ reason }),
          }),
        );
    }),
  );
}

export const NewSchoolNoDeps = Html.component({
  name: "NewSchool",
  model: Schema.Struct({ form: SchoolValidation.State, sending: Schema.Boolean }),
  message: NewSchoolMessage,
  restore: false,
}).make({
  init: () => ({ form: empty, sending: false }),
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
          $.set({ form, sending: true }).run(CreateSchool.make({ name: name.trim(), state })),
      });
    },
    SucceededCreateSchool: () => ({ form: empty, sending: false }),
    FailedCreateSchool: ($, { reason }) =>
      $.evolve({
        sending: false,
        form: (form) => SchoolValidation.reject(form, { name: [reason] }),
      }),
  },
  view: (h, model) => {
    const { name, state } = SchoolValidation.validate(model.form).fields;
    return h.form
      .attr("novalidate", "")
      .on("submit", NewSchoolMessage.SubmittedForm())
      .children(
        h.h2("Schule anlegen"),
        Field(h, {
          label: "Name der Schule",
          type: "text",
          autocomplete: "off",
          field: name,
          value: name.value,
          disabled: model.sending,
          onInput: (value) => NewSchoolMessage.UpdatedName({ value }),
        }),
        h.div.class("field").children(
          h.label.children(
            "Bundesland",
            h.select
              .attrs({ "aria-invalid": state._tag === "Invalid" ? "true" : undefined })
              .value(state.value)
              .disabled(model.sending)
              .on("change", ({ value }) => NewSchoolMessage.ChangedState({ value }))
              .children(
                h.option.attr("value", "").children("Bitte wählen"),
                Object.entries(states).map(([code, label]) =>
                  h.option.attr("value", code).children(label),
                ),
              ),
          ),
          state._tag === "Invalid" && h.p.attr("role", "alert").children(state.errors.join(" ")),
        ),
        h.button
          .class("button")
          .attr("type", "submit")
          .disabled(model.sending)
          .children("Schule anlegen"),
      );
  },
});

export const NewSchool = NewSchoolNoDeps.pipe(
  Component.provide(CreateSchool.layer.pipe(Layer.provide(Schools.layerHttp))),
);
