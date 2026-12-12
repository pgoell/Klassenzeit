import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { SchoolBarNoDeps, SchoolPageNoDeps } from "./SchoolPage.ts";

const email = "ada@example.com";
const lindenschule = { id: 1, name: "Lindenschule", state: "HE" as const, planners: [] };
const answer = { email, admin: false, schools: [lindenschule] };

describe("SchoolPage", () => {
  it.effect("names the school in the bar", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolBarNoDeps, { email, id: 1 });
      s.loaded("schools", answer)
        .expect(Locator.text("Lindenschule"))
        .toExist()
        .expect(HtmlLocator.role("link", { name: "Fächer" }))
        .toHaveAttribute("href", "/schools/1");
    }),
  );

  it.effect("says so when the account does not plan for that school", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolPageNoDeps, { email, id: 2 });
      s.loaded("schools", answer)
        .expect(Locator.text("Diese Schule gibt es nicht, oder Ihr Konto gehört nicht zu ihr."))
        .toExist();
    }),
  );
});
