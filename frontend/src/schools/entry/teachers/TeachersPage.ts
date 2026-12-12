import { Component } from "@effect/ui";
import { Layer } from "effect";
import { AppRoute } from "../../../routes.ts";
import { hoursInGerman } from "../record/hours.ts";
import { Chips } from "../record/Picks.ts";
import { recordPage } from "../record/recordPage.ts";
import { GetData, SchoolData } from "../SchoolData.ts";
import { colourOf } from "../subjects/colour.ts";
import { absencesInShort } from "./absences.ts";
import { TeacherForm } from "./TeacherForm.ts";

export const TeachersPageNoDeps = recordPage(
  {
    name: "TeachersPage",
    title: "Lehrkräfte",
    add: "Lehrkraft hinzufügen",
    none: "Noch gibt es keine Lehrkräfte.",
    gone: "Diese Lehrkraft gibt es nicht mehr.",
    columns: ["Fächer", "Stunden", "Nicht da"],
    all: (data) => data.teachers,
    cells: (h, teacher, data) => [
      Chips(
        h,
        data.subjects.map((one) => ({ ...one, colour: colourOf(one.name) })),
        teacher.subjects,
      ),
      teacher.hours === null ? "" : hoursInGerman(teacher.hours),
      absencesInShort(teacher.absences, data.term?.periods ?? []),
    ],
    hint: (h, data, school) =>
      data.term === null
        ? {
            blocks: true,
            text: h.span(
              "Eine Lehrkraft hat Stunden in einem Halbjahr. Legen Sie deshalb zuerst die ",
              h.a
                .attr(
                  "href",
                  AppRoute.print(AppRoute.SchoolPart({ params: { id: school, part: "times" } })),
                )
                .children("Zeiten"),
              " fest.",
            ),
          }
        : {
            blocks: false,
            text: "Klassenzeit ist noch in der Erprobung. Bitte nehmen Sie erfundene Namen und Kürzel.",
          },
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
