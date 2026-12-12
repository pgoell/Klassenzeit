import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { SubjectForm } from "./SubjectForm.ts";
import { GetSubjects, Subjects, SubjectsTag } from "./Subjects.ts";

const RenameButton = Html.ref("SubjectList.rename", "button");

export const SubjectListMessage = UiSchema.TaggedEnum({
  ClickedRename: { subject: Schema.Number },
  FinishedRename: { subject: Schema.Number },
  ClickedRemove: { subject: Schema.Number },
  SucceededRemoveSubject: {},
  FailedRemoveSubject: { reason: Schema.String },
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
            onSuccess: () => SubjectListMessage.SucceededRemoveSubject(),
            onFailure: ({ reason }) => SubjectListMessage.FailedRemoveSubject({ reason }),
          }),
        );
    }),
  );
}

/** The subjects of a school, for its planners to change. */
export const SubjectListNoDeps = Html.component({
  name: "SubjectList",
  props: Schema.Struct({ school: Schema.Number }),
  model: Schema.Struct({ renaming: Schema.NullOr(Schema.Number), error: Schema.String }),
  message: SubjectListMessage,
  queries: {
    subjects: { query: GetSubjects, args: ({ props }) => ({ school: props.school }) },
  },
  restore: false,
}).make({
  init: () => ({ renaming: null, error: "" }),
  update: {
    ClickedRename: (_, { subject }) => ({ renaming: subject, error: "" }),
    FinishedRename: ($, { subject }) =>
      $.evolve({ renaming: null }).run(
        HtmlCommand.Focus.make({ ref: RenameButton.at(`${subject}`) }).pipe(Command.asNoop),
      ),
    ClickedRemove: ($, { subject }) =>
      $.evolve({ error: "" }).run(RemoveSubject.make({ school: $.props.school, subject })),
    SucceededRemoveSubject: ($) => $.model,
    FailedRemoveSubject: ($, { reason }) => $.evolve({ error: reason }),
  },
  view: (h, model) => {
    const { school } = h.props;
    const result = h.queries.subjects;
    const subjects = AsyncResult.isSuccess(result) ? result.value : [];
    return h.section.class("subjects").children(
      h.h2("Fächer"),
      AsyncResult.isFailure(result) &&
        h.p.attr("role", "alert").children("Die Fächer lassen sich gerade nicht laden."),
      AsyncResult.isSuccess(result) &&
        subjects.length === 0 &&
        h.p("Noch gibt es keine Fächer. Tragen Sie das erste ein."),
      subjects.length > 0 &&
        h.ul
          .class("rows")
          .attr("aria-label", "Fächer")
          .children(
            subjects.map((subject) => {
              const finished = SubjectListMessage.FinishedRename({ subject: subject.id });
              return h.li.key(`${subject.id}`).children(
                model.renaming === subject.id
                  ? SubjectForm(h, {
                      key: `${subject.id}`,
                      props: { school, subject },
                      onEmit: { Saved: () => finished, Cancelled: () => finished },
                    })
                  : [
                      h.span(subject.name),
                      h.button
                        .ref(RenameButton.at(`${subject.id}`))
                        .class("button quiet")
                        .attr("aria-label", `${subject.name} umbenennen`)
                        .on("click", SubjectListMessage.ClickedRename({ subject: subject.id }))
                        .children("Umbenennen"),
                      h.button
                        .class("button quiet")
                        .attr("aria-label", `${subject.name} löschen`)
                        .on("click", SubjectListMessage.ClickedRemove({ subject: subject.id }))
                        .children("Löschen"),
                    ],
              );
            }),
          ),
      AsyncResult.isSuccess(result) &&
        model.renaming !== null &&
        !subjects.some(({ id }) => id === model.renaming) &&
        h.p.attr("role", "alert").children("Das Fach, das Sie umbenennen, gibt es nicht mehr."),
      model.error !== "" && h.p.attr("role", "alert").children(model.error),
      SubjectForm(h, {
        key: "new",
        props: { school, subject: null },
        onEmit: { Saved: () => undefined, Cancelled: () => undefined },
      }),
    );
  },
});

export const SubjectList = SubjectListNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(GetSubjects.layer, RemoveSubject.layer).pipe(Layer.provide(Subjects.layerHttp)),
  ),
);
