import { Component } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { AppRoute } from "../routes.ts";
import { Planners } from "./admin/Planners.ts";
import { SchoolForm } from "./admin/SchoolForm.ts";
import { GetSchools, Schools, states } from "./Schools.ts";

/** The start page's schools: the own ones, or all of them with their planners for the admin. */
export const OverviewNoDeps = Html.component({
  name: "Overview",
  props: Schema.Struct({ email: Schema.String }),
  model: Schema.Struct({}),
  message: Schema.Never,
  queries: {
    schools: { query: GetSchools, args: ({ props }) => ({ email: props.email }) },
  },
}).make({
  init: () => ({}),
  update: {},
  view: (h) => {
    const result = h.queries.schools;
    if (AsyncResult.isFailure(result)) {
      return h.p.attr("role", "alert").children("Die Schulen lassen sich gerade nicht laden.");
    }
    if (!AsyncResult.isSuccess(result)) return h.div();
    const { admin, schools } = result.value;
    if (!admin && schools.length === 0) {
      return h.p("Ihr Konto gehört noch zu keiner Schule.");
    }
    return h.div.class("schools").children(
      schools.map((school) =>
        h.section
          .key(`${school.id}`)
          .children(
            h.h2(
              h.a
                .attr("href", AppRoute.print(AppRoute.School({ params: { id: school.id } })))
                .children(school.name),
            ),
            h.p.class("state").children(states[school.state]),
            admin && Planners(h, { key: `${school.id}`, props: { school } }),
          ),
      ),
      admin &&
        h.section.key("new").children(
          SchoolForm(h, {
            props: { school: null },
            onEmit: { Saved: () => undefined, Cancelled: () => undefined },
          }),
        ),
    );
  },
});

export const Overview = OverviewNoDeps.pipe(
  Component.provide(GetSchools.layer.pipe(Layer.provide(Schools.layerHttp))),
);
