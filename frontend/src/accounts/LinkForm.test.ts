import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { LinkFormMessage, LinkFormNoDeps, SendLink } from "./LinkForm.ts";

const email = HtmlLocator.label("E-Mail-Adresse");
const send = HtmlLocator.role("button", { name: "Link anfordern" });

describe("LinkForm", () => {
  it.effect("asks for a link and says that it was sent", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(LinkFormNoDeps, { purpose: "reset" });
      s.type(email, "ada@example.com").click(send).expectExact(SendLink);
      assert.deepStrictEqual(s.pending[0]?.command.args, {
        purpose: "reset",
        email: "ada@example.com",
      });
      s.resolve(SendLink, LinkFormMessage.SucceededSendLink())
        .expect(HtmlLocator.role("status"))
        .toHaveText(
          "Wenn es zu ada@example.com ein Konto gibt, ist ein Link unterwegs. Öffnen Sie ihn, um ein neues Passwort festzulegen.",
        );
    }),
  );

  it.effect("sends nothing without an address, and shows why the server refused", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(LinkFormNoDeps, { purpose: "register" });
      s.click(send)
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Bitte geben Sie Ihre E-Mail-Adresse ein.")
        .type(email, "ada@example.com")
        .click(send)
        .resolve(SendLink, LinkFormMessage.FailedSendLink({ reason: "Too many mails." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Too many mails.")
        .expect(send)
        .toBeDisabled(false);
    }),
  );
});
