import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { PasswordPageMessage, PasswordPageNoDeps, SetPassword } from "./PasswordPage.ts";

const password = HtmlLocator.label("Passwort");
const save = HtmlLocator.role("button", { name: "Speichern und anmelden" });

describe("PasswordPage", () => {
  it.effect("refuses a short password and shows that a link is used up", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(PasswordPageNoDeps, {});
      s.type(password, "eleven char")
        .click(save)
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Bitte wählen Sie ein Passwort mit mindestens 12 Zeichen.")
        .type(password, "twelve chars")
        .click(save)
        .expectExact(SetPassword)
        .resolve(SetPassword, PasswordPageMessage.FailedSetPassword({ reason: "Used already." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Used already.");
    }),
  );
});
