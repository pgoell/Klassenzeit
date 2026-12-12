import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { RecordPanel, RecordPanelEvents } from "../record/RecordPanel.ts";
import { RoomForm } from "./RoomForm.ts";

const data = { subjects: [], teachers: [], classes: [], curricula: [], rooms: [], term: null };

describe("RoomForm", () => {
  it.effect("holds one class until told otherwise, and never none", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(RoomForm, { school: 1, data, room: null });
      const units = HtmlLocator.label("Wie viele Klassen passen gleichzeitig hinein?");
      s.expect(units)
        .toHaveValue("1")
        .type(units, "0")
        .childEmit(RecordPanel, RecordPanelEvents.Submitted())
        .expect(Locator.text("Bitte geben Sie eine Zahl ab 1 ein."))
        .toExist()
        .expect(Locator.text("Bitte geben Sie einen Namen oder eine Nummer ein."))
        .toExist();
    }),
  );
});
