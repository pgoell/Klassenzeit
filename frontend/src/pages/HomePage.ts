import { Command, Component, Head, Router, Subscription, UiSchema } from "@effect/ui";
import { Html, HtmlSubscription } from "@effect/ui/html";
import { Dialog } from "@effect/ui-kit";
import { Effect, Layer, Option, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Accounts, GetSession, Purpose, SessionTag } from "../accounts/Accounts.ts";
import { LinkForm } from "../accounts/LinkForm.ts";
import { LoginForm } from "../accounts/LoginForm.ts";
import { AppRoute } from "../routes.ts";
import { Overview } from "../schools/Overview.ts";
import { SchoolBar, SchoolPage } from "../schools/SchoolPage.ts";
import { Avatar } from "./Avatar.ts";
import { Brand } from "./Brand.ts";
import { Landing } from "./Landing.ts";
import { LegalLinks } from "./legal/LegalLinks.ts";

export const HomePageMessage = UiSchema.TaggedEnum({
  RequestedCloseDialog: {},
  ClickedLogOut: {},
  FocusedWindow: {},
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

/** Another tab may have logged someone else in since this one was last in front. */
export class RecheckSession extends Command.Service<RecheckSession>()("accounts/RecheckSession", {
  invalidates: () => [SessionTag],
}) {
  static readonly layer = this.toLayer(() => Effect.void);
}

const DialogKind = Schema.Literals(["login", ...Purpose.literals]);

const titles: Readonly<Record<typeof DialogKind.Type, string>> = {
  login: "Anmelden",
  register: "Registrieren",
  reset: "Passwort vergessen?",
};

const userOf = (session: AsyncResult.AsyncResult<typeof GetSession.success.Type, unknown>) =>
  Option.getOrNull(Option.flatten(AsyncResult.value(session)));

/**
 * The start page, or the page of a school. The address says which, and which dialog is open,
 * so a link can open one.
 */
export const HomePageNoDeps = Html.component({
  name: "HomePage",
  props: Schema.Struct({
    dialog: Schema.NullOr(DialogKind),
    school: Schema.optionalKey(Schema.Number),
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
    FocusedWindow: ($) => $.run(RecheckSession.make({})),
    FailedLogOut: ($, { reason }) => $.evolve({ error: reason }),
  },
  subscriptions: ({ props, queries }) => [
    HtmlSubscription.onWindow("focus", HomePageMessage.FocusedWindow()),
    (props.dialog === "login" || props.dialog === "register") &&
      userOf(queries.session) !== null &&
      Subscription.make("signedIn", Stream.make(HomePageMessage.RequestedCloseDialog())),
  ],
  head: ({ props }) => [
    Head.title(props.dialog === null ? "Klassenzeit" : `${titles[props.dialog]} · Klassenzeit`),
  ],
  view: (h, model) => {
    const { dialog, school } = h.props;
    const { session } = h.queries;
    const user = userOf(session);
    const loading = AsyncResult.isInitial(session);
    const kind = dialog === "reset" || (!loading && user === null) ? dialog : null;
    return h.div(
      AsyncResult.isFailure(session) &&
        h.p.class("notice").attr("role", "alert").children("Der Server antwortet nicht."),
      loading
        ? h.header.class("bar").children(Brand(h))
        : user !== null
          ? h.div.class("app").children(
              h.header.class("bar").children(
                Brand(h),
                school !== undefined &&
                  SchoolBar(h, {
                    key: `${school} ${user.email}`,
                    props: { email: user.email, id: school },
                  }),
                Avatar(h, user.email),
                h.button
                  .class("button quiet")
                  .on("click", HomePageMessage.ClickedLogOut())
                  .children("Abmelden"),
              ),
              h.section.class("start").children(
                model.error !== "" && h.p.attr("role", "alert").children(model.error),
                school === undefined
                  ? Overview(h, { key: user.email, props: { email: user.email } })
                  : SchoolPage(h, {
                      key: `${school} ${user.email}`,
                      props: { email: user.email, id: school },
                    }),
              ),
            )
          : Landing(h),
      kind !== null &&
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
                          LegalLinks(h),
                          dialog
                            .close(h.button.class("close").attr("aria-label", "Schließen"))
                            .children("×"),
                        ),
                    ),
                ),
            ),
        }),
    );
  },
});

export const HomePage = HomePageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(GetSession.layer, LogOut.layer, RecheckSession.layer).pipe(
      Layer.provide(Accounts.layerHttp),
    ),
  ),
);
