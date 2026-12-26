import { Component, Head } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Icon, type IconName } from "../pages/frame/Icons.ts";
import { AppRoute, Part, parts } from "../routes.ts";
import { ClassesPage } from "./entry/classes/ClassesPage.ts";
import { CurriculaPage } from "./entry/classes/CurriculaPage.ts";
import { RoomsPage } from "./entry/rooms/RoomsPage.ts";
import { SubjectList } from "./entry/subjects/SubjectList.ts";
import { TeachersPage } from "./entry/teachers/TeachersPage.ts";
import { TimesPage } from "./entry/times/TimesPage.ts";
import { FeedbackButton } from "./feedback/FeedbackButton.ts";
import { GetSchools, Schools } from "./Schools.ts";

/** A school and one of its pages. Without a part it is the page of the subjects. */
export const Place = Schema.Struct({ id: Schema.Number, part: Schema.optionalKey(Part) });

const navOrder: ReadonlyArray<{
  readonly key: typeof Part.Type | "subjects";
  readonly icon: IconName;
}> = [
  { key: "times", icon: "clock" },
  { key: "subjects", icon: "book" },
  { key: "curricula", icon: "grid" },
  { key: "classes", icon: "users" },
  { key: "teachers", icon: "teacher" },
  { key: "rooms", icon: "door" },
];

/** One school, for the people who plan for it and the admin. */
export const SchoolPageNoDeps = Html.component({
  name: "SchoolPage",
  props: Schema.Struct({ email: Schema.String, ...Place.fields }),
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
    const { id, part } = h.props;
    const result = h.queries.schools;
    if (AsyncResult.isFailure(result)) {
      return h.p.attr("role", "alert").children("Die Schule lässt sich gerade nicht laden.");
    }
    if (!AsyncResult.isSuccess(result)) return h.div();
    const school = result.value.schools.find((one) => one.id === id);
    if (school === undefined) {
      return h.div
        .class("empty-card")
        .children(h.p("Diese Schule gibt es nicht, oder Ihr Konto gehört nicht zu ihr."));
    }
    switch (part) {
      case "classes":
        return ClassesPage(h, { props: { school: id } });
      case "curricula":
        return CurriculaPage(h, { props: { school: id } });
      case "rooms":
        return RoomsPage(h, { props: { school: id } });
      case "teachers":
        return TeachersPage(h, { props: { school: id } });
      case "times":
        return TimesPage(h, { props: { school: id } });
      default:
        return SubjectList(h, { props: { school: id } });
    }
  },
});

export const SchoolPage = SchoolPageNoDeps.pipe(
  Component.provide(GetSchools.layer.pipe(Layer.provide(Schools.layerHttp))),
);

/** What the bar at the top holds for a school: the way to its lists, its name and feedback. */
export const SchoolBarNoDeps = Html.component({
  name: "SchoolBar",
  props: Schema.Struct({ email: Schema.String, ...Place.fields }),
  model: Schema.Struct({}),
  message: Schema.Never,
  queries: {
    schools: { query: GetSchools, args: ({ props }) => ({ email: props.email }) },
  },
}).make({
  init: () => ({}),
  update: {},
  view: (h) => {
    const { id, part } = h.props;
    const result = h.queries.schools;
    const school = AsyncResult.isSuccess(result)
      ? result.value.schools.find((one) => one.id === id)
      : undefined;
    if (school === undefined) return h.div.class("where");
    const tab = (name: string, icon: IconName, route: typeof AppRoute.Type, open: boolean) =>
      h.a
        .key(name)
        .class("tab")
        .attrs({ href: AppRoute.print(route), "aria-current": open ? "page" : undefined })
        .children(Icon(h, icon, 15), name);
    return h.div.class("where").children(
      h.span.class("school-pill").children(Icon(h, "school", 15), school.name),
      FeedbackButton(h, { props: { school: id } }),
      h.nav
        .class("school-nav")
        .attr("aria-label", "Schule")
        .children(
          navOrder.map(({ key, icon }) =>
            key === "subjects"
              ? tab("Fächer", icon, AppRoute.School({ params: { id } }), part === undefined)
              : tab(
                  parts[key],
                  icon,
                  AppRoute.SchoolPart({ params: { id, part: key } }),
                  part === key,
                ),
          ),
        ),
    );
  },
});

export const SchoolBar = SchoolBarNoDeps.pipe(
  Component.provide(GetSchools.layer.pipe(Layer.provide(Schools.layerHttp))),
);
