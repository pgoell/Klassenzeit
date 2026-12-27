import { Component } from "@effect/ui";
import { Layer } from "effect";
import { colourOf } from "../../colours/colours.ts";
import { includes, lessonsInShort, Week, WeekHead } from "../record/lessons.ts";
import { Chips } from "../record/Picks.ts";
import { recordPage } from "../record/recordPage.ts";
import { GetData, SchoolData } from "../SchoolData.ts";
import { RoomForm } from "./RoomForm.ts";

export const RoomsPageNoDeps = recordPage(
  {
    name: "RoomsPage",
    title: "Räume",
    add: "Raum hinzufügen",
    none: "Noch gibt es keine Räume.",
    gone: "Diesen Raum gibt es nicht mehr.",
    all: (data) => data.rooms,
    summary: ({ rooms }) => {
      const all = rooms.length === 1 ? "1 Raum" : `${rooms.length} Räume`;
      const special = rooms.filter(({ subjects }) => subjects.length > 0).length;
      return special === 0 ? all : `${all}, davon ${special} für bestimmte Fächer`;
    },
    note: ({ id }, { classes }) => {
      const here = classes.filter(({ room }) => room === id).map(({ name }) => name);
      return here.length === 0 ? "" : `Klassenraum der ${here.join(", ")}`;
    },
    search: ({ subjects }, data) =>
      data.subjects
        .filter(({ id }) => subjects.includes(id))
        .map(({ name }) => name)
        .join(" "),
    columns: (h, { term }) => [
      "Fachraum für",
      "Gleichzeitig",
      ...(term === null ? [] : [WeekHead(h, "Verfügbar")]),
    ],
    legend: "nicht verfügbar",
    cells: (h, room, data) => [
      Chips(
        h,
        data.colour_by === "subjects"
          ? data.subjects.map((one) => ({ ...one, colour: colourOf(one.name) }))
          : data.subjects,
        room.subjects,
      ),
      room.units_at_once === 1 ? "1 Klasse" : `${room.units_at_once} Klassen`,
      ...(data.term === null
        ? []
        : [
            Week(h, {
              periods: data.term.periods,
              isFree: (lesson) => room.lessons === null || includes(room.lessons, lesson),
              text:
                room.lessons === null
                  ? "Immer"
                  : lessonsInShort(room.lessons, data.term.periods) || "Nie",
            }),
          ]),
    ],
  },
  (h, { key, school, data, one, onEmit }) =>
    RoomForm(h, { key, props: { school, data, room: one }, onEmit }),
);

export const RoomsPage = RoomsPageNoDeps.pipe(
  Component.provide(GetData.layer.pipe(Layer.provide(SchoolData.layerHttp))),
);
