import { Route } from "@effect/ui";
import { Schema } from "effect";

/** What a school has a page for besides its subjects, and the name on the tab. */
export const parts = {
  classes: "Klassen",
  curricula: "Stundentafeln",
  teachers: "Lehrkräfte",
  rooms: "Räume",
  times: "Zeiten",
} as const;

export const Part = Schema.Literals(Object.keys(parts) as ReadonlyArray<keyof typeof parts>);

export const AppRoute = Route.union({
  Home: Route.make("/"),
  Login: Route.make("/login"),
  SignUp: Route.make("/signup"),
  Forgot: Route.make("/forgot"),
  /** Mails link here, with the token after the `#`. */
  Password: Route.make("/password"),
  School: Route.make("/schools/:id", { params: { id: Schema.Number } }),
  SchoolPart: Route.make("/schools/:id/:part", { params: { id: Schema.Number, part: Part } }),
  Feedback: Route.make("/feedback"),
  Impressum: Route.make("/impressum"),
  Datenschutz: Route.make("/datenschutz"),
  NotFound: Route.make("/*"),
});
