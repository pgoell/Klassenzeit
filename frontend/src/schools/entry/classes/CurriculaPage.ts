import { Component } from "@effect/ui";
import { Layer } from "effect";
import { AppRoute } from "../../../routes.ts";
import { colourOf } from "../../colours/colours.ts";
import { hoursInGerman } from "../record/hours.ts";
import { recordPage } from "../record/recordPage.ts";
import { GetData, SchoolData } from "../SchoolData.ts";
import { CurriculumForm } from "./CurriculumForm.ts";
import { nameOf, sumOf } from "./curricula.ts";

export const CurriculaPageNoDeps = recordPage(
  {
    name: "CurriculaPage",
    title: "Stundentafeln",
    add: "Stundentafel hinzufügen",
    none: "Noch gibt es keine Stundentafeln. Eine sagt, wie viele Stunden jedes Fach in einer Klassenstufe hat.",
    gone: "Diese Stundentafel gibt es nicht mehr.",
    all: (data) => data.curricula.map((one) => ({ ...one, name: nameOf(one) })),
    summary: ({ curricula }) =>
      curricula.length === 1 ? "1 Stundentafel" : `${curricula.length} Stundentafeln`,
    note: ({ id }, { classes }) => {
      const names = classes.filter(({ curriculum }) => curriculum === id).map(({ name }) => name);
      return names.length === 0 ? "" : `für ${names.join(", ")}`;
    },
    search: ({ subjects }, data) =>
      subjects
        .map(({ subject }) => data.subjects.find(({ id }) => id === subject)?.name ?? "")
        .join(" "),
    columns: () => ["Fächer", "Stunden"],
    cells: (h, { subjects }, data) => [
      h.span.class("chips").children(
        subjects.map(({ subject, hours }) => {
          const name = data.subjects.find(({ id }) => id === subject)?.name ?? "";
          return h.span
            .key(`${subject}`)
            .class("chip")
            .attr(
              "style",
              data.colour_by === "subjects" ? `background:${colourOf(name)}` : undefined,
            )
            .children(`${name} ${hoursInGerman(hours)}`);
        }),
      ),
      h.b(hoursInGerman(sumOf(subjects.map(({ hours }) => hours)))),
    ],
    hint: (h, data, school) => {
      const before = h.a
        .attr(
          "href",
          AppRoute.print(
            data.term === null
              ? AppRoute.SchoolPart({ params: { id: school, part: "times" } })
              : AppRoute.School({ params: { id: school } }),
          ),
        )
        .children(data.term === null ? "Zeiten" : "Fächer");
      return data.term === null || data.subjects.length === 0
        ? h.span("Legen Sie zuerst die ", before, " an. Die Stundentafeln bauen darauf auf.")
        : undefined;
    },
  },
  (h, { key, school, data, one, onEmit }) =>
    CurriculumForm(h, {
      key,
      props: { school, data, curriculum: one },
      onEmit,
    }),
);

export const CurriculaPage = CurriculaPageNoDeps.pipe(
  Component.provide(GetData.layer.pipe(Layer.provide(SchoolData.layerHttp))),
);
