import { Route } from "@effect/ui";

export const AppRoute = Route.union({
  Home: Route.make("/"),
  Login: Route.make("/login"),
  SignUp: Route.make("/signup"),
  Forgot: Route.make("/forgot"),
  /** Mails link here, with the token after the `#`. */
  Password: Route.make("/password"),
  NotFound: Route.make("/*"),
});
