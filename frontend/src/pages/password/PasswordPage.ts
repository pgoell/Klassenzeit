import { Command, Component, Head, Router, UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Option, Redacted, Schema } from "effect";
import { Accounts, GetSession, Session, SessionTag } from "../../accounts/Accounts.ts";
import { Field } from "../../accounts/Field.ts";
import { AppRoute } from "../../routes.ts";
import { Brand } from "../frame/Brand.ts";

const Secret = Schema.Redacted(Schema.String);

const PasswordValidation = Validation.make({
  password: {
    value: Secret,
    required: "Bitte wählen Sie ein Passwort.",
    rules: [
      [
        (password) => [...Redacted.value(password)].length >= 12,
        "Bitte wählen Sie ein Passwort mit mindestens 12 Zeichen.",
      ],
    ],
  },
});

export const PasswordPageMessage = UiSchema.TaggedEnum({
  UpdatedPassword: { value: Secret },
  SubmittedForm: {},
  SucceededSetPassword: { session: Schema.Option(Session) },
  FailedSetPassword: { reason: Schema.String },
});

export class SetPassword extends Command.Service<SetPassword>()("accounts/SetPassword", {
  args: { password: Secret },
  success: PasswordPageMessage,
  invalidates: () => [SessionTag],
  writes: (message) =>
    message._tag === "SucceededSetPassword" && Option.isSome(message.session)
      ? [GetSession.set({}, message.session)]
      : [],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const accounts = yield* Accounts;
      return ({ password }) =>
        accounts.setPassword(password).pipe(
          Effect.andThen(accounts.session.pipe(Effect.orElseSucceed(() => Option.none()))),
          Effect.match({
            onSuccess: (session) => PasswordPageMessage.SucceededSetPassword({ session }),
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
  head: () => [Head.title("Passwort festlegen")],
  view: (h, model) => {
    const { password } = PasswordValidation.validate(model.form).fields;
    return h.section.class("sheet").children(
      Brand(h),
      h.h1("Passwort festlegen"),
      h.form
        .attr("novalidate", "")
        .on("submit", PasswordPageMessage.SubmittedForm())
        .children(
          h.p(
            "Mindestens 12 Zeichen. Ein paar zufällige Wörter sind leicht zu merken und schwer zu erraten.",
          ),
          Field(h, {
            label: "Passwort",
            type: "password",
            autocomplete: "new-password",
            field: password,
            value: Redacted.value(password.value),
            disabled: model.sending,
            onInput: (value) =>
              PasswordPageMessage.UpdatedPassword({ value: Redacted.make(value) }),
          }),
          h.button
            .class("button")
            .attr("type", "submit")
            .disabled(model.sending)
            .children("Speichern und anmelden"),
        ),
      h.p
        .class("aside")
        .children(
          h.a.attr("href", AppRoute.print(AppRoute.Forgot())).children("Neuen Link anfordern"),
        ),
    );
  },
});

export const PasswordPage = PasswordPageNoDeps.pipe(
  Component.provide(SetPassword.layer.pipe(Layer.provide(Accounts.layerHttp))),
);
