import { Command, Component, Subscription, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Clock, Effect, Layer, Schema, Stream } from "effect";
import { Icon } from "../../pages/frame/Icons.ts";
import { Popup } from "../../pages/frame/Popup.ts";
import { Feedbacks, FeedbackTag } from "./Feedbacks.ts";
import { Recorder } from "./Recorder.ts";

const LONGEST = 5 * 60;

export const FeedbackButtonMessage = UiSchema.TaggedEnum({
  ClickedOpen: {},
  RequestedClose: {},
  UpdatedWords: { value: Schema.String },
  ClickedRecord: {},
  ClickedStop: {},
  ClickedDiscard: {},
  Ticked: { seconds: Schema.Number },
  SucceededStartRecording: {},
  FailedStartRecording: { reason: Schema.String },
  SucceededStopRecording: { recording: Schema.String },
  FailedStopRecording: { reason: Schema.String },
  SubmittedForm: {},
  SucceededSendFeedback: {},
  FailedSendFeedback: { reason: Schema.String },
});

export class StartRecording extends Command.Service<StartRecording>()("feedback/StartRecording", {
  success: FeedbackButtonMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const recorder = yield* Recorder;
      return () =>
        recorder.start.pipe(
          Effect.match({
            onSuccess: () => FeedbackButtonMessage.SucceededStartRecording(),
            onFailure: ({ reason }) => FeedbackButtonMessage.FailedStartRecording({ reason }),
          }),
        );
    }),
  );
}

export class StopRecording extends Command.Service<StopRecording>()("feedback/StopRecording", {
  success: FeedbackButtonMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const recorder = yield* Recorder;
      return () =>
        recorder.stop.pipe(
          Effect.match({
            onSuccess: (recording) => FeedbackButtonMessage.SucceededStopRecording({ recording }),
            onFailure: ({ reason }) => FeedbackButtonMessage.FailedStopRecording({ reason }),
          }),
        );
    }),
  );
}

export class SendFeedback extends Command.Service<SendFeedback>()("feedback/SendFeedback", {
  args: {
    school: Schema.Number,
    words: Schema.String,
    recording: Schema.NullOr(Schema.String),
  },
  success: FeedbackButtonMessage,
  invalidates: () => [FeedbackTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const feedbacks = yield* Feedbacks;
      return ({ school, words, recording }) =>
        Effect.suspend(() =>
          feedbacks.give(school, window.location.pathname, words, recording),
        ).pipe(
          Effect.match({
            onSuccess: () => FeedbackButtonMessage.SucceededSendFeedback(),
            onFailure: ({ reason }) => FeedbackButtonMessage.FailedSendFeedback({ reason }),
          }),
        );
    }),
  );
}

const Doing = Schema.Literals([
  "editing",
  "starting",
  "recording",
  "stopping",
  /** Stopping a recording that began after the dialog was closed, so nobody spoke. */
  "dropping",
  "sending",
  "sent",
]);

const empty = {
  words: "",
  recording: null,
  seconds: 0,
  error: "",
};

