import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { App } from "../../App.ts";
import { AppRoute } from "../../routes.ts";

describe("LegalLinks", () => {
  for (const route of [
    AppRoute.Home(),
    AppRoute.Password(),
    AppRoute.Impressum(),
    AppRoute.Datenschutz(),
    AppRoute.NotFound({ params: { "*": "gone" } }),
  ]) {
    it.effect(`stand below ${route._tag}`, () =>
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(App, { route });
        s.expect(HtmlLocator.role("link", { name: "Impressum" }))
          .toHaveAttribute("href", "/impressum")
          .expect(HtmlLocator.role("link", { name: "Datenschutz" }))
          .toHaveAttribute("href", "/datenschutz");
      }),
    );
  }
});
