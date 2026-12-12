import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Dialog, DialogEvents } from "@effect/ui-kit/Dialog";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
  FeedbackButtonMessage,
  FeedbackButtonNoDeps,
  SendFeedback,
  StartRecording,
  StopRecording,
} from "./FeedbackButton.ts";

const button = (name: string) => HtmlLocator.role("button", { name });
const words = HtmlLocator.label("Ihr Feedback");
const alert = HtmlLocator.role("alert");
const recording = "data:audio/webm;base64,AAAA";

describe("FeedbackButton", () => {
  it.effect("sends what was written, and keeps it when the server does not take it", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(FeedbackButtonNoDeps, { school: 1 });
      s.click(button("Feedback"))
        .click(button("Abschicken"))
        .expect(alert)
        .toHaveText("Bitte schreiben Sie etwas, oder nehmen Sie etwas auf.")
        .type(words, "Uns fehlt die nullte Stunde.")
        .click(button("Abschicken"))
        .expectExact(SendFeedback);
      assert.deepStrictEqual(s.pending[0]?.command.args, {
        school: 1,
        words: "Uns fehlt die nullte Stunde.",
        recording: null,
      });
      s.resolve(SendFeedback, FeedbackButtonMessage.FailedSendFeedback({ reason: "Down." }))
        .expect(alert)
        .toHaveText("Down.")
        .expect(words)
        .toHaveValue("Uns fehlt die nullte Stunde.")
        .click(button("Abschicken"))
        .resolve(SendFeedback, FeedbackButtonMessage.SucceededSendFeedback())
        .expect(HtmlLocator.role("status"))
        .toExist();
    }),
  );

  it.effect("records, and sends the sound without a word", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(FeedbackButtonNoDeps, { school: 1 });
      s.click(button("Feedback"))
        .click(button("Sprachnachricht aufnehmen"))
        .resolve(StartRecording, FeedbackButtonMessage.SucceededStartRecording())
        .subscription("clock", FeedbackButtonMessage.Ticked({ seconds: 1 }))
        .click(button("Aufnahme beenden (0:01)"))
        .resolve(StopRecording, FeedbackButtonMessage.SucceededStopRecording({ recording }))
        .click(button("Abschicken"))
        .expectExact(SendFeedback);
      assert.deepStrictEqual(s.pending[0]?.command.args, { school: 1, words: "", recording });
      s.resolve(SendFeedback, FeedbackButtonMessage.SucceededSendFeedback());
    }),
  );

  it.effect("stops after five minutes", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(FeedbackButtonNoDeps, { school: 1 });
      s.click(button("Feedback"))
        .click(button("Sprachnachricht aufnehmen"))
        .resolve(StartRecording, FeedbackButtonMessage.SucceededStartRecording());
      s.subscription("clock", FeedbackButtonMessage.Ticked({ seconds: 310 }))
        .expectExact(StopRecording)
        .resolve(StopRecording, FeedbackButtonMessage.SucceededStopRecording({ recording }));
      assert.notInclude(s.subscriptions, "clock");
    }),
  );

  it.effect("stops the microphone when the dialog closes, and keeps the sound and the words", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(FeedbackButtonNoDeps, { school: 1 });
      s.click(button("Feedback"))
        .type(words, "Und:")
        .click(button("Sprachnachricht aufnehmen"))
        .resolve(StartRecording, FeedbackButtonMessage.SucceededStartRecording())
        .childEmit(Dialog, "feedback", DialogEvents.RequestedClose({ reason: "escape-key" }))
        .resolve(StopRecording, FeedbackButtonMessage.SucceededStopRecording({ recording }))
        .click(button("Feedback"))
        .expect(words)
        .toHaveValue("Und:")
        .expect(button("Aufnahme löschen"))
        .toExist();
    }),
  );

  it.effect("stops a microphone that opens after the dialog has closed", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(FeedbackButtonNoDeps, { school: 1 });
      s.click(button("Feedback"))
        .click(button("Sprachnachricht aufnehmen"))
        .keepPending(StartRecording)
        .childEmit(Dialog, "feedback", DialogEvents.RequestedClose({ reason: "escape-key" }))
        .resolve(StartRecording, FeedbackButtonMessage.SucceededStartRecording())
        .resolve(StopRecording, FeedbackButtonMessage.SucceededStopRecording({ recording }))
        .click(button("Feedback"))
        .expect(button("Aufnahme löschen"))
        .toBeAbsent();
    }),
  );

  it.effect("says so when the browser does not give the microphone", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(FeedbackButtonNoDeps, { school: 1 });
      s.click(button("Feedback"))
        .click(button("Sprachnachricht aufnehmen"))
        .resolve(StartRecording, FeedbackButtonMessage.FailedStartRecording({ reason: "Blocked." }))
        .expect(alert)
        .toHaveText("Blocked.")
        .expect(button("Sprachnachricht aufnehmen"))
        .toExist();
    }),
  );
});
