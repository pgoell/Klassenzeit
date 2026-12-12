import { Query } from "@effect/ui";
import { Context, Effect, Layer, Schema } from "effect";
import { HttpClientRequest } from "effect/http";
import { Api, Refused } from "../../accounts/Api.ts";

const Feedback = Schema.Struct({
  id: Schema.Number,
  school: Schema.String,
  email: Schema.String,
  /** The path of the page that was open. */
  page: Schema.String,
  words: Schema.String,
  recorded: Schema.Boolean,
  /** In seconds since 1970. */
  sent: Schema.Number,
});

/** What planners say does not fit, as the server's `/api` takes it and gives it to the admin. */
export class Feedbacks extends Context.Service<
  Feedbacks,
  {
    /** `recording` is a `data:` URL with sound. */
    give(
      school: number,
      page: string,
      words: string,
      recording: string | null,
    ): Effect.Effect<void, Refused>;
    readonly all: Effect.Effect<ReadonlyArray<typeof Feedback.Type>, Refused>;
    recording(feedback: number): Effect.Effect<string, Refused>;
    remove(feedback: number): Effect.Effect<void, Refused>;
  }
>()("klassenzeit/Feedbacks") {
  static readonly layerHttp = Layer.effect(
    Feedbacks,
    Effect.gen(function* () {
      const { read, send } = yield* Api;
      return Feedbacks.of({
        give: (school, page, words, recording) =>
          send(
            HttpClientRequest.post(`/schools/${school}/feedback`).pipe(
              HttpClientRequest.bodyJsonUnsafe({ page, words, recording }),
            ),
            {
              401: "Sie sind nicht mehr angemeldet. Kopieren Sie Ihren Text, und melden Sie sich neu an.",
              404: "Diese Schule gibt es nicht mehr.",
              413: "Die Aufnahme ist zu lang.",
              422: "Der Text darf höchstens 5000 Zeichen haben.",
              429: "Für heute ist das genug Feedback. Morgen geht es weiter.",
            },
          ),
        all: read("/feedback", Schema.Array(Feedback)),
        recording: (feedback) => read(`/feedback/${feedback}/recording`, Schema.String),
        remove: (feedback) => send(HttpClientRequest.delete(`/feedback/${feedback}`), {}),
      });
    }),
  );
}

export const FeedbackTag = Query.Tag("feedback");

/** Kept by address, so that whoever logs in next on this page never sees these. */
export class GetFeedback extends Query.Service<GetFeedback>()("feedback/GetFeedback", {
  args: { email: Schema.String },
  success: Schema.Array(Feedback),
  error: Refused,
  staleTime: "30 seconds",
  tags: [FeedbackTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const feedbacks = yield* Feedbacks;
      return () => feedbacks.all;
    }),
  );
}
