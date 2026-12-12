import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { Refused } from "../accounts/Api.ts";
import { OverviewNoDeps } from "./Overview.ts";

const lindenschule = { id: 1, name: "Lindenschule", state: "HE" as const, planners: [] };
const bergschule = { id: 2, name: "Bergschule", state: "BY" as const, planners: [] };

describe("Overview", () => {
  it.effect("tells people without a school that they have none", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(OverviewNoDeps, { email: "ada@example.com" });
      s.loaded("schools", { email: "ada@example.com", admin: false, schools: [] })
        .expect(Locator.text("Ihr Konto gehört noch zu keiner Schule."))
        .toExist();
    }),
  );

  it.effect("shows planners their schools and nothing to change", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(OverviewNoDeps, { email: "ada@example.com" });
      s.loaded("schools", {
        email: "ada@example.com",
        admin: false,
        schools: [bergschule, lindenschule],
      })
        .expect(HtmlLocator.role("heading", { name: "Lindenschule" }))
        .toExist()
        .expect(Locator.text("Bayern"))
        .toExist()
        .expect(HtmlLocator.role("button"))
        .toBeAbsent();
    }),
  );

  it.effect("lets the admin create schools, also when there is none yet", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(OverviewNoDeps, { email: "admin@example.com" });
      s.loaded("schools", { email: "ada@example.com", admin: true, schools: [] })
        .expect(Locator.text("Ihr Konto gehört noch zu keiner Schule."))
        .toBeAbsent()
        .expect(Locator.tag("section"))
        .toExist();
    }),
  );

  it.effect("says so when the schools do not load", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(OverviewNoDeps, { email: "ada@example.com" });
      s.loadFailed("schools", new Refused({ reason: "down" }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Die Schulen lassen sich gerade nicht laden.");
    }),
  );
});
