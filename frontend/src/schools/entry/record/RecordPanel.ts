import { Command, Component, Mount, UiSchema } from "@effect/ui";
import { Html, HtmlCommand, HtmlSubscription } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { Icon } from "../../../pages/frame/Icons.ts";
import { DataTag, Kind, SchoolData } from "../SchoolData.ts";

const Title = Html.ref("RecordPanel.title", "h2");

export const FocusFirstInput = Mount.make("FocusFirstInput", {}, (node: HTMLFormElement) =>
  Effect.sync(() => {
    if (typeof window !== "undefined" && window.innerWidth > 992) {
      node.querySelector<HTMLInputElement>("input:not(:disabled)")?.focus();
    }
    return Component.noop;
  }),
);

export const RecordPanelMessage = UiSchema.TaggedEnum({
  SubmittedForm: {},
  ClickedAddAnother: {},
  ClickedCancel: {},
  ClickedDelete: {},
  ClickedKeep: {},
  ConfirmedDelete: {},
  SucceededWrite: {},
  FailedWrite: { reason: Schema.String },
});

export const RecordPanelEvents = UiSchema.TaggedEnum({
  Submitted: {},
  /** While it waits for the server it has to stay, or nobody sees a refusal. */
  ChangedWaiting: { waiting: Schema.Boolean },
  SavedAndNext: {},
  Closed: {},
});

const written = Effect.match({
  onSuccess: () => RecordPanelMessage.SucceededWrite(),
  onFailure: ({ reason }: { readonly reason: string }) =>
    RecordPanelMessage.FailedWrite({ reason }),
});

export class SaveRecord extends Command.Service<SaveRecord>()("schools/SaveRecord", {
  args: {
    school: Schema.Number,
    kind: Kind,
    id: Schema.NullOr(Schema.Number),
    body: Schema.Unknown,
  },
  success: RecordPanelMessage,
  invalidates: () => [DataTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const data = yield* SchoolData;
      return ({ school, kind, id, body }) => data.save(school, kind, id, body).pipe(written);
    }),
  );
}

export class RemoveRecord extends Command.Service<RemoveRecord>()("schools/RemoveRecord", {
  args: { school: Schema.Number, kind: Kind, id: Schema.Number },
  success: RecordPanelMessage,
  invalidates: () => [DataTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const data = yield* SchoolData;
      return ({ school, kind, id }) => data.remove(school, kind, id).pipe(written);
    }),
  );
}

/**
 * The panel beside a list: saves or deletes one entry. The parent draws the fields and says
 * in `body` what they add up to, or `null` while something in them is missing. It hears
 * `Submitted` on every try, so that it can say what is missing.
 *
 * The title takes focus on narrow screens; on desktop, `FocusFirstInput` moves focus straight
 * into the first editable field for fast entry.
 */
