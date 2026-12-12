import { Component } from "@effect/ui";
import { Layer } from "effect";
import { AppRoute } from "../../../routes.ts";
import { Chips } from "../record/Picks.ts";
import { recordPage } from "../record/recordPage.ts";
import { GetData, SchoolData } from "../SchoolData.ts";
import { ClassForm } from "./ClassForm.ts";
import { nameOf } from "./curricula.ts";

export const ClassesPageNoDeps = recordPage(
  {
    name: "ClassesPage",
    title: "Klassen",
    add: "Klasse hinzufügen",
    none: "Noch gibt es keine Klassen.",
    gone: "Diese Klasse gibt es nicht mehr.",
    columns: ["Klassenleitung", "Raum", "Stundentafel"],
    all: (data) => data.classes,
    cells: (h, { teachers, room, curriculum }, data) => {
      const table = data.curricula.find(({ id }) => id === curriculum);
      return [
        Chips(h, data.teachers, teachers),
        data.rooms.find(({ id }) => id === room)?.name ?? "",
        table === undefined ? "" : nameOf(table),
      ];
    },
    hint: (h, data, school) =>
      data.curricula.length === 0
        ? {
            blocks: true,
            text: h.span(
              "Jede Klasse hat eine Stundentafel. Legen Sie deshalb zuerst die ",
              h.a
                .attr(
                  "href",
                  AppRoute.print(
                    AppRoute.SchoolPart({ params: { id: school, part: "curricula" } }),
                  ),
                )
                .children("Stundentafeln"),
              " an.",
            ),
          }
        : undefined,
  },
  (h, { key, school, data, one, onClosed }) =>
    ClassForm(h, { key, props: { school, data, one }, onEmit: { Closed: onClosed } }),
);

export const ClassesPage = ClassesPageNoDeps.pipe(
  Component.provide(GetData.layer.pipe(Layer.provide(SchoolData.layerHttp))),
);
