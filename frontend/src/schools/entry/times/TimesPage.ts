import { Component } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Layer, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { GetData, SchoolData } from "../SchoolData.ts";
import { TimesForm } from "./TimesForm.ts";

/** When the half-year runs and when its lessons begin and end. */
export const TimesPageNoDeps = Html.component({
  name: "TimesPage",
  props: Schema.Struct({ school: Schema.Number }),
  model: Schema.Struct({}),
  message: Schema.Never,
  queries: { data: { query: GetData, args: ({ props }) => ({ school: props.school }) } },
}).make({
  init: () => ({}),
  update: {},
  view: (h) => {
    const { school } = h.props;
    const data = Option.getOrNull(AsyncResult.value(h.queries.data));
    return h.div(
      h.div
        .class("head")
        .children(
          h.div
            .class("head-title")
            .children(
              h.h1("Zeiten"),
              h.p.class("state").children("Halbjahr und Unterrichtsstunden Ihrer Schule"),
            ),
        ),
      AsyncResult.isFailure(h.queries.data) &&
        h.p.attr("role", "alert").children("Die Zeiten lassen sich gerade nicht laden."),
      data !== null &&
        TimesForm(h, {
          props: {
            school,
            stored: data.term,
            entered: [
              ...data.teachers.flatMap(({ absences }) => absences),
              ...data.rooms.flatMap(({ lessons }) => lessons ?? []),
            ],
          },
        }),
    );
  },
});

export const TimesPage = TimesPageNoDeps.pipe(
  Component.provide(GetData.layer.pipe(Layer.provide(SchoolData.layerHttp))),
);
