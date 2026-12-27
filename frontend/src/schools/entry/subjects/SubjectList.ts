import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Icon } from "../../../pages/frame/Icons.ts";
import { ColourMode, colourOf } from "../../colours/colours.ts";
import { neededHours } from "../classes/curricula.ts";
import { HoursBar } from "../record/hours.ts";
import { Chips } from "../record/Picks.ts";
import { type Data, GetData, SchoolData } from "../SchoolData.ts";
import { SubjectForm } from "./SubjectForm.ts";
import { GetSubjects, Subjects, SubjectsTag } from "./Subjects.ts";

const Row = Html.ref("SubjectList.row", "button");
const AddButton = Html.ref("SubjectList.add", "button");

const focus = (ref: typeof Row) => HtmlCommand.Focus.make({ ref }).pipe(Command.asNoop);

export const SubjectListMessage = UiSchema.TaggedEnum({
  ClickedAdd: {},
  FinishedAdd: {},
  ClickedSubject: { subject: Schema.Number },
  FinishedRename: { subject: Schema.Number },
  UpdatedQuery: { value: Schema.String },
  ClickedClearQuery: {},
  RequestedRemove: { subject: Schema.Number },
  SucceededRemoveSubject: { subject: Schema.Number },
  FailedRemoveSubject: { reason: Schema.String },
  StartedSaving: {},
  SettledForm: {},
});

export class RemoveSubject extends Command.Service<RemoveSubject>()("subjects/RemoveSubject", {
  args: { school: Schema.Number, subject: Schema.Number },
  success: SubjectListMessage,
  invalidates: () => [SubjectsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const subjects = yield* Subjects;
      return ({ school, subject }) =>
        subjects.remove(school, subject).pipe(
          Effect.match({
            onSuccess: () => SubjectListMessage.SucceededRemoveSubject({ subject }),
            onFailure: ({ reason }) => SubjectListMessage.FailedRemoveSubject({ reason }),
          }),
        );
    }),
  );
}

/** The cells that say how much of a subject the classes need, who teaches it and where. */
const uses = (
  h: Html.H<typeof SubjectListMessage.Type>,
  subject: number,
  data: typeof Data.Type | null,
  highest: number | null,
) => {
  if (data === null || highest === null) return [1, 2, 3].map((column) => h.td.key(`${column}`));
  const names = (all: ReadonlyArray<{ name: string; subjects: ReadonlyArray<number> }>) =>
    all
      .filter(({ subjects }) => subjects.includes(subject))
      .map(({ name }) => name)
      .join(", ");
  const teacherIds = data.teachers
    .filter(({ subjects }) => subjects.includes(subject))
    .map(({ id }) => id);
  const teacherOptions = data.teachers.map(({ id, name, colour }) =>
    colour === null ? { id, name } : { id, name, colour },
  );
  return [
    h.td.key("hours").children(HoursBar(h, neededHours(data, subject), highest)),
    h.td
      .key("teachers")
      .children(
        data.colour_by === "teachers" ? Chips(h, teacherOptions, teacherIds) : names(data.teachers),
      ),
    h.td.key("rooms").children(names(data.rooms)),
  ];
};

const filterSubjects = (
  subjects: ReadonlyArray<{ readonly id: number; readonly name: string }>,
  data: typeof Data.Type | null,
  query: string,
) => {
  const needle = query.trim().toLowerCase();
  if (needle === "") return subjects;
  return subjects.filter(({ id, name }) => {
    const extra =
      data === null
        ? ""
        : [...data.teachers, ...data.rooms]
            .filter((one) => one.subjects.includes(id))
            .map((one) => one.name)
            .join(" ");
    return `${name} ${extra}`.toLowerCase().includes(needle);
  });
};

