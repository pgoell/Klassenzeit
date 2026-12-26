import { Command, Component, Head, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Feedbacks, FeedbackTag, GetFeedback } from "./Feedbacks.ts";

export const FeedbackPageMessage = UiSchema.TaggedEnum({
  ClickedListen: { feedback: Schema.Number },
  ClickedDelete: { feedback: Schema.Number },
  SucceededLoadRecording: { feedback: Schema.Number, recording: Schema.String },
  SucceededRemoveFeedback: {},
  FailedCommand: { reason: Schema.String },
});

export class LoadRecording extends Command.Service<LoadRecording>()("feedback/LoadRecording", {
  args: { feedback: Schema.Number },
  success: FeedbackPageMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const feedbacks = yield* Feedbacks;
      return ({ feedback }) =>
        feedbacks.recording(feedback).pipe(
          Effect.match({
            onSuccess: (recording) =>
              FeedbackPageMessage.SucceededLoadRecording({ feedback, recording }),
            onFailure: ({ reason }) => FeedbackPageMessage.FailedCommand({ reason }),
          }),
        );
    }),
  );
}

export class RemoveFeedback extends Command.Service<RemoveFeedback>()("feedback/RemoveFeedback", {
  args: { feedback: Schema.Number },
  success: FeedbackPageMessage,
  invalidates: () => [FeedbackTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const feedbacks = yield* Feedbacks;
      return ({ feedback }) =>
        feedbacks.remove(feedback).pipe(
          Effect.match({
            onSuccess: () => FeedbackPageMessage.SucceededRemoveFeedback(),
            onFailure: ({ reason }) => FeedbackPageMessage.FailedCommand({ reason }),
          }),
        );
    }),
  );
}

const when = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" });

/** Everything that planners said does not fit, the latest first. Only the admin gets it. */
export const FeedbackPageNoDeps = Html.component({
  name: "FeedbackPage",
  props: Schema.Struct({ email: Schema.String }),
  model: Schema.Struct({
    playing: Schema.NullOr(Schema.Struct({ feedback: Schema.Number, recording: Schema.String })),
    error: Schema.String,
  }),
  message: FeedbackPageMessage,
  queries: { feedback: { query: GetFeedback, args: ({ props }) => ({ email: props.email }) } },
  restore: false,
}).make({
  init: () => ({ playing: null, error: "" }),
  update: {
    ClickedListen: ($, { feedback }) =>
      $.evolve({ error: "" }).run(LoadRecording.make({ feedback })),
    ClickedDelete: ($, { feedback }) =>
      $.evolve({ error: "" }).run(RemoveFeedback.make({ feedback })),
    SucceededLoadRecording: (_, playing) => ({
      playing: { feedback: playing.feedback, recording: playing.recording },
      error: "",
    }),
    SucceededRemoveFeedback: ($) => $.model,
    FailedCommand: ($, { reason }) => $.evolve({ error: reason }),
  },
  head: () => [Head.title("Feedback · Klassenzeit")],
  view: (h, { playing, error }) => {
    const result = h.queries.feedback;
    const all = Option.getOrNull(AsyncResult.value(result));
    return h.div(
      h.div
        .class("head")
        .children(
          h.div
            .class("head-title")
            .children(
              h.div
                .class("head-row")
                .children(
                  h.h1("Feedback"),
                  all !== null && h.span.class("count").children(`${all.length}`),
                ),
            ),
        ),
      AsyncResult.isFailure(result) &&
        h.p.attr("role", "alert").children("Das Feedback lässt sich gerade nicht laden."),
      error !== "" && h.p.attr("role", "alert").children(error),
      all?.length === 0 &&
        h.div
          .class("empty-card")
          .children(h.p.class("state").children("Noch hat niemand etwas geschrieben.")),
      h.ul.class("feedback").children(
        all?.map(({ id, school, email, page, words, recorded, sent }) =>
          h.li.key(`${id}`).children(
            words !== "" && h.p.class("words").children(words),
            recorded &&
              (playing?.feedback === id
                ? h.audio.attrs({
                    controls: "",
                    autoplay: "",
                    src: playing.recording,
                    "aria-label": `Aufnahme von ${email}`,
                  })
                : h.button
                    .class("button quiet")
                    .on("click", FeedbackPageMessage.ClickedListen({ feedback: id }))
                    .children("Anhören")),
            h.div.class("feedback-meta").children(
              h.p
                .class("state")
                .children(
                  `${when.format(sent * 1000)} · ${email} · ${school} · `,
                  h.a.attr("href", page).children(page),
                ),
              h.button
                .class("plain danger-link")
                .on("click", FeedbackPageMessage.ClickedDelete({ feedback: id }))
                .children("Löschen"),
            ),
          ),
        ),
      ),
    );
  },
});

export const FeedbackPage = FeedbackPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(GetFeedback.layer, LoadRecording.layer, RemoveFeedback.layer).pipe(
      Layer.provide(Feedbacks.layerHttp),
    ),
  ),
);
