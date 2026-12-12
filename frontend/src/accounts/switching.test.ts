import { Router } from "@effect/ui";
import { HtmlLocator, HtmlPlay } from "@effect/ui/html/testing";
import { Locator, TestHost } from "@effect/ui/testing";
import { assert, describe, it } from "@effect/vitest";
import { Deferred, Effect, Layer } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { TestClock } from "effect/testing";
import { App } from "../App.ts";
import { AppRoute } from "../routes.ts";
import { Schools } from "../schools/Schools.ts";

const admin = "admin@example.com";
const bob = "bob@example.com";
const lindenschule = {
  id: 1,
  name: "Lindenschule",
  state: "HE",
  planners: [{ id: 7, email: "ada@example.com" }],
};

/** A server whose session can change under the page, as another tab can do. */
const makeServer = () => {
  const server = {
    account: admin,
    /** Requests for this path wait for the gate, after the first few. */
    slow: "",
    quick: 0,
    gate: Deferred.makeUnsafe<void>(),
  };
  const answer = (path: string) => {
    if (path === "/api/session") return { email: server.account };
    const isAdmin = server.account === admin;
    return { email: server.account, admin: isAdmin, schools: isAdmin ? [lindenschule] : [] };
  };
  const http = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.gen(function* () {
        if (request.method === "POST") server.account = bob;
        else if (url.pathname === server.slow && server.quick-- <= 0)
          yield* Deferred.await(server.gate);
        return HttpClientResponse.fromWeb(request, Response.json(answer(url.pathname)));
      }),
    ).pipe(HttpClient.mapRequestInput(HttpClientRequest.prependUrl("http://localhost"))),
  );
  return { server, http };
};

const browser = (http: Layer.Layer<HttpClient.HttpClient>) =>
  Layer.mergeAll(
    Router.memory({ routes: AppRoute, history: Router.memoryHistory("/") }),
    http,
  ).pipe(Layer.provideMerge(TestHost.layer()));

/** The admin has seen the schools and went on to the page where a mailed link leads. */
const openAsAdmin = Effect.gen(function* () {
  const play = yield* HtmlPlay.make(App, Router.props(AppRoute));
  yield* play.expect(Locator.text("Lindenschule")).toExist();
  const router = yield* Router.Router;
  yield* router.push(AppRoute.Password());
  yield* play.expect(HtmlLocator.role("heading", { name: "Passwort festlegen" })).toExist();
  return { play, router };
});

describe("switching accounts on one page", () => {
  for (const [slow, quick] of [
    ["/api/session", 1],
    ["/api/schools", 0],
  ] as const) {
    it.effect(`a mailed link shows nothing of the account before, while ${slow} loads`, () =>
      Effect.suspend(() => {
        const { server, http } = makeServer();
        return Effect.gen(function* () {
          Object.assign(globalThis, { location: { hash: "#token" } });
          const { play } = yield* openAsAdmin;
          Object.assign(server, { slow, quick });
          yield* play.type(HtmlLocator.label("Passwort"), "correct horse battery");
          yield* play.click(HtmlLocator.role("button", { name: "Speichern und anmelden" }));
          yield* play.expect(Locator.text("Lindenschule")).toBeAbsent();
          yield* Deferred.succeed(server.gate, undefined);
          yield* play.expect(Locator.text("Ihr Konto gehört noch zu keiner Schule.")).toExist();
        }).pipe(Effect.provide(browser(http)));
      }),
    );
  }

  it.effect("going back shows nothing of the account before", () =>
    Effect.suspend(() => {
      const { server, http } = makeServer();
      return Effect.gen(function* () {
        const { play, router } = yield* openAsAdmin;
        yield* TestClock.adjust("31 seconds");
        server.account = bob;
        server.slow = "/api/schools";
        yield* router.back;
        yield* play.expect(HtmlLocator.role("img", { name: bob })).toExist();
        yield* play.expect(Locator.text("Lindenschule")).toBeAbsent();
        yield* Deferred.succeed(server.gate, undefined);
      }).pipe(Effect.provide(browser(http)));
    }),
  );

  it.effect("an answer for another account is not taken for this one", () =>
    Effect.gen(function* () {
      const schools = yield* Schools;
      assert.strictEqual((yield* schools.of(admin)).schools.length, 1);
      const { reason } = yield* Effect.flip(schools.of(bob));
      assert.strictEqual(reason, "Inzwischen ist ein anderes Konto angemeldet.");
    }).pipe(Effect.provide(Schools.layerHttp.pipe(Layer.provide(makeServer().http)))),
  );
});
