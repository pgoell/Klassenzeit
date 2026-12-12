import { Query } from "@effect/ui";
import { Context, Effect, Layer, type Option, Redacted, Schema } from "effect";
import { HttpClientRequest } from "effect/http";
import { Api, Refused } from "./Api.ts";

export const Purpose = Schema.Literals(["register", "reset"]);

export const Session = Schema.Struct({ email: Schema.String });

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
      const { readIfLoggedIn, send } = yield* Api;

      return Accounts.of({
        session: readIfLoggedIn("/session", Session),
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
