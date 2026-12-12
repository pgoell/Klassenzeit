import { Component, Head } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { AppRoute } from "../routes.ts";
import { FeedbackButton } from "./feedback/FeedbackButton.ts";
import { GetSchools, Schools } from "./Schools.ts";
import { SubjectList } from "./subjects/SubjectList.ts";

/** One school, for the people who plan for it and the admin. */
export const SchoolPageNoDeps = Html.component({
  name: "SchoolPage",
  props: Schema.Struct({ email: Schema.String, id: Schema.Number }),
  model: Schema.Struct({}),
  message: Schema.Never,
  queries: {
    schools: { query: GetSchools, args: ({ props }) => ({ email: props.email }) },
  },
}).make({
  init: () => ({}),
  update: {},
  head: ({ props, queries }) => {
    const school = AsyncResult.isSuccess(queries.schools)
      ? queries.schools.value.schools.find(({ id }) => id === props.id)
      : undefined;
    return school === undefined ? [] : [Head.title(`${school.name} · Klassenzeit`)];
  },
  view: (h) => {
    const { id } = h.props;
    const result = h.queries.schools;
    if (AsyncResult.isFailure(result)) {
      return h.p.attr("role", "alert").children("Die Schule lässt sich gerade nicht laden.");
    }
    if (!AsyncResult.isSuccess(result)) return h.div();
    const school = result.value.schools.find((one) => one.id === id);
    if (school === undefined) {
      return h.p("Diese Schule gibt es nicht, oder Ihr Konto gehört nicht zu ihr.");
    }
    return SubjectList(h, { props: { school: id } });
  },
});

export const SchoolPage = SchoolPageNoDeps.pipe(
  Component.provide(GetSchools.layer.pipe(Layer.provide(Schools.layerHttp))),
);

/** What the bar at the top holds for a school: the way to its lists, its name and feedback. */
export const SchoolBarNoDeps = Html.component({
  name: "SchoolBar",
  props: Schema.Struct({ email: Schema.String, id: Schema.Number }),
  model: Schema.Struct({}),
  message: Schema.Never,
  queries: {
    schools: { query: GetSchools, args: ({ props }) => ({ email: props.email }) },
  },
}).make({
  init: () => ({}),
  update: {},
  view: (h) => {
    const { id } = h.props;
    const result = h.queries.schools;
    const school = AsyncResult.isSuccess(result)
      ? result.value.schools.find((one) => one.id === id)
      : undefined;
    if (school === undefined) return h.div.class("where");
    return h.div.class("where").children(
      h.nav.attr("aria-label", "Schule").children(
        h.a
          .class("tab")
          .attrs({
            href: AppRoute.print(AppRoute.School({ params: { id } })),
            "aria-current": "page",
          })
          .children("Fächer"),
      ),
      h.span.class("place").children(school.name),
      FeedbackButton(h, { props: { school: id } }),
    );
  },
});

export const SchoolBar = SchoolBarNoDeps.pipe(
  Component.provide(GetSchools.layer.pipe(Layer.provide(Schools.layerHttp))),
);
