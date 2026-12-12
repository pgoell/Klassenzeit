import { Command, Component, UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";
import { Field } from "../../../accounts/Field.ts";
import { School, Schools, SchoolsTag } from "../../Schools.ts";

const PlannerValidation = Validation.make({
  email: {
    required: "Bitte geben Sie eine E-Mail-Adresse ein.",
    rules: [Validation.Rule.email("Das ist keine gültige E-Mail-Adresse.")],
  },
});

const empty = PlannerValidation.init({ email: "" });

/** An address the server refused may be fine now, when its owner has signed up since. */
const tryAgain = (form: typeof PlannerValidation.State.Type) =>
  PlannerValidation.change(form, "email", form.values.email);

export const PlannersMessage = UiSchema.TaggedEnum({
  UpdatedEmail: { value: Schema.String },
  SubmittedForm: {},
  SucceededAddPlanner: {},
  FailedAddPlanner: { reason: Schema.String },
  ClickedRemove: { account: Schema.Number },
  SucceededRemovePlanner: {},
  FailedRemovePlanner: { reason: Schema.String },
});

export class AddPlanner extends Command.Service<AddPlanner>()("schools/AddPlanner", {
  args: { school: Schema.Number, email: Schema.String },
  success: PlannersMessage,
  invalidates: () => [SchoolsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const schools = yield* Schools;
      return ({ school, email }) =>
        schools.addPlanner(school, email).pipe(
          Effect.match({
            onSuccess: () => PlannersMessage.SucceededAddPlanner(),
            onFailure: ({ reason }) => PlannersMessage.FailedAddPlanner({ reason }),
          }),
        );
    }),
  );
}

export class RemovePlanner extends Command.Service<RemovePlanner>()("schools/RemovePlanner", {
  args: { school: Schema.Number, account: Schema.Number },
  success: PlannersMessage,
  invalidates: () => [SchoolsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const schools = yield* Schools;
      return ({ school, account }) =>
        schools.removePlanner(school, account).pipe(
          Effect.match({
            onSuccess: () => PlannersMessage.SucceededRemovePlanner(),
            onFailure: ({ reason }) => PlannersMessage.FailedRemovePlanner({ reason }),
          }),
        );
    }),
  );
}

/** Who plans for a school, for the admin to change. */
export const PlannersNoDeps = Html.component({
  name: "Planners",
  props: Schema.Struct({ school: School }),
  model: Schema.Struct({
    form: PlannerValidation.State,
    sending: Schema.Boolean,
    error: Schema.String,
  }),
  message: PlannersMessage,
  restore: false,
}).make({
  init: () => ({ form: empty, sending: false, error: "" }),
  update: {
    UpdatedEmail: ($, { value }) =>
      $.evolve({ form: (form) => PlannerValidation.change(form, "email", value) }),
    SubmittedForm: ($) => {
      if ($.model.sending) return $.model;
      const form = PlannerValidation.submit(tryAgain($.model.form));
      return Option.match(PlannerValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ email }) =>
          $.evolve({ form, sending: true }).run(
            AddPlanner.make({ school: $.props.school.id, email: email.trim() }),
          ),
      });
    },
    SucceededAddPlanner: ($) => $.evolve({ form: empty, sending: false }),
    FailedAddPlanner: ($, { reason }) =>
      $.evolve({
        sending: false,
        form: (form) => PlannerValidation.reject(form, { email: [reason] }),
      }),
    ClickedRemove: ($, { account }) =>
      $.evolve({ error: "" }).run(RemovePlanner.make({ school: $.props.school.id, account })),
    SucceededRemovePlanner: ($) => $.model,
    FailedRemovePlanner: ($, { reason }) => $.evolve({ error: reason }),
  },
  view: (h, model) => {
    const { name, planners } = h.props.school;
    const { email } = PlannerValidation.validate(model.form).fields;
    return h.section
      .class("planners")
      .attr("aria-labelledby", "planners-title")
      .children(
        h.h3.id("planners-title").children("Stundenplanung"),
        planners.length === 0
          ? h.p.class("state").children("Noch plant niemand für diese Schule.")
          : h.ul.attr("aria-label", `Stundenplanung ${name}`).children(
              planners.map((planner) =>
                h.li.key(`${planner.id}`).children(
                  h.span(planner.email),
                  h.button
                    .class("remove")
                    .attr("aria-label", `${planner.email} entfernen`)
                    .on("click", PlannersMessage.ClickedRemove({ account: planner.id }))
                    .children("×"),
                ),
              ),
            ),
        model.error !== "" && h.p.attr("role", "alert").children(model.error),
        h.form
          .attr("novalidate", "")
          .on("submit", PlannersMessage.SubmittedForm())
          .children(
            Field(h, {
              label: "E-Mail-Adresse",
              type: "email",
              autocomplete: "off",
              field: email,
              value: email.value,
              disabled: model.sending,
              onInput: (value) => PlannersMessage.UpdatedEmail({ value }),
            }),
            h.button
              .class("button quiet")
              .attr("type", "submit")
              .disabled(model.sending)
              .children("Hinzufügen"),
          ),
      );
  },
});

export const Planners = PlannersNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(AddPlanner.layer, RemovePlanner.layer).pipe(Layer.provide(Schools.layerHttp)),
  ),
);
