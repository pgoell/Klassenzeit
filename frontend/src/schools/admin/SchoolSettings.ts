import { Command, Component, Router, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { AppRoute } from "../../routes.ts";
import { School, Schools, SchoolsTag } from "../Schools.ts";
import { SchoolForm } from "./SchoolForm.ts";

const EditButton = Html.ref("SchoolSettings.edit", "button");
const DeleteButton = Html.ref("SchoolSettings.delete", "button");
const KeepButton = Html.ref("SchoolSettings.keep", "button");

const focus = (ref: typeof EditButton) => HtmlCommand.Focus.make({ ref }).pipe(Command.asNoop);

export const SchoolSettingsMessage = UiSchema.TaggedEnum({
  ClickedEdit: {},
  FinishedEdit: {},
  ClickedDelete: {},
  ClickedKeep: {},
  ConfirmedDelete: {},
  SucceededDeleteSchool: {},
  FailedDeleteSchool: { reason: Schema.String },
});

export class DeleteSchool extends Command.Service<DeleteSchool>()("schools/DeleteSchool", {
  args: { school: Schema.Number },
  success: SchoolSettingsMessage,
  invalidates: () => [SchoolsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const schools = yield* Schools;
      return ({ school }) =>
        schools.remove(school).pipe(
          Effect.match({
            onSuccess: () => SchoolSettingsMessage.SucceededDeleteSchool(),
            onFailure: ({ reason }) => SchoolSettingsMessage.FailedDeleteSchool({ reason }),
          }),
        );
    }),
  );
}

/** For the admin: changes a school, or deletes it after a second click. */
export const SchoolSettingsNoDeps = Html.component({
  name: "SchoolSettings",
  props: Schema.Struct({ school: School }),
  model: Schema.Struct({
    doing: Schema.Literals(["nothing", "editing", "confirming", "deleting"]),
    error: Schema.String,
  }),
  message: SchoolSettingsMessage,
  restore: false,
}).make({
  init: () => ({ doing: "nothing", error: "" }),
  update: {
    ClickedEdit: () => ({ doing: "editing", error: "" }),
    FinishedEdit: ($) => $.evolve({ doing: "nothing" }).run(focus(EditButton)),
    ClickedDelete: ($) => $.set({ doing: "confirming", error: "" }).run(focus(KeepButton)),
    ClickedKeep: ($) => $.set({ doing: "nothing", error: "" }).run(focus(DeleteButton)),
    ConfirmedDelete: ($) =>
      $.model.doing === "deleting"
        ? $.model
        : $.set({ doing: "deleting", error: "" }).run(
            DeleteSchool.make({ school: $.props.school.id }),
          ),
    SucceededDeleteSchool: ($) =>
      $.run(Router.replace(AppRoute, AppRoute.Home()).pipe(Command.asNoop)),
    FailedDeleteSchool: ($, { reason }) =>
      $.set({ doing: "confirming", error: reason }).run(focus(KeepButton)),
  },
  view: (h, { doing, error }) => {
    const { school } = h.props;
    if (doing === "editing") {
      const finished = SchoolSettingsMessage.FinishedEdit();
      return SchoolForm(h, {
        props: { school },
        onEmit: { Saved: () => finished, Cancelled: () => finished },
      });
    }
    if (doing === "nothing") {
      return h.div
        .class("actions")
        .children(
          h.button
            .ref(EditButton)
            .class("button quiet")
            .on("click", SchoolSettingsMessage.ClickedEdit())
            .children("Schule bearbeiten"),
          h.button
            .ref(DeleteButton)
            .class("button quiet")
            .on("click", SchoolSettingsMessage.ClickedDelete())
            .children("Schule löschen"),
        );
    }
    return h.div
      .class("confirm")
      .attrs({ role: "group", "aria-labelledby": "confirm-delete" })
      .children(
        h.p
          .id("confirm-delete")
          .children(
            `${school.name} mit allen Fächern löschen? Das lässt sich nicht rückgängig machen.`,
          ),
        error !== "" && h.p.attr("role", "alert").children(error),
        h.div.class("actions").children(
          h.button
            .ref(KeepButton)
            .class("button quiet")
            .disabled(doing === "deleting")
            .on("click", SchoolSettingsMessage.ClickedKeep())
            .children("Behalten"),
          h.button
            .class("button")
            .disabled(doing === "deleting")
            .on("click", SchoolSettingsMessage.ConfirmedDelete())
            .children("Endgültig löschen"),
        ),
      );
  },
});

export const SchoolSettings = SchoolSettingsNoDeps.pipe(
  Component.provide(DeleteSchool.layer.pipe(Layer.provide(Schools.layerHttp))),
);
