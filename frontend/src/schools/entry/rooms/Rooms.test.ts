import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator } from "@effect/ui/testing";
import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { RecordPanel, RecordPanelEvents } from "../record/RecordPanel.ts";
import { RoomForm } from "./RoomForm.ts";
import { RoomsPageNoDeps } from "./RoomsPage.ts";

const data = {
  colour_by: "subjects" as const,
  subjects: [],
  teachers: [],
  classes: [],
  curricula: [],
  rooms: [],
  term: null,
};

const periods = [1, 2].map((number) => ({
  number,
  starts: "08:00",
  ends: "08:45",
  weekdays: [1, 2, 3, 4, 5],
}));
const term = { starts: "2026-08-01", ends: "2027-01-31", periods };
const pool = {
  id: 3,
  name: "Schwimmbad",
  units_at_once: 1,
  subjects: [],
  lessons: [{ weekday: 2, period: 2 }],
};

describe("RoomsPage", () => {
  it.effect("says when a room is free, unless it always is", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(RoomsPageNoDeps, { school: 1 });
      const rooms = [pool, { ...pool, id: 4, name: "Garten", lessons: [] }];
      s.loaded("data", { ...data, term, rooms })
        .expect(Locator.text("Di 2. Std."))
        .toExist()
        .expect(Locator.text("Nie"))
        .toExist();
    }),
  );
});

describe("the small week of a room", () => {
  it.effect("is there only once the school has times", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(RoomsPageNoDeps, { school: 1 });
      const rooms = [{ ...pool, lessons: null }];
      for (const text of ["Immer", "nicht verfügbar"]) {
        s.loaded("data", { ...data, rooms, term })
          .expect(Locator.text(text))
          .toExist()
          .loaded("data", { ...data, rooms })
          .expect(Locator.text(text))
          .toBeAbsent();
      }
    }),
  );
});

describe("RoomForm", () => {
  it.effect("is always free until someone chooses its lessons", () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(RoomForm, {
        school: 1,
        data: { ...data, term },
        room: { ...pool, lessons: null },
      });
      const free = HtmlLocator.role("button", { name: "Dienstag, 2. Stunde verfügbar" });
      s.expect(free)
        .toBeAbsent()
        .change(HtmlLocator.label("Verfügbar"), "limited")
        .expect(free)
        .toHaveAttribute("aria-pressed", "false")
        .click(free)
        .expect(free)
        .toHaveAttribute("aria-pressed", "true")
        .change(HtmlLocator.label("Verfügbar"), "always")
        .expect(free)
        .toBeAbsent();
    }),
  );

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
