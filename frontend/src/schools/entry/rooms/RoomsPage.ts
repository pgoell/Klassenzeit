import { Component } from "@effect/ui";
import { Layer } from "effect";
import { Chips } from "../record/Picks.ts";
import { recordPage } from "../record/recordPage.ts";
import { GetData, SchoolData } from "../SchoolData.ts";
import { colourOf } from "../subjects/colour.ts";
import { RoomForm } from "./RoomForm.ts";

export const RoomsPageNoDeps = recordPage(
  {
    name: "RoomsPage",
    title: "Räume",
    add: "Raum hinzufügen",
    none: "Noch gibt es keine Räume.",
    gone: "Diesen Raum gibt es nicht mehr.",
    columns: ["Fachraum für", "Klassen gleichzeitig"],
    all: (data) => data.rooms,
    cells: (h, room, data) => [
      Chips(
        h,
        data.subjects.map((one) => ({ ...one, colour: colourOf(one.name) })),
        room.subjects,
      ),
      `${room.units_at_once}`,
    ],
  },
  (h, { key, school, data, one, onClosed }) =>
    RoomForm(h, { key, props: { school, data, room: one }, onEmit: { Closed: onClosed } }),
);

export const RoomsPage = RoomsPageNoDeps.pipe(
  Component.provide(GetData.layer.pipe(Layer.provide(SchoolData.layerHttp))),
);
