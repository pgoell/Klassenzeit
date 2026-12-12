import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { Refused } from "../../accounts/Api.ts";
import { SubjectForm, SubjectFormEvents } from "./SubjectForm.ts";
import { RemoveSubject, SubjectListMessage, SubjectListNoDeps } from "./SubjectList.ts";

const subjects = [
  { id: 7, name: "Deutsch" },
  { id: 8, name: "Sport" },
];
const rename = HtmlLocator.role("button", { name: "Deutsch umbenennen" });

describe("SubjectList", () => {
  it.effect("puts the form in the place of the subject until the rename is over", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("subjects", subjects)
        .click(rename)
        .expect(rename)
        .toBeAbsent()
        .expect(HtmlLocator.role("button", { name: "Sport umbenennen" }))
        .toExist()
        .childEmit(SubjectForm, "7", SubjectFormEvents.Cancelled())
        .expect(rename)
        .toExist()
        .resolve(HtmlCommand.Focus, { found: true });
    }),
  );

  it.effect("says so when the subject goes away during the rename", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("subjects", subjects)
        .click(rename)
        .loaded("subjects", subjects.slice(1))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Das Fach, das Sie umbenennen, gibt es nicht mehr.");
    }),
  );

  it.effect("removes a subject, and says why when it cannot", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("subjects", subjects)
        .click(HtmlLocator.role("button", { name: "Sport löschen" }))
        .expectExact(RemoveSubject);
      assert.deepStrictEqual(s.pending[0]?.command.args, { school: 1, subject: 8 });
      s.resolve(RemoveSubject, SubjectListMessage.FailedRemoveSubject({ reason: "Down." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Down.");
    }),
  );

  it.effect("tells an empty list from one that does not load", () =>
    Effect.gen(function* () {
      const empty = Locator.text("Noch gibt es keine Fächer. Tragen Sie das erste ein.");
      const s = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      s.loaded("subjects", []).expect(empty).toExist();
      const failed = yield* HtmlScene.make(SubjectListNoDeps, { school: 1 });
      failed
        .loadFailed("subjects", new Refused({ reason: "down" }))
        .expect(empty)
        .toBeAbsent()
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Die Fächer lassen sich gerade nicht laden.");
    }),
  );
});
