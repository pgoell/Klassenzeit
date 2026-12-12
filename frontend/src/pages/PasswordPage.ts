import { Command, Component, Head, Router, UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Option, Redacted, Schema } from "effect";
import { Accounts, SessionTag } from "../accounts/Accounts.ts";
import { Field } from "../accounts/Field.ts";
import { AppRoute } from "../routes.ts";

const Secret = Schema.Redacted(Schema.String);

const PasswordValidation = Validation.make({
  password: {
    value: Secret,
    required: "Please choose a password.",
    rules: [
      [
        (password) => [...Redacted.value(password)].length >= 12,
        "Please choose a password with at least 12 characters.",
      ],
    ],
  },
});

export const PasswordPageMessage = UiSchema.TaggedEnum({
  UpdatedPassword: { value: Secret },
  SubmittedForm: {},
  SucceededSetPassword: {},
  FailedSetPassword: { reason: Schema.String },
});

export class SetPassword extends Command.Service<SetPassword>()("accounts/SetPassword", {
  args: { password: Secret },
  success: PasswordPageMessage,
  invalidates: () => [SessionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const accounts = yield* Accounts;
      return ({ password }) =>
        accounts.setPassword(password).pipe(
          Effect.match({
            onSuccess: () => PasswordPageMessage.SucceededSetPassword(),
            onFailure: ({ reason }) => PasswordPageMessage.FailedSetPassword({ reason }),
          }),
        );
    }),
  );
}

/** Where a mailed link leads: its owner chooses a password and is logged in. */
export const PasswordPageNoDeps = Html.component({
  name: "PasswordPage",
  model: Schema.Struct({ form: PasswordValidation.State, sending: Schema.Boolean }),
  message: PasswordPageMessage,
  restore: false,
}).make({
  init: () => ({
    form: PasswordValidation.init({ password: Redacted.make("") }),
    sending: false,
  }),
  update: {
    UpdatedPassword: ($, { value }) =>
      $.evolve({ form: (form) => PasswordValidation.change(form, "password", value) }),
    SubmittedForm: ($) => {
      if ($.model.sending) return $.model;
      const form = PasswordValidation.submit($.model.form);
      return Option.match(PasswordValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: (values) => $.set({ form, sending: true }).run(SetPassword.make(values)),
      });
    },
    SucceededSetPassword: ($) =>
      $.run(Router.replace(AppRoute, AppRoute.Home()).pipe(Command.asNoop)),
    FailedSetPassword: ($, { reason }) =>
      $.evolve({
        sending: false,
        form: (form) => PasswordValidation.reject(form, { password: [reason] }),
      }),
  },
  head: () => [Head.title("Choose a password")],
  view: (h, model) => {
    const { password } = PasswordValidation.validate(model.form).fields;
    return h.section(
      h.h1("Choose a password"),
      h.form
        .attr("novalidate", "")
        .on("submit", PasswordPageMessage.SubmittedForm())
        .children(
          h.p("At least 12 characters. A few random words are easy to remember and hard to guess."),
          Field(h, {
            label: "Password",
            type: "password",
            autocomplete: "new-password",
            field: password,
            value: Redacted.value(password.value),
            disabled: model.sending,
            onInput: (value) =>
              PasswordPageMessage.UpdatedPassword({ value: Redacted.make(value) }),
          }),
          h.button.attr("type", "submit").disabled(model.sending).children("Save and log in"),
        ),
      h.p(h.a.attr("href", AppRoute.print(AppRoute.Forgot())).children("Ask for a new link")),
    );
  },
});

export const PasswordPage = PasswordPageNoDeps.pipe(
  Component.provide(SetPassword.layer.pipe(Layer.provide(Accounts.layerHttp))),
);
