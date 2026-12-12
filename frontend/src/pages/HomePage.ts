import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Accounts, GetSession, SessionTag } from "../accounts/Accounts.ts";
import { Counter } from "../counter/Counter.ts";
import { AppRoute } from "../routes.ts";

export const HomePageMessage = UiSchema.TaggedEnum({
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

export const HomePageNoDeps = Html.component({
  name: "HomePage",
  model: Schema.Struct({ error: Schema.String }),
  message: HomePageMessage,
  queries: { session: { query: GetSession, args: () => ({}) } },
  restore: false,
}).make({
  init: () => ({ error: "" }),
  update: {
    ClickedLogOut: ($) => $.evolve({ error: "" }).run(LogOut.make({})),
    SucceededLogOut: ($) => $.model,
    FailedLogOut: ($, { reason }) => $.evolve({ error: reason }),
  },
  view: (h, model) =>
    h.section(
      h.h1("Klassenzeit"),
      AsyncResult.match(h.queries.session, {
        onInitial: () => h.p("Loading…"),
        onFailure: () => h.p.attr("role", "alert").children("The server does not answer."),
        onSuccess: ({ value }) =>
          Option.match(value, {
            onNone: () =>
              h.div(
                h.p("The timetabler for schools."),
                h.p(h.a.attr("href", AppRoute.print(AppRoute.SignUp())).children("Sign up")),
                h.p(h.a.attr("href", AppRoute.print(AppRoute.Login())).children("Log in")),
              ),
            onSome: ({ email }) =>
              h.div(
                h.p(`Logged in as ${email}`),
                Counter(h, {}),
                h.button.on("click", HomePageMessage.ClickedLogOut()).children("Log out"),
                model.error !== "" && h.p.attr("role", "alert").children(model.error),
              ),
          }),
      }),
    ),
});

export const HomePage = HomePageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(GetSession.layer, LogOut.layer).pipe(Layer.provide(Accounts.layerHttp)),
  ),
);
