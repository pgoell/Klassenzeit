import { Query } from "@effect/ui";
import { Context, Effect, Layer, type Option, Redacted, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

/** Why the server refused, in words for the user. */
export class Refused extends Schema.TaggedError<Refused>()("Refused", {
  reason: Schema.String,
}) {}

export const Purpose = Schema.Literals(["register", "reset"]);

const Session = Schema.Struct({ email: Schema.String });

const unexpected = "Something went wrong. Please try again in a moment.";

/** Accounts and the session, as the server's `/api` offers them. The session is a cookie. */
export class Accounts extends Context.Service<
  Accounts,
  {
    readonly session: Effect.Effect<Option.Option<typeof Session.Type>>;
    sendLink(purpose: typeof Purpose.Type, email: string): Effect.Effect<void, Refused>;
    /** Takes the token from the address of the page, where the mailed link put it. */
    setPassword(password: Redacted.Redacted<string>): Effect.Effect<void, Refused>;
    logIn(email: string, password: Redacted.Redacted<string>): Effect.Effect<void, Refused>;
    readonly logOut: Effect.Effect<void, Refused>;
  }
>()("klassenzeit/Accounts") {
  static readonly layerHttp = Layer.effect(
    Accounts,
    Effect.gen(function* () {
      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.mapRequestInput(HttpClientRequest.prependUrl("/api")),
      );

      const send = (
        request: HttpClientRequest.HttpClientRequest,
        refusals: Readonly<Record<number, string>>,
      ) =>
        client.execute(request).pipe(
          Effect.mapError(() => new Refused({ reason: unexpected })),
          Effect.flatMap(({ status }) =>
            status < 300
              ? Effect.void
              : Effect.fail(new Refused({ reason: refusals[status] ?? unexpected })),
          ),
        );

      return Accounts.of({
        session: client.get("/session").pipe(
          Effect.flatMap((response) =>
            response.status === 401
              ? Effect.succeedNone
              : HttpClientResponse.filterStatusOk(response).pipe(
                  Effect.flatMap(HttpClientResponse.schemaBodyJson(Session)),
                  Effect.asSome,
                ),
          ),
          Effect.orDie,
        ),
        sendLink: (purpose, email) =>
          send(
            HttpClientRequest.post("/links").pipe(
              HttpClientRequest.bodyJsonUnsafe({ purpose, email }),
            ),
            {
              422: "This is not a valid email address.",
              429: "Too many mails were asked for. Please try again in an hour.",
              503: "We cannot send more mails today. Please try again tomorrow.",
            },
          ),
        setPassword: (password) =>
          Effect.suspend(() =>
            send(
              HttpClientRequest.post("/password").pipe(
                HttpClientRequest.bodyJsonUnsafe({
                  token: globalThis.location.hash.slice(1),
                  password: Redacted.value(password),
                }),
              ),
              {
                410: "This link was used already or is older than an hour. Please ask for a new one.",
                422: "Please choose a password with at least 12 characters.",
              },
            ),
          ),
        logIn: (email, password) =>
          send(
            HttpClientRequest.post("/session").pipe(
              HttpClientRequest.bodyJsonUnsafe({ email, password: Redacted.value(password) }),
            ),
            {
              401: "The email address or the password is wrong.",
              429: "Too many attempts. Please wait 15 minutes, or choose a new password.",
            },
          ),
        logOut: send(HttpClientRequest.delete("/session"), {}),
      });
    }),
  );
}

export const SessionTag = Query.Tag("session");

export class GetSession extends Query.Service<GetSession>()("accounts/GetSession", {
  success: Schema.Option(Session),
  staleTime: "30 seconds",
  tags: [SessionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const accounts = yield* Accounts;
      return () => accounts.session;
    }),
  );
}