export const RecordPanelNoDeps = Html.component({
  name: "RecordPanel",
  props: Schema.Struct({
    school: Schema.Number,
    kind: Kind,
    id: Schema.NullOr(Schema.Number),
    title: Schema.String,
    body: Schema.Unknown,
  }),
  model: Schema.Struct({
    doing: Schema.Literals(["editing", "saving", "asking", "deleting"]),
    keepOpen: Schema.Boolean,
    error: Schema.String,
  }),
  message: RecordPanelMessage,
  events: RecordPanelEvents,
  slots: ["fields"],
  restore: false,
}).make({
  init: ($) =>
    $.set({ doing: "editing", keepOpen: false, error: "" }).run(
      HtmlCommand.Focus.make({ ref: Title }).pipe(Command.asNoop),
    ),
  update: {
    SubmittedForm: ($) => {
      const { school, kind, id, body } = $.props;
      if ($.model.doing !== "editing") return $.model;
      const step = $.set({
        doing: body === null ? "editing" : "saving",
        keepOpen: false,
        error: "",
      }).emit(RecordPanelEvents.Submitted());
      return body === null
        ? step
        : step
            .emit(RecordPanelEvents.ChangedWaiting({ waiting: true }))
            .run(SaveRecord.make({ school, kind, id, body }));
    },
    ClickedAddAnother: ($) => {
      const { school, kind, id, body } = $.props;
      if ($.model.doing !== "editing" || id !== null) return $.model;
      const step = $.set({
        doing: body === null ? "editing" : "saving",
        keepOpen: body !== null,
        error: "",
      }).emit(RecordPanelEvents.Submitted());
      return body === null
        ? step
        : step
            .emit(RecordPanelEvents.ChangedWaiting({ waiting: true }))
            .run(SaveRecord.make({ school, kind, id, body }));
    },
    ClickedCancel: ($) => $.emit(RecordPanelEvents.Closed()),
    ClickedDelete: () => ({ doing: "asking", keepOpen: false, error: "" }),
    ClickedKeep: () => ({ doing: "editing", keepOpen: false, error: "" }),
    ConfirmedDelete: ($) => {
      const { school, kind, id } = $.props;
      return $.model.doing !== "asking" || id === null
        ? $.model
        : $.set({ doing: "deleting", keepOpen: false, error: "" })
            .emit(RecordPanelEvents.ChangedWaiting({ waiting: true }))
            .run(RemoveRecord.make({ school, kind, id }));
    },
    SucceededWrite: ($) =>
      $.emit($.model.keepOpen ? RecordPanelEvents.SavedAndNext() : RecordPanelEvents.Closed()),
    FailedWrite: ($, { reason }) =>
      $.set({ doing: "editing", keepOpen: false, error: reason }).emit(
        RecordPanelEvents.ChangedWaiting({ waiting: false }),
      ),
  },
  subscriptions: ({ model }) => [
    model.doing === "editing" &&
      HtmlSubscription.shortcuts([
        { key: "Escape", message: RecordPanelMessage.ClickedCancel(), whileTyping: true },
      ]),
  ],
  view: (h, { doing, error }) => {
    const { id, title } = h.props;
    const waiting = doing === "saving" || doing === "deleting";
    const asking = doing === "asking" || doing === "deleting";
    return h.section
      .class("edit")
      .attr("aria-labelledby", "edit-title")
      .children(
        h.h2.ref(Title).id("edit-title").attr("tabindex", "-1").children(title),
        h.form
          .attr("novalidate", "")
          .onMount(FocusFirstInput({}))
          .on("submit", RecordPanelMessage.SubmittedForm())
          .children(
            h.fieldset
              .class("fields")
              .disabled(doing === "saving")
              .children(h.slots.fields),
            error !== "" && h.p.attr("role", "alert").children(error),
            h.div.class("end").children(
              h.button
                .class("button quiet")
                .attr("type", "button")
                .disabled(waiting)
                .on("click", RecordPanelMessage.ClickedCancel())
                .children("Abbrechen"),
              h.button
                .class("button")
                .attr("type", "submit")
                .disabled(doing !== "editing")
                .children(id === null ? "Hinzufügen" : "Speichern"),
            ),
            id === null &&
              h.button
                .class("button soft-accent")
                .attr("type", "button")
                .disabled(doing !== "editing")
                .on("click", RecordPanelMessage.ClickedAddAnother())
                .children(Icon(h, "plus", 15), "Speichern & nächste"),
          ),
        id !== null &&
          !asking &&
          h.button
            .class("plain danger-link")
            .disabled(waiting)
            .on("click", RecordPanelMessage.ClickedDelete())
            .children("Löschen"),
        asking &&
          h.div
            .class("confirm")
            .attrs({ role: "group", "aria-labelledby": "confirm-delete" })
            .children(
              h.p.id("confirm-delete").children(`${title} endgültig löschen?`),
              h.div.class("end").children(
                h.button
                  .class("button quiet")
                  .disabled(doing === "deleting")
                  .on("click", RecordPanelMessage.ClickedKeep())
                  .children("Behalten"),
                h.button
                  .class("button danger")
                  .disabled(doing === "deleting")
                  .on("click", RecordPanelMessage.ConfirmedDelete())
                  .children("Löschen"),
              ),
            ),
      );
  },
});

export const RecordPanel = RecordPanelNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(SaveRecord.layer, RemoveRecord.layer).pipe(Layer.provide(SchoolData.layerHttp)),
  ),
);
