import { Effect, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

/** Why the server refused, in words for the user. */
export class Refused extends Schema.TaggedError<Refused>()("Refused", {
  reason: Schema.String,
}) {}

const unexpected = () =>
  new Refused({ reason: "Das hat nicht geklappt. Bitte versuchen Sie es gleich noch einmal." });

/** The server's `/api`. `refusals` says what a status means to the user. */
export const Api = Effect.gen(function* () {
  const client = (yield* HttpClient.HttpClient).pipe(
    HttpClient.mapRequestInput(HttpClientRequest.prependUrl("/api")),
  );
  return {
    read: <A, I>(path: string, schema: Schema.Codec<A, I>) =>
      client
        .get(path)
        .pipe(
          Effect.flatMap(HttpClientResponse.filterStatusOk),
          Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
          Effect.mapError(unexpected),
        ),
    /** Nothing when nobody is logged in. */
    readIfLoggedIn: <A, I>(path: string, schema: Schema.Codec<A, I>) =>
      client.get(path).pipe(
        Effect.flatMap((response) =>
          response.status === 401
            ? Effect.succeedNone
            : HttpClientResponse.filterStatusOk(response).pipe(
                Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
                Effect.asSome,
              ),
        ),
        Effect.mapError(unexpected),
      ),
    send: (
      request: HttpClientRequest.HttpClientRequest,
      refusals: Readonly<Record<number, string>>,
    ) =>
      client.execute(request).pipe(
        Effect.mapError(unexpected),
        Effect.flatMap(({ status }) => {
          const reason = refusals[status];
          return status < 300
            ? Effect.void
            : Effect.fail(reason === undefined ? unexpected() : new Refused({ reason }));
        }),
      ),
  };
});
