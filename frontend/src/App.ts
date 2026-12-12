import { Head, Router, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { Brand } from "./pages/frame/Brand.ts";
import { HomePage } from "./pages/HomePage.ts";
import { DatenschutzPage } from "./pages/legal/DatenschutzPage.ts";
import { ImpressumPage } from "./pages/legal/ImpressumPage.ts";
import { LegalLinks } from "./pages/legal/LegalLinks.ts";
import { PasswordPage } from "./pages/password/PasswordPage.ts";
import { AppRoute } from "./routes.ts";

const AppMessage = UiSchema.TaggedEnum({ ChangedRoute: { route: AppRoute } });

const titles: { readonly [Tag in (typeof AppRoute.Type)["_tag"]]?: string } = {
  Impressum: "Impressum · Klassenzeit",
  Datenschutz: "Datenschutz · Klassenzeit",
};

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
  head: ({ model }) => [Head.title(titles[model.route._tag] ?? "Klassenzeit")],
  view: (h, { route }) =>
    h.main(
      AppRoute.match(route, {
        Home: () => HomePage(h, { props: { dialog: null } }),
        Login: () => HomePage(h, { props: { dialog: "login" } }),
        SignUp: () => HomePage(h, { props: { dialog: "register" } }),
        Forgot: () => HomePage(h, { props: { dialog: "reset" } }),
        School: ({ params }) => HomePage(h, { props: { dialog: null, school: { id: params.id } } }),
        SchoolPart: ({ params }) => HomePage(h, { props: { dialog: null, school: params } }),
        Feedback: () => HomePage(h, { props: { dialog: null, feedback: true } }),
        Password: () => PasswordPage(h, {}),
        Impressum: () => ImpressumPage(h),
        Datenschutz: () => DatenschutzPage(h),
        NotFound: () =>
          h.section.class("sheet").children(Brand(h), h.h1("Diese Seite gibt es nicht")),
      }),
      h.footer(LegalLinks(h)),
    ),
});
