import { Query } from "@effect/ui";
import { Context, Effect, Layer, type Option, Redacted, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

/** Why the server refused, in words for the user. */
export class Refused extends Schema.TaggedError<Refused>()("Refused", {
  reason: Schema.String,
}) {}

export const Purpose = Schema.Literals(["register", "reset"]);

const Session = Schema.Struct({ email: Schema.String });

const unexpected = "Das hat nicht geklappt. Bitte versuchen Sie es gleich noch einmal.";

/** Accounts and the session, as the server's `/api` offers them. The session is a cookie. */
export class Accounts extends Context.Service<
  Accounts,
  {
    readonly session: Effect.Effect<Option.Option<typeof Session.Type>, Refused>;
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
          Effect.mapError(() => new Refused({ reason: unexpected })),
        ),
        sendLink: (purpose, email) =>
          send(
            HttpClientRequest.post("/links").pipe(
              HttpClientRequest.bodyJsonUnsafe({ purpose, email }),
            ),
            {
              422: "Das ist keine gültige E-Mail-Adresse.",
              429: "Es wurden zu viele Mails angefordert. Bitte versuchen Sie es in einer Stunde noch einmal.",
              503: "Heute können wir keine Mails mehr verschicken. Bitte versuchen Sie es morgen noch einmal.",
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
                410: "Dieser Link wurde schon benutzt oder ist älter als eine Stunde. Bitte fordern Sie einen neuen an.",
                422: "Bitte wählen Sie ein Passwort mit mindestens 12 Zeichen.",
              },
            ),
          ),
        logIn: (email, password) =>
          send(
            HttpClientRequest.post("/session").pipe(
              HttpClientRequest.bodyJsonUnsafe({ email, password: Redacted.value(password) }),
            ),
            {
              401: "Die E-Mail-Adresse oder das Passwort ist falsch.",
              429: "Zu viele Versuche. Bitte warten Sie 15 Minuten oder legen Sie ein neues Passwort fest.",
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
  error: Refused,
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