const subjectTable = (
  h: Html.H<typeof SubjectListMessage.Type>,
  options: {
    readonly subjects: ReadonlyArray<{ readonly id: number; readonly name: string }> | null;
    readonly data: typeof Data.Type | null;
    readonly highest: number | null;
    readonly open: number | "new" | null;
    readonly busy: boolean;
    readonly query: string;
  },
) => {
  const { subjects, data, highest, open, busy, query } = options;
  if (subjects?.length === 0) {
    return h.div
      .class("empty-card")
      .children(h.p.class("state").children("Noch gibt es keine Fächer."));
  }
  const visible = subjects === null ? null : filterSubjects(subjects, data, query);
  return h.div.class("list-stack").children(
    subjects !== null &&
      (subjects.length >= 6 || query !== "") &&
      h.div.class("search-bar").children(
        h.span.class("search-icon").children(Icon(h, "search", 15)),
        h.input
          .attrs({
            type: "search",
            placeholder: "Fach, Lehrkraft oder Raum suchen…",
            "aria-label": "Fächer durchsuchen",
          })
          .value(query)
          .on("input", ({ value }) => SubjectListMessage.UpdatedQuery({ value })),
        query !== "" &&
          visible !== null &&
          h.span.class("search-meta").children(`${visible.length} von ${subjects.length}`),
        query !== "" &&
          h.button
            .class("plain")
            .attr("type", "button")
            .on("click", SubjectListMessage.ClickedClearQuery())
            .children("Zurücksetzen"),
      ),
    visible?.length === 0
      ? h.div
          .class("empty-card")
          .children(
            h.p.class("state").children(`Keine Treffer für „${query.trim()}“.`),
            h.button
              .class("button quiet")
              .attr("type", "button")
              .on("click", SubjectListMessage.ClickedClearQuery())
              .children("Suche zurücksetzen"),
          )
      : h.div.class("table-card").children(
          h.table.class("list records subjects").children(
            h.thead.children(
              h.tr.children(
                ["Name", "Stunden pro Woche", "Lehrkräfte", "Fachräume"].map((column) =>
                  h.th.key(column).attr("scope", "col").children(column),
                ),
              ),
            ),
            h.tbody.children(
              visible?.map(({ id, name }) =>
                h.tr
                  .key(`${id}`)
                  .class(id === open ? "open" : "")
                  .children(
                    h.th.attr("scope", "row").children(
                      h.button
                        .ref(Row.at(`${id}`))
                        .attr("aria-current", id === open ? "true" : undefined)
                        .disabled(busy)
                        .on("click", SubjectListMessage.ClickedSubject({ subject: id }))
                        .children(
                          data?.colour_by === "subjects"
                            ? h.span
                                .class("subject")
                                .attr("style", `background:${colourOf(name)}`)
                                .children(name)
                            : name,
                        ),
                    ),
                    uses(h, id, data, highest),
                  ),
              ),
            ),
          ),
        ),
  );
};

/**
 * The subjects of a school, with a panel beside them to add or change one. What else the
 * school has entered for each may come in later, and the list does not wait for it.
 */
