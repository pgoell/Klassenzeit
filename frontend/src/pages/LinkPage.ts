import { Command, Component, Head, UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";
import { Accounts, Purpose } from "../accounts/Accounts.ts";
import { Field } from "../accounts/Field.ts";
import { AppRoute } from "../routes.ts";

const LinkValidation = Validation.make({
  email: {
    required: "Please enter your email address.",
    rules: [Validation.Rule.email("This is not a valid email address.")],
  },
});

export const LinkPageMessage = UiSchema.TaggedEnum({
  UpdatedEmail: { value: Schema.String },
  SubmittedForm: {},
  SucceededSendLink: {},
  FailedSendLink: { reason: Schema.String },
});

export class SendLink extends Command.Service<SendLink>()("accounts/SendLink", {
  args: { purpose: Purpose, email: Schema.String },
  success: LinkPageMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const accounts = yield* Accounts;
      return ({ purpose, email }) =>
        accounts.sendLink(purpose, email).pipe(
          Effect.match({
            onSuccess: () => LinkPageMessage.SucceededSendLink(),
            onFailure: ({ reason }) => LinkPageMessage.FailedSendLink({ reason }),
          }),
        );
    }),
  );
}

const texts = {
  register: {
    title: "Sign up",
    lead: "We mail you a link. Open it to choose your password.",
    sent: (email: string) => `We sent a link to ${email}. Open it to choose your password.`,
  },
  reset: {
    title: "Forgot your password?",
    lead: "We mail you a link. Open it to choose a new password.",
    sent: (email: string) =>
      `If ${email} has an account, a link is on its way. Open it to choose a new password.`,
  },
};

/** Asks for an email address and has a link mailed to it, to sign up or to recover a password. */
export const LinkPageNoDeps = Html.component({
  name: "LinkPage",
  props: Schema.Struct({ purpose: Purpose }),
  model: Schema.Struct({
    form: LinkValidation.State,
    status: Schema.Literals(["editing", "sending", "sent"]),
  }),
  message: LinkPageMessage,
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
  head: ({ props }) => [Head.title(texts[props.purpose].title)],
  view: (h, model) => {
    const { title, lead, sent } = texts[h.props.purpose];
    const { email } = LinkValidation.validate(model.form).fields;
    return h.section(
      h.h1(title),
      model.status === "sent"
        ? h.p.attr("role", "status").children(sent(email.value.trim()))
        : h.form
            .attr("novalidate", "")
            .on("submit", LinkPageMessage.SubmittedForm())
            .children(
              h.p(lead),
              Field(h, {
                label: "Email",
                type: "email",
                autocomplete: "username",
                field: email,
                value: email.value,
                disabled: model.status === "sending",
                onInput: (value) => LinkPageMessage.UpdatedEmail({ value }),
              }),
              h.button
                .attr("type", "submit")
                .disabled(model.status === "sending")
                .children("Send the link"),
            ),
      h.p(h.a.attr("href", AppRoute.print(AppRoute.Login())).children("Log in")),
    );
  },
});

export const LinkPage = LinkPageNoDeps.pipe(
  Component.provide(SendLink.layer.pipe(Layer.provide(Accounts.layerHttp))),
);
