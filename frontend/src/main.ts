import { Router } from "@effect/ui";
import { BrowserHost, BrowserRouter } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { App } from "./App.ts";
import { AppRoute } from "./routes.ts";

const root = document.getElementById("app");
if (root === null) throw new Error("index.html has no #app element");

Layer.launch(
  BrowserHost.mount(App, Router.props(AppRoute), root).pipe(
    Layer.provide([BrowserRouter.layer({ routes: AppRoute }), FetchHttpClient.layer]),
  ),
).pipe(Effect.runFork);
