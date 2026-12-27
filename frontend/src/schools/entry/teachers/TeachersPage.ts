import { Component } from "@effect/ui";
import { Layer } from "effect";
import { AppRoute } from "../../../routes.ts";
import { ColourMode, colourOf } from "../../colours/colours.ts";
import { neededHours, sumOf } from "../classes/curricula.ts";
import { HoursBar, hoursInGerman } from "../record/hours.ts";
import { includes, lessonsInShort, Week, WeekHead } from "../record/lessons.ts";
import { Chips } from "../record/Picks.ts";
import { recordPage } from "../record/recordPage.ts";
import { GetData, SchoolData } from "../SchoolData.ts";
import { TeacherForm } from "./TeacherForm.ts";

export const TeachersPageNoDeps = recordPage(
  {
    name: "TeachersPage",
    title: "Lehrkräfte",
    add: "Lehrkraft hinzufügen",
    none: "Noch gibt es keine Lehrkräfte.",
    gone: "Diese Lehrkraft gibt es nicht mehr.",
    all: (data) => data.teachers,
    summary: (data) => {
      const { classes, teachers } = data;
      const hours = hoursInGerman(sumOf(teachers.map(({ hours }) => hours ?? 0)));
      const all = teachers.length === 1 ? "1 Lehrkraft" : `${teachers.length} Lehrkräfte`;
      const needed = `Die Klassen brauchen ${hoursInGerman(neededHours(data))}.`;
      return `${all} mit ${hours} Stunden.${classes.length === 0 ? "" : ` ${needed}`}`;
    },
    note: ({ id, short }, { classes }) => {
      const led = classes.filter(({ teachers }) => teachers.includes(id)).map(({ name }) => name);
      return led.length === 0 ? short : `${short}, leitet ${led.join(", ")}`;
    },
    colour: (teacher, data) => (data.colour_by === "teachers" ? teacher.colour : null),
    headAction: (h, data, school) =>
      ColourMode(h, { props: { school, value: data.colour_by, disabled: false } }),
    search: ({ subjects }, data) =>
      data.subjects
        .filter(({ id }) => subjects.includes(id))
        .map(({ name }) => name)
        .join(" "),
    columns: (h) => ["Fächer", "Stunden", WeekHead(h, "Nicht da")],
    legend: "nicht da",
    cells: (h, teacher, data) => [
      Chips(
        h,
        data.colour_by === "subjects"
          ? data.subjects.map((one) => ({ ...one, colour: colourOf(one.name) }))
          : data.subjects,
        teacher.subjects,
      ),
      teacher.hours === null
        ? ""
        : HoursBar(h, teacher.hours, Math.max(...data.teachers.map(({ hours }) => hours ?? 0))),
      Week(h, {
        periods: data.term?.periods ?? [],
        isFree: (lesson) => !includes(teacher.absences, lesson),
        text: lessonsInShort(teacher.absences, data.term?.periods ?? []) || "Immer da",
      }),
    ],
    hint: (h, data, school) =>
      data.term === null
        ? h.span(
            "Eine Lehrkraft hat Stunden in einem Halbjahr. Legen Sie deshalb zuerst die ",
            h.a
              .attr(
                "href",
                AppRoute.print(AppRoute.SchoolPart({ params: { id: school, part: "times" } })),
              )
              .children("Zeiten"),
            " fest.",
          )
        : undefined,
  },
  (h, { key, school, data, one, onEmit }) =>
    TeacherForm(h, {
      key,
      props: { school, data, teacher: one },
      onEmit,
    }),
);

export const TeachersPage = TeachersPageNoDeps.pipe(
  Component.provide(GetData.layer.pipe(Layer.provide(SchoolData.layerHttp))),
);