/** Reads the clock each time, because a tab in the background gets fewer ticks. */
const clockTicks = Stream.unwrap(
  Effect.map(Clock.currentTimeMillis, (start) =>
    Stream.tick("1 second").pipe(
      Stream.mapEffect(() => Clock.currentTimeMillis),
      Stream.map((now) =>
        FeedbackButtonMessage.Ticked({ seconds: Math.round((now - start) / 1000) }),
      ),
    ),
  ),
);

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${`${seconds % 60}`.padStart(2, "0")}`;

/**
 * A button that opens a dialog, where planners write or say what does not fit. What they
 * have not sent yet is there again when they open it the next time. After they left the page
 * and came back, only the words are.
 */
export const FeedbackButtonNoDeps = Html.component({
  name: "FeedbackButton",
  props: Schema.Struct({ school: Schema.Number }),
  model: Schema.Struct({
    open: Schema.Boolean,
    doing: Doing,
    words: Schema.String,
    recording: Schema.NullOr(Schema.String),
    seconds: Schema.Number,
    error: Schema.String,
  }),
  message: FeedbackButtonMessage,
  restore: ({ words }) => ({ open: false, doing: "editing" as const, ...empty, words }),
}).make({
  init: () => ({ open: false, doing: "editing", ...empty }),
  update: {
    ClickedOpen: ($) =>
      $.model.doing === "sent"
        ? { open: true, doing: "editing", ...empty }
        : $.evolve({ open: true }),
    RequestedClose: ($) =>
      $.model.doing === "recording"
        ? $.evolve({ open: false, doing: "stopping" }).run(StopRecording.make({}))
        : $.evolve({ open: false }),
    UpdatedWords: ($, { value }) => $.evolve({ words: value, error: "" }),
    ClickedRecord: ($) =>
      $.model.doing === "editing"
        ? $.evolve({ doing: "starting", error: "" }).run(StartRecording.make({}))
        : $.model,
    SucceededStartRecording: ($) =>
      $.model.open
        ? $.evolve({ doing: "recording", seconds: 0 })
        : $.evolve({ doing: "dropping" }).run(StopRecording.make({})),
    FailedStartRecording: ($, { reason }) => $.evolve({ doing: "editing", error: reason }),
    Ticked: ($, { seconds }) =>
      seconds < LONGEST
        ? $.evolve({ seconds })
        : $.evolve({ seconds: LONGEST, doing: "stopping" }).run(StopRecording.make({})),
    ClickedStop: ($) =>
      $.model.doing === "recording"
        ? $.evolve({ doing: "stopping" }).run(StopRecording.make({}))
        : $.model,
    SucceededStopRecording: ($, { recording }) =>
      $.evolve({
        doing: "editing",
        recording: $.model.doing === "dropping" ? null : recording,
      }),
    FailedStopRecording: ($, { reason }) => $.evolve({ doing: "editing", error: reason }),
    ClickedDiscard: ($) => $.evolve({ recording: null, seconds: 0 }),
    SubmittedForm: ($) => {
      const { doing, words, recording } = $.model;
      if (doing !== "editing") return $.model;
      if (words.trim() === "" && recording === null) {
        return $.evolve({ error: "Bitte schreiben Sie etwas, oder nehmen Sie etwas auf." });
      }
      return $.evolve({ doing: "sending", error: "" }).run(
        SendFeedback.make({ school: $.props.school, words, recording }),
      );
    },
    SucceededSendFeedback: ($) => $.evolve({ doing: "sent", ...empty }),
    FailedSendFeedback: ($, { reason }) => $.evolve({ doing: "editing", error: reason }),
  },
  subscriptions: ({ model }) => [
    model.doing === "recording" && Subscription.make("clock", clockTicks),
  ],
  view: (h, { open, doing, words, recording, seconds, error }) =>
    h.div.class("voice").children(
      h.button
        .class("button quiet")
        .on("click", FeedbackButtonMessage.ClickedOpen())
        .children(Icon(h, "chat", 15), "Feedback"),
      open &&
        Popup(h, {
          key: "feedback",
          title: "Was passt nicht?",
          onClose: () => FeedbackButtonMessage.RequestedClose(),
          children: [
            doing === "sent"
              ? h.p
                  .class("status-banner")
                  .attr("role", "status")
                  .children(
                    "Danke! Ihr Feedback ist angekommen. Sie können jederzeit mehr schicken.",
                  )
              : h.form
                  .attr("novalidate", "")
                  .on("submit", FeedbackButtonMessage.SubmittedForm())
                  .children(
                    h.p
                      .class("state")
                      .children(
                        "Was fehlt hier, oder was ist an Ihrer Schule anders? Schreiben Sie es auf oder sprechen Sie es ein. Wir sehen auch, welche Seite gerade offen ist.",
                      ),
                    h.label.children(
                      "Ihr Feedback",
                      h.textarea
                        .attr("rows", "5")
                        .value(words)
                        .disabled(doing === "sending")
                        .on("input", ({ value }) => FeedbackButtonMessage.UpdatedWords({ value })),
                    ),
                    recording !== null
                      ? h.div.class("sound").children(
                          h.audio.attrs({
                            controls: "",
                            src: recording,
                            "aria-label": "Ihre Aufnahme",
                          }),
                          h.button
                            .class("plain danger-link")
                            .attr("type", "button")
                            .disabled(doing === "sending")
                            .on("click", FeedbackButtonMessage.ClickedDiscard())
                            .children("Aufnahme löschen"),
                        )
                      : doing === "recording" || doing === "stopping"
                        ? h.button
                            .class("button quiet recording")
                            .attr("type", "button")
                            .disabled(doing === "stopping")
                            .on("click", FeedbackButtonMessage.ClickedStop())
                            .children(`Aufnahme beenden (${clock(seconds)})`)
                        : h.button
                            .class("button quiet")
                            .attr("type", "button")
                            .disabled(doing !== "editing")
                            .on("click", FeedbackButtonMessage.ClickedRecord())
                            .children(Icon(h, "mic", 15), "Sprachnachricht aufnehmen"),
                    error !== "" && h.p.attr("role", "alert").children(error),
                    h.button
                      .class("button")
                      .attr("type", "submit")
                      .disabled(doing !== "editing")
                      .children("Abschicken"),
                  ),
          ],
        }),
    ),
});

export const FeedbackButton = FeedbackButtonNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(StartRecording.layer, StopRecording.layer, SendFeedback.layer).pipe(
      Layer.provide([Feedbacks.layerHttp, Recorder.layerBrowser]),
    ),
  ),
);
