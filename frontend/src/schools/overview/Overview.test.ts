import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { Refused } from "../../accounts/Api.ts";
import { DeleteSchool, DeleteSchoolEvents } from "./admin/DeleteSchool.ts";
import { SchoolForm, SchoolFormEvents } from "./admin/SchoolForm.ts";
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
        .expect(HtmlLocator.role("link", { name: "Lindenschule" }))
        .toHaveAttribute("href", "/schools/1")
        .expect(Locator.text("Bayern"))
        .toExist()
        .expect(HtmlLocator.role("button"))
        .toBeAbsent();
    }),
  );

  it.effect("lets the admin create the first school", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(OverviewNoDeps, { email: "admin@example.com" });
      s.loaded("schools", { email: "admin@example.com", admin: true, schools: [] })
        .click(HtmlLocator.role("button", { name: "Schule anlegen" }))
        .childEmit(SchoolForm, "new", SchoolFormEvents.Saved())
        .resolve(HtmlCommand.Focus, { found: true });
      assert.throws(() => s.childEmit(SchoolForm, "new", SchoolFormEvents.Saved()), /no child/);
    }),
  );

  it.effect("opens a school for the admin and closes it once it is deleted", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(OverviewNoDeps, { email: "admin@example.com" });
      const schools = [bergschule, lindenschule];
      s.loaded("schools", { email: "admin@example.com", admin: true, schools })
        .click(HtmlLocator.role("button", { name: "Lindenschule bearbeiten" }))
        .expect(HtmlLocator.role("heading", { name: "Lindenschule" }))
        .toExist()
        .childEmit(DeleteSchool, "1", DeleteSchoolEvents.Deleted())
        .resolve(HtmlCommand.Focus, { found: true })
        .expect(HtmlLocator.role("heading", { name: "Lindenschule" }))
        .toBeAbsent();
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

  it.effect("keeps the form until the server has answered, and frees the list when it goes", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(OverviewNoDeps, { email: "admin@example.com" });
      const answer = { email: "admin@example.com", admin: true };
      const button = (name: string) => HtmlLocator.role("button", { name });
      s.loaded("schools", { ...answer, schools: [bergschule, lindenschule] })
        .click(button("Lindenschule bearbeiten"))
        .childEmit(SchoolForm, "1", SchoolFormEvents.StartedSaving())
        .expect(button("Bergschule bearbeiten"))
        .toBeDisabled()
        .expect(button("Schule anlegen"))
        .toBeDisabled()
        .childEmit(SchoolForm, "1", SchoolFormEvents.Refused())
        .expect(button("Bergschule bearbeiten"))
        .toBeDisabled(false)
        .childEmit(SchoolForm, "1", SchoolFormEvents.StartedSaving())
        .loaded("schools", { ...answer, schools: [bergschule] })
        .expect(button("Bergschule bearbeiten"))
        .toBeDisabled(false);
    }),
  );
});
