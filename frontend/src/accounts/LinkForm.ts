import { Command, Component, UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";
import { AppRoute } from "../routes.ts";
import { Accounts, Purpose } from "./Accounts.ts";
import { Field } from "./Field.ts";

const LinkValidation = Validation.make({
  email: {
    required: "Bitte geben Sie Ihre E-Mail-Adresse ein.",
    rules: [Validation.Rule.email("Das ist keine gültige E-Mail-Adresse.")],
  },
});

export const LinkFormMessage = UiSchema.TaggedEnum({
  UpdatedEmail: { value: Schema.String },
  SubmittedForm: {},
  SucceededSendLink: {},
  FailedSendLink: { reason: Schema.String },
});

export class SendLink extends Command.Service<SendLink>()("accounts/SendLink", {
  args: { purpose: Purpose, email: Schema.String },
  success: LinkFormMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const accounts = yield* Accounts;
      return ({ purpose, email }) =>
        accounts.sendLink(purpose, email).pipe(
          Effect.match({
            onSuccess: () => LinkFormMessage.SucceededSendLink(),
            onFailure: ({ reason }) => LinkFormMessage.FailedSendLink({ reason }),
          }),
        );
    }),
  );
}

const texts = {
  register: {
    lead: "Wir schicken Ihnen einen Link. Darüber legen Sie Ihr Passwort fest.",
    sent: (email: string) =>
      `Wir haben einen Link an ${email} geschickt. Öffnen Sie ihn, um Ihr Passwort festzulegen.`,
  },
  reset: {
    lead: "Wir schicken Ihnen einen Link. Darüber legen Sie ein neues Passwort fest.",
    sent: (email: string) =>
      `Wenn es zu ${email} ein Konto gibt, ist ein Link unterwegs. Öffnen Sie ihn, um ein neues Passwort festzulegen.`,
  },
};

/** Asks for an email address and has a link mailed to it, to sign up or to recover a password. */
export const LinkFormNoDeps = Html.component({
  name: "LinkForm",
  props: Schema.Struct({ purpose: Purpose }),
  model: Schema.Struct({
    form: LinkValidation.State,
    status: Schema.Literals(["editing", "sending", "sent"]),
  }),
  message: LinkFormMessage,
  restore: false,
}).make({
  init: () => ({ form: LinkValidation.init({ email: "" }), status: "editing" as const }),
  update: {
    UpdatedEmail: ($, { value }) =>
      $.evolve({ form: (form) => LinkValidation.change(form, "email", value) }),
    SubmittedForm: ($) => {
      if ($.model.status !== "editing") return $.model;
      const form = LinkValidation.submit($.model.form);
      return Option.match(LinkValidation.validate(form).value, {
        onNone: () => $.evolve({ form }),
        onSome: ({ email }) =>
          $.set({ form, status: "sending" }).run(
            SendLink.make({ purpose: $.props.purpose, email: email.trim() }),
          ),
      });
    },
    SucceededSendLink: ($) => $.evolve({ status: "sent" }),
    FailedSendLink: ($, { reason }) =>
      $.evolve({
        status: "editing",
        form: (form) => LinkValidation.reject(form, { email: [reason] }),
      }),
  },
  view: (h, model) => {
    const { lead, sent } = texts[h.props.purpose];
    const { email } = LinkValidation.validate(model.form).fields;
    return h.section(
      model.status === "sent"
        ? h.p.class("status-banner").attr("role", "status").children(sent(email.value.trim()))
        : h.form
            .attr("novalidate", "")
            .on("submit", LinkFormMessage.SubmittedForm())
            .children(
              h.p(lead),
              Field(h, {
                label: "E-Mail-Adresse",
                type: "email",
                autocomplete: "username",
                field: email,
                value: email.value,
                disabled: model.status === "sending",
                onInput: (value) => LinkFormMessage.UpdatedEmail({ value }),
              }),
              h.button
                .class("button")
                .attr("type", "submit")
                .disabled(model.status === "sending")
                .children("Link anfordern"),
            ),
      h.p
        .class("aside")
        .children(h.a.attr("href", AppRoute.print(AppRoute.Login())).children("Zur Anmeldung")),
    );
  },
});

export const LinkForm = LinkFormNoDeps.pipe(
  Component.provide(SendLink.layer.pipe(Layer.provide(Accounts.layerHttp))),
);
