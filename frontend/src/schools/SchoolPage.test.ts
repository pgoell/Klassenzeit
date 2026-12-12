import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Cause, Effect } from "effect";
import { SchoolSettings } from "./admin/SchoolSettings.ts";
import { SchoolPageNoDeps } from "./SchoolPage.ts";

const email = "ada@example.com";
const lindenschule = { id: 1, name: "Lindenschule", state: "HE" as const, planners: [] };
const answer = { email, admin: false, schools: [lindenschule] };

describe("SchoolPage", () => {
  it.effect("shows planners the school of the address and no way to change it", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolPageNoDeps, { email, id: 1 });
      s.loaded("schools", answer)
        .expect(HtmlLocator.role("heading", { name: "Lindenschule" }))
        .toExist()
        .expect(Locator.text("Hessen"))
        .toExist();
      assert.throws(() => s.childFailure(SchoolSettings, Cause.die("shown")), /no child/);
    }),
  );

  it.effect("lets the admin change the school", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolPageNoDeps, { email, id: 1 });
      s.loaded("schools", { ...answer, admin: true }).childFailure(
        SchoolSettings,
        Cause.die("shown"),
      );
    }),
  );

  it.effect("says so when the account does not plan for that school", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SchoolPageNoDeps, { email, id: 2 });
      s.loaded("schools", answer)
        .expect(Locator.text("Diese Schule gibt es nicht, oder Ihr Konto gehört nicht zu ihr."))
        .toExist()
        .expect(HtmlLocator.role("heading"))
        .toBeAbsent();
    }),
  );
});
