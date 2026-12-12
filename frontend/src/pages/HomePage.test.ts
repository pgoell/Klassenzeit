import { Router } from "@effect/ui";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Dialog, DialogEvents } from "@effect/ui-kit/Dialog";
import { describe, it } from "@effect/vitest";
import { Effect, Option } from "effect";
import { Refused } from "../accounts/Accounts.ts";
import { HomePageNoDeps } from "./HomePage.ts";

describe("HomePage", () => {
  it.effect("invites visitors who are not logged in to register", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(HomePageNoDeps, { dialog: null });
      s.loaded("session", Option.none())
        .expect(HtmlLocator.role("link", { name: "Registrieren" }))
        .toHaveAttribute("href", "/signup")
        .expect(HtmlLocator.role("link", { name: "Anmelden" }))
        .toHaveAttribute("href", "/login");
    }),
  );

  it.effect("still shows the landing page when the server does not answer", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(HomePageNoDeps, { dialog: null });
      s.loadFailed("session", new Refused({ reason: "down" }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Der Server antwortet nicht.")
        .expect(HtmlLocator.role("link", { name: "Registrieren" }))
        .toHaveAttribute("href", "/signup");
    }),
  );

  it.effect("goes back to the start page when a dialog asks to close", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(HomePageNoDeps, { dialog: "login" });
      s.loaded("session", Option.none())
        .childEmit(Dialog, "login", DialogEvents.RequestedClose({ reason: "escape-key" }))
        .expectExact(Router.Replace)
        .resolve(Router.Replace, "navigated");
    }),
  );
});
