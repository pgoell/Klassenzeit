import { Command, Component, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { School, Schools, SchoolsTag } from "../../Schools.ts";

const AskButton = Html.ref("DeleteSchool.ask", "button");
const KeepButton = Html.ref("DeleteSchool.keep", "button");

const focus = (ref: typeof AskButton) => HtmlCommand.Focus.make({ ref }).pipe(Command.asNoop);

export const DeleteSchoolMessage = UiSchema.TaggedEnum({
  ClickedDelete: {},
  ClickedKeep: {},
  ConfirmedDelete: {},
  SucceededRemoveSchool: {},
  FailedRemoveSchool: { reason: Schema.String },
});

export const DeleteSchoolEvents = UiSchema.TaggedEnum({ Deleted: {} });

export class RemoveSchool extends Command.Service<RemoveSchool>()("schools/RemoveSchool", {
  args: { school: Schema.Number },
  success: DeleteSchoolMessage,
  invalidates: () => [SchoolsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const schools = yield* Schools;
      return ({ school }) =>
        schools.remove(school).pipe(
          Effect.match({
            onSuccess: () => DeleteSchoolMessage.SucceededRemoveSchool(),
            onFailure: ({ reason }) => DeleteSchoolMessage.FailedRemoveSchool({ reason }),
          }),
        );
    }),
  );
}

/** Deletes a school after a second click. */
export const DeleteSchoolNoDeps = Html.component({
  name: "DeleteSchool",
  props: Schema.Struct({ school: School }),
  model: Schema.Struct({
    doing: Schema.Literals(["nothing", "asking", "deleting"]),
    error: Schema.String,
  }),
  message: DeleteSchoolMessage,
  events: DeleteSchoolEvents,
  restore: false,
}).make({
  init: () => ({ doing: "nothing", error: "" }),
  update: {
    ClickedDelete: ($) => $.set({ doing: "asking", error: "" }).run(focus(KeepButton)),
    ClickedKeep: ($) => $.set({ doing: "nothing", error: "" }).run(focus(AskButton)),
    ConfirmedDelete: ($) =>
      $.model.doing === "deleting"
        ? $.model
        : $.set({ doing: "deleting", error: "" }).run(
            RemoveSchool.make({ school: $.props.school.id }),
          ),
    SucceededRemoveSchool: ($) => $.emit(DeleteSchoolEvents.Deleted()),
    FailedRemoveSchool: ($, { reason }) =>
      $.set({ doing: "asking", error: reason }).run(focus(KeepButton)),
  },
  view: (h, { doing, error }) =>
    doing === "nothing"
      ? h.button
          .ref(AskButton)
          .class("plain danger-link")
          .on("click", DeleteSchoolMessage.ClickedDelete())
          .children("Schule löschen")
      : h.div
          .class("confirm")
          .attrs({ role: "group", "aria-labelledby": "confirm-delete" })
          .children(
            h.p
              .id("confirm-delete")
              .children(
                `${h.props.school.name} mit allem löschen, was dort eingetragen ist? Das lässt sich nicht rückgängig machen.`,
              ),
            error !== "" && h.p.attr("role", "alert").children(error),
            h.div.class("end").children(
              h.button
                .ref(KeepButton)
                .class("button quiet")
                .disabled(doing === "deleting")
                .on("click", DeleteSchoolMessage.ClickedKeep())
                .children("Behalten"),
              h.button
                .class("button danger")
                .disabled(doing === "deleting")
                .on("click", DeleteSchoolMessage.ConfirmedDelete())
                .children("Endgültig löschen"),
            ),
          ),
});

export const DeleteSchool = DeleteSchoolNoDeps.pipe(
  Component.provide(RemoveSchool.layer.pipe(Layer.provide(Schools.layerHttp))),
);
