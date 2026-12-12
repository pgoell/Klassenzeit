import { Command, Component, Router, UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Option, Redacted, Schema } from "effect";
import { AppRoute } from "../routes.ts";
import { Accounts, SessionTag } from "./Accounts.ts";
import { Field } from "./Field.ts";

const Secret = Schema.Redacted(Schema.String);

const LoginValidation = Validation.make({
  email: { required: "Bitte geben Sie Ihre E-Mail-Adresse ein.", rules: [] },
  password: { value: Secret, required: "Bitte geben Sie Ihr Passwort ein.", rules: [] },
});

export const LoginFormMessage = UiSchema.TaggedEnum({
  UpdatedEmail: { value: Schema.String },
  UpdatedPassword: { value: Secret },
  SubmittedForm: {},
  SucceededLogIn: {},
  FailedLogIn: { reason: Schema.String },
});

export class LogIn extends Command.Service<LogIn>()("accounts/LogIn", {
  args: { email: Schema.String, password: Secret },
  success: LoginFormMessage,
  invalidates: () => [SessionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const accounts = yield* Accounts;
      return ({ email, password }) =>
        accounts.logIn(email, password).pipe(
          Effect.match({
            onSuccess: () => LoginFormMessage.SucceededLogIn(),
            onFailure: ({ reason }) => LoginFormMessage.FailedLogIn({ reason }),
          }),
        );
    }),
  );
}

export const LoginFormNoDeps = Html.component({
  name: "LoginForm",
  model: Schema.Struct({ form: LoginValidation.State, sending: Schema.Boolean }),
  message: LoginFormMessage,
  restore: false,
}).make({
  init: () => ({
    form: LoginValidation.init({ email: "", password: Redacted.make("") }),
    sending: false,
  }),
  update: {
    UpdatedEmail: ($, { value }) =>
      $.evolve({ form: (form) => LoginValidation.change(form, "email", value) }),
    UpdatedPassword: ($, { value }) =>
      $.evolve({ form: (form) => LoginValidation.change(form, "password", value) }),
    SubmittedForm: ($) => {
      if ($.model.sending) return $.model;
      const form = LoginValidation.submit($.model.form);
      return Option.match(LoginValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: (values) => $.set({ form, sending: true }).run(LogIn.make(values)),
      });
    },
    SucceededLogIn: ($) => $.run(Router.replace(AppRoute, AppRoute.Home()).pipe(Command.asNoop)),
    FailedLogIn: ($, { reason }) =>
      $.evolve({
        sending: false,
        form: (form) => LoginValidation.reject(form, { password: [reason] }),
      }),
  },
  view: (h, model) => {
    const { email, password } = LoginValidation.validate(model.form).fields;
    return h.section(
      h.form
        .attr("novalidate", "")
        .on("submit", LoginFormMessage.SubmittedForm())
        .children(
          Field(h, {
            label: "E-Mail-Adresse",
            type: "email",
            autocomplete: "username",
            field: email,
            value: email.value,
            disabled: model.sending,
            onInput: (value) => LoginFormMessage.UpdatedEmail({ value }),
          }),
          Field(h, {
            label: "Passwort",
            type: "password",
            autocomplete: "current-password",
            field: password,
            value: Redacted.value(password.value),
            disabled: model.sending,
            onInput: (value) => LoginFormMessage.UpdatedPassword({ value: Redacted.make(value) }),
          }),
          h.button
            .class("button")
            .attr("type", "submit")
            .disabled(model.sending)
            .children("Anmelden"),
        ),
      h.p
        .class("aside")
        .children(
          h.a.attr("href", AppRoute.print(AppRoute.Forgot())).children("Passwort vergessen?"),
          h.a.attr("href", AppRoute.print(AppRoute.SignUp())).children("Konto anlegen"),
        ),
    );
  },
});

export const LoginForm = LoginFormNoDeps.pipe(
  Component.provide(LogIn.layer.pipe(Layer.provide(Accounts.layerHttp))),
);
