import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { colourOf } from "./colour.ts";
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

/** The subjects of a school, with a panel beside them to add or change one. */
export const SubjectListNoDeps = Html.component({
  name: "SubjectList",
  props: Schema.Struct({ school: Schema.Number }),
  model: Schema.Struct({
    open: Schema.NullOr(Schema.Union([Schema.Literal("new"), Schema.Number])),
    /** The form still waits for answers, so it must not give way to another one. */
    busy: Schema.Boolean,
    error: Schema.String,
  }),
  message: SubjectListMessage,
  queries: {
    subjects: { query: GetSubjects, args: ({ props }) => ({ school: props.school }) },
  },
  restore: false,
}).make({
  init: () => ({ open: null, busy: false, error: "" }),
  update: {
    ClickedAdd: ($) => $.evolve({ open: "new", busy: false, error: "" }),
    FinishedAdd: ($) => $.evolve({ open: null, busy: false }).run(focus(AddButton)),
    ClickedSubject: ($, { subject }) => $.evolve({ open: subject, busy: false, error: "" }),
    FinishedRename: ($, { subject }) =>
      $.evolve({ open: null, busy: false }).run(focus(Row.at(`${subject}`))),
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
  view: (h, { open, error, ...model }) => {
    const { school } = h.props;
    const result = h.queries.subjects;
    const subjects = Option.getOrNull(AsyncResult.value(result));
    const subject = subjects?.find(({ id }) => id === open);
    const busy = model.busy && (open === "new" || subject !== undefined);
    return h.div(
      h.div
        .class("head")
        .children(
          h.h1("Fächer"),
          subjects !== null && h.span.class("count").children(`${subjects.length}`),
          h.button
            .ref(AddButton)
            .class("button")
            .disabled(busy)
            .on("click", SubjectListMessage.ClickedAdd())
            .children("Fach hinzufügen"),
        ),
      AsyncResult.isFailure(result) &&
        h.p.attr("role", "alert").children("Die Fächer lassen sich gerade nicht laden."),
      error !== "" && h.p.attr("role", "alert").children(error),
      typeof open === "number" &&
        subjects !== null &&
        subject === undefined &&
        h.p.attr("role", "alert").children("Dieses Fach gibt es nicht mehr."),
      h.div.class("work").children(
        subjects?.length === 0
          ? h.p.class("state").children("Noch gibt es keine Fächer.")
          : h.ul
              .class("rows")
              .attr("aria-label", "Fächer")
              .children(
                subjects?.map(({ id, name }) =>
                  h.li.key(`${id}`).children(
                    h.button
                      .ref(Row.at(`${id}`))
                      .attr("aria-current", id === open ? "true" : undefined)
                      .disabled(busy)
                      .on("click", SubjectListMessage.ClickedSubject({ subject: id }))
                      .children(
                        h.span
                          .class("subject")
                          .attr("style", `background:${colourOf(name)}`)
                          .children(name),
                      ),
                  ),
                ),
              ),
        open === "new" &&
          SubjectForm(h, {
            key: "new",
            props: { school, subject: null },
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
            props: { school, subject },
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
    Layer.mergeAll(GetSubjects.layer, RemoveSubject.layer).pipe(Layer.provide(Subjects.layerHttp)),
  ),
);
