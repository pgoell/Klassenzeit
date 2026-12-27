import { Component } from "@effect/ui";
import { Layer } from "effect";
import { AppRoute } from "../../../routes.ts";
import { HoursBar, hoursInGerman, SubjectStrip } from "../record/hours.ts";
import { Chips } from "../record/Picks.ts";
import { recordPage } from "../record/recordPage.ts";
import { GetData, SchoolData } from "../SchoolData.ts";
import { ClassForm } from "./ClassForm.ts";
import { nameOf, neededHours, sumOf } from "./curricula.ts";

export const ClassesPageNoDeps = recordPage(
  {
    name: "ClassesPage",
    title: "Klassen",
    add: "Klasse hinzufügen",
    none: "Noch gibt es keine Klassen.",
    gone: "Diese Klasse gibt es nicht mehr.",
    all: (data) => data.classes,
    summary: (data) => {
      const all = data.classes.length === 1 ? "1 Klasse" : `${data.classes.length} Klassen`;
      return `${all} mit ${hoursInGerman(neededHours(data))} Stunden pro Woche`;
    },
    note: ({ curriculum }, { curricula }) => {
      const table = curricula.find(({ id }) => id === curriculum);
      return table === undefined ? "" : nameOf(table);
    },
    search: ({ teachers, room }, data) =>
      [
        ...data.teachers.filter(({ id }) => teachers.includes(id)).map(({ name }) => name),
        data.rooms.find(({ id }) => id === room)?.name ?? "",
      ].join(" "),
    columns: () => ["Klassenleitung", "Raum", "Stunden"],
    cells: (h, { teachers, room, curriculum }, data) => {
      const subjects = data.curricula.find(({ id }) => id === curriculum)?.subjects ?? [];
      const hours = sumOf(subjects.map(({ hours }) => hours));
      const teacherOptions = data.teachers.map(({ id, name, colour }) =>
        data.colour_by === "teachers" && colour !== null ? { id, name, colour } : { id, name },
      );
      const highest = Math.max(
        0,
        ...data.classes.map((one) =>
          sumOf(
            (data.curricula.find(({ id }) => id === one.curriculum)?.subjects ?? []).map(
              ({ hours }) => hours,
            ),
          ),
        ),
      );
      return [
        Chips(h, teacherOptions, teachers),
        data.rooms.find(({ id }) => id === room)?.name ?? "",
        data.colour_by === "subjects"
          ? h.span.class("hours-bar").children(
              h.b(hoursInGerman(hours)),
              SubjectStrip(
                h,
                subjects.map(({ subject, hours }) => ({
                  name: data.subjects.find(({ id }) => id === subject)?.name ?? "",
                  hours,
                })),
              ),
            )
          : HoursBar(h, hours, highest),
      ];
    },
    hint: (h, data, school) =>
      data.curricula.length === 0
        ? h.span(
            "Jede Klasse hat eine Stundentafel. Legen Sie deshalb zuerst die ",
            h.a
              .attr(
                "href",
                AppRoute.print(AppRoute.SchoolPart({ params: { id: school, part: "curricula" } })),
              )
              .children("Stundentafeln"),
            " an.",
          )
        : undefined,
  },
  (h, { key, school, data, one, onEmit }) =>
    ClassForm(h, { key, props: { school, data, one }, onEmit }),
);

export const ClassesPage = ClassesPageNoDeps.pipe(
  Component.provide(GetData.layer.pipe(Layer.provide(SchoolData.layerHttp))),
);