export const SubjectListNoDeps = Html.component({
  name: "SubjectList",
  props: Schema.Struct({ school: Schema.Number }),
  model: Schema.Struct({
    open: Schema.NullOr(Schema.Union([Schema.Literal("new"), Schema.Number])),
    /** The form still waits for answers, so it must not give way to another one. */
    busy: Schema.Boolean,
    error: Schema.String,
    query: Schema.String,
  }),
  message: SubjectListMessage,
  queries: {
    subjects: { query: GetSubjects, args: ({ props }) => ({ school: props.school }) },
    data: { query: GetData, args: ({ props }) => ({ school: props.school }) },
  },
  restore: false,
}).make({
  init: () => ({ open: null, busy: false, error: "", query: "" }),
  update: {
    ClickedAdd: ($) => $.evolve({ open: "new", busy: false, error: "" }),
    FinishedAdd: ($) => $.evolve({ open: null, busy: false }).run(focus(AddButton)),
    ClickedSubject: ($, { subject }) => $.evolve({ open: subject, busy: false, error: "" }),
    FinishedRename: ($, { subject }) =>
      $.evolve({ open: null, busy: false }).run(focus(Row.at(`${subject}`))),
    UpdatedQuery: ($, { value }) => $.evolve({ query: value }),
    ClickedClearQuery: ($) => $.evolve({ query: "" }),
    RequestedRemove: ($, { subject }) =>
      $.evolve({ error: "" }).run(RemoveSubject.make({ school: $.props.school, subject })),
    SucceededRemoveSubject: ($, { subject }) =>
      $.model.open === subject
        ? $.evolve({ open: null, busy: false }).run(focus(AddButton))
        : $.model,
    StartedSaving: ($) => $.evolve({ busy: true }),
    SettledForm: ($) => $.evolve({ busy: false }),
    FailedRemoveSubject: ($, { reason }) => $.evolve({ error: reason }),
  },
  view: (h, { open, error, query, ...model }) => {
    const { school } = h.props;
    const result = h.queries.subjects;
    const subjects = Option.getOrNull(AsyncResult.value(result));
    const data = Option.getOrNull(AsyncResult.value(h.queries.data));
    const highest = data && Math.max(0, ...data.subjects.map(({ id }) => neededHours(data, id)));
    const subject = subjects?.find(({ id }) => id === open);
    const busy = model.busy && (open === "new" || subject !== undefined);
    return h.div(
      h.div.class("head").children(
        h.div
          .class("head-title")
          .children(
            h.h1("Fächer"),
            subjects !== null &&
              subjects.length > 0 &&
              h.p
                .class("state")
                .children(subjects.length === 1 ? "1 Fach" : `${subjects.length} Fächer`),
          ),
        h.div.class("head-actions").children(
          data !== null &&
            ColourMode(h, { props: { school, value: data.colour_by, disabled: busy } }),
          h.button
            .ref(AddButton)
            .class("button")
            .disabled(busy)
            .on("click", SubjectListMessage.ClickedAdd())
            .children(Icon(h, "plus", 15), "Fach hinzufügen"),
        ),
      ),
      AsyncResult.isFailure(result) &&
        h.p.attr("role", "alert").children("Die Fächer lassen sich gerade nicht laden."),
      AsyncResult.isFailure(h.queries.data) &&
        h.p
          .attr("role", "alert")
          .children("Stunden, Lehrkräfte und Räume lassen sich gerade nicht laden."),
      error !== "" && h.p.attr("role", "alert").children(error),
      typeof open === "number" &&
        subjects !== null &&
        subject === undefined &&
        h.p.attr("role", "alert").children("Dieses Fach gibt es nicht mehr."),
      h.div.class("work").children(
        subjectTable(h, { subjects, data, highest, open, busy, query }),
        open === "new" &&
          SubjectForm(h, {
            key: "new",
            props: { school, subject: null, coloured: data?.colour_by === "subjects" },
            onEmit: {
              StartedSaving: () => SubjectListMessage.StartedSaving(),
              Settled: () => SubjectListMessage.SettledForm(),
              Saved: () => undefined,
              Cancelled: () => SubjectListMessage.FinishedAdd(),
              RequestedRemove: () => undefined,
            },
          }),
        subject !== undefined &&
          SubjectForm(h, {
            key: `${subject.id}`,
            props: { school, subject, coloured: data?.colour_by === "subjects" },
            onEmit: {
              StartedSaving: () => SubjectListMessage.StartedSaving(),
              Settled: () => SubjectListMessage.SettledForm(),
              Saved: () => SubjectListMessage.FinishedRename({ subject: subject.id }),
              Cancelled: () => SubjectListMessage.FinishedRename({ subject: subject.id }),
              RequestedRemove: () => SubjectListMessage.RequestedRemove({ subject: subject.id }),
            },
          }),
      ),
    );
  },
});

export const SubjectList = SubjectListNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      Layer.mergeAll(GetSubjects.layer, RemoveSubject.layer).pipe(
        Layer.provide(Subjects.layerHttp),
      ),
      GetData.layer.pipe(Layer.provide(SchoolData.layerHttp)),
    ),
  ),
);
