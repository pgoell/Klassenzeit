import { Command, Component, Head, Router, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Dialog } from "@effect/ui-kit";
import { Effect, Layer, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Accounts, GetSession, SessionTag } from "../accounts/Accounts.ts";
import { LinkForm } from "../accounts/LinkForm.ts";
import { LoginForm } from "../accounts/LoginForm.ts";
import { Counter } from "../counter/Counter.ts";
import { AppRoute } from "../routes.ts";
import { Brand } from "./Brand.ts";
import { Landing } from "./Landing.ts";

export const HomePageMessage = UiSchema.TaggedEnum({
  RequestedCloseDialog: {},
  ClickedLogOut: {},
  SucceededLogOut: {},
  FailedLogOut: { reason: Schema.String },
});

export class LogOut extends Command.Service<LogOut>()("accounts/LogOut", {
  success: HomePageMessage,
  invalidates: () => [SessionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const accounts = yield* Accounts;
      return () =>
        accounts.logOut.pipe(
          Effect.match({
            onSuccess: () => HomePageMessage.SucceededLogOut(),
            onFailure: ({ reason }) => HomePageMessage.FailedLogOut({ reason }),
          }),
        );
    }),
  );
}

const titles = {
  login: "Anmelden",
  register: "Registrieren",
  reset: "Passwort vergessen?",
};

/** The start page. Its address says which dialog is open, so a link can open one. */
export const HomePageNoDeps = Html.component({
  name: "HomePage",
  props: Schema.Struct({
    dialog: Schema.NullOr(Schema.Literals(["login", "register", "reset"])),
  }),
  model: Schema.Struct({ error: Schema.String }),
  message: HomePageMessage,
  queries: { session: { query: GetSession, args: () => ({}) } },
  restore: false,
}).make({
  init: () => ({ error: "" }),
  update: {
    RequestedCloseDialog: ($) =>
      $.run(Router.replace(AppRoute, AppRoute.Home()).pipe(Command.asNoop)),
    ClickedLogOut: ($) => $.evolve({ error: "" }).run(LogOut.make({})),
    SucceededLogOut: ($) => $.model,
    FailedLogOut: ($, { reason }) => $.evolve({ error: reason }),
  },
  head: ({ props }) => [
    Head.title(props.dialog === null ? "Klassenzeit" : `${titles[props.dialog]} · Klassenzeit`),
  ],
  view: (h, model) => {
    const kind = h.props.dialog;
    if (kind !== null) {
      return h.div(
        Landing(h),
        Dialog(h, {
          key: kind,
          props: { open: true },
          onEmit: {
            RequestedOpen: () => undefined,
            RequestedClose: () => HomePageMessage.RequestedCloseDialog(),
            Settled: () => undefined,
          },
          view: (dialog) =>
            h.div(
              dialog
                .portal(h.dialog)
                ?.children(
                  dialog.backdrop(h.div.class("backdrop")),
                  dialog
                    .viewport(h.div.class("viewport"))
                    .children(
                      dialog
                        .popup(h.div.class("popup"))
                        .children(
                          dialog.title(h.h2).children(titles[kind]),
                          kind === "login"
                            ? LoginForm(h, {})
                            : LinkForm(h, { props: { purpose: kind } }),
                          dialog
                            .close(h.button.class("close").attr("aria-label", "Schließen"))
                            .children("×"),
                        ),
                    ),
                ),
            ),
        }),
      );
    }
    return AsyncResult.match(h.queries.session, {
      onInitial: () => h.header.class("bar").children(Brand(h)),
      onFailure: () =>
        h.div(
          h.p.class("notice").attr("role", "alert").children("Der Server antwortet nicht."),
          Landing(h),
        ),
      onSuccess: ({ value }) =>
        Option.match(value, {
          onNone: () => Landing(h),
          onSome: ({ email }) =>
            h.div(
              h.header
                .class("bar")
                .children(
                  Brand(h),
                  h.span.class("who").children(email),
                  h.button
                    .class("button quiet")
                    .on("click", HomePageMessage.ClickedLogOut())
                    .children("Abmelden"),
                ),
              h.section
                .class("start")
                .children(
                  model.error !== "" && h.p.attr("role", "alert").children(model.error),
                  Counter(h, {}),
                ),
            ),
        }),
    });
  },
});

export const HomePage = HomePageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(GetSession.layer, LogOut.layer).pipe(Layer.provide(Accounts.layerHttp)),
  ),
);
