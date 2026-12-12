import { Head, Router, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { HomePage } from "./pages/HomePage.ts";
import { LinkPage } from "./pages/LinkPage.ts";
import { LoginPage } from "./pages/LoginPage.ts";
import { PasswordPage } from "./pages/PasswordPage.ts";
import { AppRoute } from "./routes.ts";

const AppMessage = UiSchema.TaggedEnum({ ChangedRoute: { route: AppRoute } });

export const App = Html.component({
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Struct({ route: AppRoute }),
  message: AppMessage,
}).make({
  init: ($) => ({ route: $.props.route }),
  update: { ChangedRoute: (_, { route }) => ({ route }) },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route })),
  ],
  head: () => [Head.title("Klassenzeit")],
  view: (h, { route }) =>
    h.main(
      AppRoute.match(route, {
        Home: () => HomePage(h, {}),
        Login: () => LoginPage(h, {}),
        SignUp: () => LinkPage(h, { key: "register", props: { purpose: "register" } }),
        Forgot: () => LinkPage(h, { key: "reset", props: { purpose: "reset" } }),
        Password: () => PasswordPage(h, {}),
        NotFound: () =>
          h.section(
            h.h1("Page not found"),
            h.p(h.a.attr("href", AppRoute.print(AppRoute.Home())).children("Klassenzeit")),
          ),
      }),
    ),
});
