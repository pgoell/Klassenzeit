import { Component, Head } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { SchoolSettings } from "./admin/SchoolSettings.ts";
import { GetSchools, Schools, states } from "./Schools.ts";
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
    return h.div
      .class("school")
      .children(
        h.h1(school.name),
        h.p.class("state").children(states[school.state]),
        result.value.admin && SchoolSettings(h, { props: { school } }),
        SubjectList(h, { props: { school: id } }),
      );
  },
});

export const SchoolPage = SchoolPageNoDeps.pipe(
  Component.provide(GetSchools.layer.pipe(Layer.provide(Schools.layerHttp))),
);
