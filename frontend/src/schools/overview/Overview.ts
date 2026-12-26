import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Layer, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Icon } from "../../pages/frame/Icons.ts";
import { AppRoute } from "../../routes.ts";
import { GetSchools, Schools, states } from "../Schools.ts";
import { DeleteSchool } from "./admin/DeleteSchool.ts";
import { Planners } from "./admin/Planners.ts";
import { SchoolForm } from "./admin/SchoolForm.ts";

const AddButton = Html.ref("Overview.add", "button");
const EditButton = Html.ref("Overview.edit", "button");

const focus = (ref: typeof AddButton) => HtmlCommand.Focus.make({ ref }).pipe(Command.asNoop);

export const OverviewMessage = UiSchema.TaggedEnum({
  ClickedAdd: {},
  ClickedEdit: { school: Schema.Number },
  FinishedAdd: {},
  FinishedEdit: { school: Schema.Number },
  DeletedSchool: {},
  StartedSaving: {},
  RefusedSchool: {},
});

/**
 * The start page's schools: the own ones, or all of them for the admin, who changes them in a
 * panel beside the list.
 */
export const OverviewNoDeps = Html.component({
  name: "Overview",
  props: Schema.Struct({ email: Schema.String }),
  model: Schema.Struct({
    open: Schema.NullOr(Schema.Union([Schema.Literal("new"), Schema.Number])),
    /** The form still waits for an answer, so it must not give way to another one. */
    busy: Schema.Boolean,
  }),
  message: OverviewMessage,
  queries: {
    schools: { query: GetSchools, args: ({ props }) => ({ email: props.email }) },
  },
  restore: false,
}).make({
  init: () => ({ open: null, busy: false }),
  update: {
    ClickedAdd: () => ({ open: "new", busy: false }),
    ClickedEdit: (_, { school }) => ({ open: school, busy: false }),
    FinishedAdd: ($) => $.set({ open: null, busy: false }).run(focus(AddButton)),
    FinishedEdit: ($, { school }) =>
      $.set({ open: null, busy: false }).run(focus(EditButton.at(`${school}`))),
    StartedSaving: ($) => $.evolve({ busy: true }),
    RefusedSchool: ($) => $.evolve({ busy: false }),
    DeletedSchool: ($) => $.set({ open: null, busy: false }).run(focus(AddButton)),
  },
  view: (h, { open, ...model }) => {
    const result = h.queries.schools;
    const answer = Option.getOrNull(AsyncResult.value(result));
    const failed =
      AsyncResult.isFailure(result) &&
      h.p.attr("role", "alert").children("Die Schulen lassen sich gerade nicht laden.");
    if (answer === null) return h.div(failed);
    const { admin, schools } = answer;
    if (!admin && schools.length === 0) {
      return h.div
        .class("empty-card")
        .children(
          h.span.class("school-card-icon").children(Icon(h, "school", 20)),
          h.p("Ihr Konto gehört noch zu keiner Schule."),
        );
    }
    const school = schools.find(({ id }) => id === open);
    const busy = model.busy && (open === "new" || school !== undefined);
    return h.div(
      h.div.class("head").children(
        h.div
          .class("head-title")
          .children(
            h.div
              .class("head-row")
              .children(h.h1("Schulen"), h.span.class("count").children(`${schools.length}`)),
            !admin &&
              h.p
                .class("state")
                .children(
                  "Wählen Sie Ihre Schule, um Zeiten, Fächer, Klassen und Lehrkräfte zu bearbeiten.",
                ),
          ),
        admin &&
          h.div.class("head-actions").children(
            h.a
              .class("button quiet")
              .attr("href", AppRoute.print(AppRoute.Feedback()))
              .children(Icon(h, "chat", 15), "Feedback"),
            h.button
              .ref(AddButton)
              .class("button")
              .disabled(busy)
              .on("click", OverviewMessage.ClickedAdd())
              .children(Icon(h, "plus", 15), "Schule anlegen"),
          ),
      ),
      failed,
      !admin
        ? h.div.class("school-cards").children(
            schools.map(({ id, name, state }) =>
              h.article
                .key(`${id}`)
                .class("school-card")
                .children(
                  h.div
                    .class("school-card-top")
                    .children(
                      h.span.class("school-card-icon").children(Icon(h, "school", 20)),
                      h.span.class("school-state-badge").children(states[state]),
                    ),
                  h.a
                    .class("school")
                    .attr("href", AppRoute.print(AppRoute.School({ params: { id } })))
                    .children(name),
                  h.div
                    .class("school-card-foot")
                    .attr("aria-hidden", "true")
                    .children(h.span("Schule öffnen"), Icon(h, "arrowRight", 16)),
                ),
            ),
          )
        : h.div.class("work").children(
            schools.length === 0
              ? h.div
                  .class("empty-card")
                  .children(h.p.class("state").children("Noch gibt es keine Schulen."))
              : h.div.class("table-card").children(
                  h.table.class("list schools").children(
                    h.thead.children(
                      h.tr.children(
                        h.th.attr("scope", "col").children("Name"),
                        h.th.attr("scope", "col").children("Bundesland"),
                        h.th.attr("scope", "col").children("Stundenplanung"),
                        h.th
                          .attr("scope", "col")
                          .children(h.span.class("hidden").children("Bearbeiten")),
                      ),
                    ),
                    h.tbody.children(
                      schools.map(({ id, name, state, planners }) =>
                        h.tr
                          .key(`${id}`)
                          .class(id === open ? "open" : "")
                          .children(
                            h.th.attr("scope", "row").children(
                              h.a
                                .class("school")
                                .attr("href", AppRoute.print(AppRoute.School({ params: { id } })))
                                .children(name),
                            ),
                            h.td(states[state]),
                            h.td(
                              planners.length === 0
                                ? "niemand"
                                : planners.map(({ email }) => email).join(", "),
                            ),
                            h.td(
                              h.button
                                .ref(EditButton.at(`${id}`))
                                .class("plain")
                                .attr("aria-label", `${name} bearbeiten`)
                                .disabled(busy)
                                .on("click", OverviewMessage.ClickedEdit({ school: id }))
                                .children("Bearbeiten"),
                            ),
                          ),
                      ),
                    ),
                  ),
                ),
            open === "new" &&
              h.section.class("edit").children(
                h.h2("Neue Schule"),
                SchoolForm(h, {
                  key: "new",
                  props: { school: null },
                  onEmit: {
                    StartedSaving: () => OverviewMessage.StartedSaving(),
                    Refused: () => OverviewMessage.RefusedSchool(),
                    Saved: () => OverviewMessage.FinishedAdd(),
                    Cancelled: () => OverviewMessage.FinishedAdd(),
                  },
                }),
              ),
            school !== undefined &&
              h.section.class("edit").children(
                h.h2(school.name),
                SchoolForm(h, {
                  key: `${school.id}`,
                  props: { school },
                  onEmit: {
                    StartedSaving: () => OverviewMessage.StartedSaving(),
                    Refused: () => OverviewMessage.RefusedSchool(),
                    Saved: () => OverviewMessage.FinishedEdit({ school: school.id }),
                    Cancelled: () => OverviewMessage.FinishedEdit({ school: school.id }),
                  },
                }),
                Planners(h, { key: `${school.id}`, props: { school } }),
                DeleteSchool(h, {
                  key: `${school.id}`,
                  props: { school },
                  onEmit: { Deleted: () => OverviewMessage.DeletedSchool() },
                }),
              ),
          ),
    );
  },
});

export const Overview = OverviewNoDeps.pipe(
  Component.provide(GetSchools.layer.pipe(Layer.provide(Schools.layerHttp))),
);
