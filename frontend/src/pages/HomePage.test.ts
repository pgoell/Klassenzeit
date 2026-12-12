import { Component, Router } from "@effect/ui";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Dialog, DialogEvents } from "@effect/ui-kit/Dialog";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Option } from "effect";
import { Refused } from "../accounts/Api.ts";
import { HomePageMessage, HomePageNoDeps, RecheckSession } from "./HomePage.ts";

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

  it.effect("asks again who is logged in when the window comes to the front", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(HomePageNoDeps, { dialog: null });
      const logOut = HtmlLocator.role("button", { name: "Abmelden" });
      s.loaded("session", Option.some({ email: "ada@example.com" }))
        .fireWindow("focus")
        .expectExact(RecheckSession)
        .resolve(RecheckSession, Component.noop)
        .loaded("session", Option.none())
        .expect(logOut)
        .toBeAbsent();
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

  it.effect("sends people who are logged in from the login dialog to their start page", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(HomePageNoDeps, { dialog: "login" });
      s.expect(HtmlLocator.role("dialog"))
        .toBeAbsent()
        .loaded("session", Option.some({ email: "ada@example.com" }))
        .expect(HtmlLocator.role("button", { name: "Abmelden" }))
        .toExist()
        .expect(HtmlLocator.role("img", { name: "ada@example.com" }))
        .toExist()
        .expect(HtmlLocator.role("dialog"))
        .toBeAbsent()
        .subscription("signedIn", HomePageMessage.RequestedCloseDialog())
        .expectExact(Router.Replace)
        .resolve(Router.Replace, "navigated");
    }),
  );

  it.effect("lets people who are logged in ask for a new password", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(HomePageNoDeps, { dialog: "reset" });
      s.loaded("session", Option.some({ email: "ada@example.com" }))
        .expect(HtmlLocator.role("button", { name: "Abmelden" }))
        .toExist()
        .childEmit(Dialog, "reset", DialogEvents.RequestedClose({ reason: "escape-key" }))
        .expectExact(Router.Replace)
        .resolve(Router.Replace, "navigated");
      assert.notInclude(s.subscriptions, "signedIn");
    }),
  );
});
