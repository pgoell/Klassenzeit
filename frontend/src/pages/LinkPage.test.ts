import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { LinkPageMessage, LinkPageNoDeps, SendLink } from "./LinkPage.ts";

const email = HtmlLocator.label("Email");
const send = HtmlLocator.role("button", { name: "Send the link" });

describe("LinkPage", () => {
  it.effect("asks for a link and says that it was sent", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(LinkPageNoDeps, { purpose: "reset" });
      s.type(email, "ada@example.com").click(send).expectExact(SendLink);
      assert.deepStrictEqual(s.pending[0]?.command.args, {
        purpose: "reset",
        email: "ada@example.com",
      });
      s.resolve(SendLink, LinkPageMessage.SucceededSendLink())
        .expect(HtmlLocator.role("status"))
        .toHaveText(
          "If ada@example.com has an account, a link is on its way. Open it to choose a new password.",
        );
    }),
  );

  it.effect("sends nothing without an address, and shows why the server refused", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(LinkPageNoDeps, { purpose: "register" });
      s.click(send)
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Please enter your email address.")
        .type(email, "ada@example.com")
        .click(send)
        .resolve(SendLink, LinkPageMessage.FailedSendLink({ reason: "Too many mails." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Too many mails.")
        .expect(send)
        .toBeDisabled(false);
    }),
  );
});
