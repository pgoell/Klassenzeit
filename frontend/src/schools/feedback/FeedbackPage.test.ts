import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
  FeedbackPageMessage,
  FeedbackPageNoDeps,
  LoadRecording,
  RemoveFeedback,
} from "./FeedbackPage.ts";

const spoken = {
  id: 4,
  school: "Lindenschule",
  email: "ada@example.com",
  page: "/schools/1",
  words: "",
  recorded: true,
  sent: 1_797_116_078,
};
const written = { ...spoken, id: 3, words: "Uns fehlt die nullte Stunde.", recorded: false };
const button = (name: string) => HtmlLocator.role("button", { name });

describe("FeedbackPage", () => {
  it.effect("shows what was written and plays what was said", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(FeedbackPageNoDeps, { email: "admin@example.com" });
      s.loaded("feedback", [spoken, written])
        .expect(Locator.text("Uns fehlt die nullte Stunde."))
        .toExist()
        .click(button("Anhören"))
        .expectExact(LoadRecording);
      assert.deepStrictEqual(s.pending[0]?.command.args, { feedback: 4 });
      s.resolve(
        LoadRecording,
        FeedbackPageMessage.SucceededLoadRecording({ feedback: 4, recording: "data:audio/webm,A" }),
      )
        .expect(HtmlLocator.label("Aufnahme von ada@example.com"))
        .toHaveAttribute("src", "data:audio/webm,A");
    }),
  );

  it.effect("deletes, and says why when it cannot", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(FeedbackPageNoDeps, { email: "admin@example.com" });
      s.loaded("feedback", [written])
        .click(button("Löschen"))
        .expectExact(RemoveFeedback)
        .resolve(RemoveFeedback, FeedbackPageMessage.FailedCommand({ reason: "Down." }))
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Down.");
    }),
  );
});
