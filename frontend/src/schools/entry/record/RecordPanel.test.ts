import { HtmlCommand } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import {
  FocusFirstInput,
  RecordPanelEvents,
  RecordPanelMessage,
  RecordPanelNoDeps,
  RemoveRecord,
  SaveRecord,
} from "./RecordPanel.ts";

const button = (name: string) => HtmlLocator.role("button", { name });
const alert = HtmlLocator.role("alert");
const adler = { school: 1, kind: "teachers" as const, id: 7, title: "Adler", body: { name: "A" } };

describe("RecordPanel", () => {
  it.effect("saves what the fields add up to, and stays open when that is refused", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(RecordPanelNoDeps, adler);
      s.expectMount(FocusFirstInput({}))
        .resolve(HtmlCommand.Focus, { found: true })
        .click(button("Speichern"))
        .emitted(RecordPanelEvents.Submitted())
        .emitted(RecordPanelEvents.ChangedWaiting({ waiting: true }))
        .expect(button("Löschen"))
        .toBeDisabled()
        .expectExact(SaveRecord);
      assert.deepStrictEqual(s.pending[0]?.command.args, {
        school: 1,
        kind: "teachers",
        id: 7,
        body: { name: "A" },
      });
      s.resolve(SaveRecord, RecordPanelMessage.FailedWrite({ reason: "Taken." }))
        .emitted(RecordPanelEvents.ChangedWaiting({ waiting: false }))
        .expect(alert)
        .toHaveText("Taken.")
        .click(button("Speichern"))
        .emitted(RecordPanelEvents.Submitted())
        .emitted(RecordPanelEvents.ChangedWaiting({ waiting: true }))
        .resolve(SaveRecord, RecordPanelMessage.SucceededWrite())
        .emitted(RecordPanelEvents.Closed());
    }),
  );

  it.effect("saves nothing while something is missing, but says that it was tried", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(RecordPanelNoDeps, { ...adler, id: null, body: null });
      s.expectMount(FocusFirstInput({}))
        .resolve(HtmlCommand.Focus, { found: true })
        .click(button("Hinzufügen"))
        .emitted(RecordPanelEvents.Submitted());
      assert.deepStrictEqual(s.pending, []);
      s.expect(button("Löschen")).toBeAbsent();
    }),
  );

  it.effect("saves and asks for the next entry when Speichern & nächste is clicked", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(RecordPanelNoDeps, { ...adler, id: null });
      s.expectMount(FocusFirstInput({}))
        .resolve(HtmlCommand.Focus, { found: true })
        .click(button("Speichern & nächste"))
        .emitted(RecordPanelEvents.Submitted())
        .emitted(RecordPanelEvents.ChangedWaiting({ waiting: true }))
        .expectExact(SaveRecord)
        .resolve(SaveRecord, RecordPanelMessage.SucceededWrite())
        .emitted(RecordPanelEvents.SavedAndNext());
    }),
  );

  it.effect("closes when Escape is pressed while editing", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(RecordPanelNoDeps, adler);
      s.expectMount(FocusFirstInput({}))
        .resolve(HtmlCommand.Focus, { found: true })
        .fireDocument("keydown", { key: "Escape" })
        .emitted(RecordPanelEvents.Closed());
    }),
  );

  it.effect("deletes after a second click", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(RecordPanelNoDeps, adler);
      s.expectMount(FocusFirstInput({}))
        .resolve(HtmlCommand.Focus, { found: true })
        .click(button("Löschen"))
        .click(button("Behalten"));
      assert.deepStrictEqual(s.pending, []);
      s.click(button("Löschen"))
        .click(button("Löschen"))
        .emitted(RecordPanelEvents.ChangedWaiting({ waiting: true }))
        .expectExact(RemoveRecord);
      assert.deepStrictEqual(s.pending[0]?.command.args, { school: 1, kind: "teachers", id: 7 });
      s.resolve(RemoveRecord, RecordPanelMessage.SucceededWrite()).emitted(
        RecordPanelEvents.Closed(),
      );
    }),
  );
});
