import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { PasswordPageMessage, PasswordPageNoDeps, SetPassword } from "./PasswordPage.ts";

const password = HtmlLocator.label("Password");
const save = HtmlLocator.role("button", { name: "Save and log in" });

describe("PasswordPage", () => {
  it.effect("refuses a short password and shows that a link is used up", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(PasswordPageNoDeps, {});
      s.type(password, "eleven char")
        .click(save)
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Please choose a password with at least 12 characters.")
        .type(password, "twelve chars")
        .click(save)
        .expectExact(SetPassword)
        .resolve(SetPassword, PasswordPageMessage.FailedSetPassword({ reason: "Used already." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Used already.");
    }),
  );
});
