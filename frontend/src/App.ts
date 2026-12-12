import { Head, Router, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { Brand } from "./pages/Brand.ts";
import { HomePage } from "./pages/HomePage.ts";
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
        Home: () => HomePage(h, { props: { dialog: null } }),
        Login: () => HomePage(h, { props: { dialog: "login" } }),
        SignUp: () => HomePage(h, { props: { dialog: "register" } }),
        Forgot: () => HomePage(h, { props: { dialog: "reset" } }),
        Password: () => PasswordPage(h, {}),
        NotFound: () =>
          h.section.class("sheet").children(Brand(h), h.h1("Diese Seite gibt es nicht")),
      }),
    ),
});
