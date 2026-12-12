import { Command, Component, Head, Router, UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Option, Redacted, Schema } from "effect";
import { Accounts, SessionTag } from "../accounts/Accounts.ts";
import { Field } from "../accounts/Field.ts";
import { AppRoute } from "../routes.ts";

const Secret = Schema.Redacted(Schema.String);

const LoginValidation = Validation.make({
  email: { required: "Please enter your email address.", rules: [] },
  password: { value: Secret, required: "Please enter your password.", rules: [] },
});

export const LoginPageMessage = UiSchema.TaggedEnum({
  UpdatedEmail: { value: Schema.String },
  UpdatedPassword: { value: Secret },
  SubmittedForm: {},
  SucceededLogIn: {},
  FailedLogIn: { reason: Schema.String },
});

export class LogIn extends Command.Service<LogIn>()("accounts/LogIn", {
  args: { email: Schema.String, password: Secret },
  success: LoginPageMessage,
  invalidates: () => [SessionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const accounts = yield* Accounts;
      return ({ email, password }) =>
        accounts.logIn(email, password).pipe(
          Effect.match({
            onSuccess: () => LoginPageMessage.SucceededLogIn(),
            onFailure: ({ reason }) => LoginPageMessage.FailedLogIn({ reason }),
          }),
        );
    }),
  );
}

export const LoginPageNoDeps = Html.component({
  name: "LoginPage",
  model: Schema.Struct({ form: LoginValidation.State, sending: Schema.Boolean }),
  message: LoginPageMessage,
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
  head: () => [Head.title("Log in")],
  view: (h, model) => {
    const { email, password } = LoginValidation.validate(model.form).fields;
    return h.section(
      h.h1("Log in"),
      h.form
        .attr("novalidate", "")
        .on("submit", LoginPageMessage.SubmittedForm())
        .children(
          Field(h, {
            label: "Email",
            type: "email",
            autocomplete: "username",
            field: email,
            value: email.value,
            disabled: model.sending,
            onInput: (value) => LoginPageMessage.UpdatedEmail({ value }),
          }),
          Field(h, {
            label: "Password",
            type: "password",
            autocomplete: "current-password",
            field: password,
            value: Redacted.value(password.value),
            disabled: model.sending,
            onInput: (value) => LoginPageMessage.UpdatedPassword({ value: Redacted.make(value) }),
          }),
          h.button.attr("type", "submit").disabled(model.sending).children("Log in"),
        ),
      h.p(h.a.attr("href", AppRoute.print(AppRoute.Forgot())).children("Forgot your password?")),
      h.p(h.a.attr("href", AppRoute.print(AppRoute.SignUp())).children("Sign up")),
    );
  },
});

export const LoginPage = LoginPageNoDeps.pipe(
  Component.provide(LogIn.layer.pipe(Layer.provide(Accounts.layerHttp))),
);
