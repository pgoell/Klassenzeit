import { Route } from "@effect/ui";
import { Schema } from "effect";

export const AppRoute = Route.union({
  Home: Route.make("/"),
  Login: Route.make("/login"),
  SignUp: Route.make("/signup"),
  Forgot: Route.make("/forgot"),
  /** Mails link here, with the token after the `#`. */
  Password: Route.make("/password"),
  School: Route.make("/schools/:id", { params: { id: Schema.Number } }),
  Feedback: Route.make("/feedback"),
  Impressum: Route.make("/impressum"),
  Datenschutz: Route.make("/datenschutz"),
  NotFound: Route.make("/*"),
});
