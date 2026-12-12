import { Component } from "@effect/ui";
import { Layer } from "effect";
import { AppRoute } from "../../../routes.ts";
import { hoursInGerman } from "../record/hours.ts";
import { recordPage } from "../record/recordPage.ts";
import { GetData, SchoolData } from "../SchoolData.ts";
import { colourOf } from "../subjects/colour.ts";
import { CurriculumForm } from "./CurriculumForm.ts";
import { nameOf, sumOf } from "./curricula.ts";

export const CurriculaPageNoDeps = recordPage(
  {
    name: "CurriculaPage",
    title: "Stundentafeln",
    add: "Stundentafel hinzufügen",
    none: "Noch gibt es keine Stundentafeln. Eine sagt, wie viele Stunden jedes Fach in einer Klassenstufe hat.",
    gone: "Diese Stundentafel gibt es nicht mehr.",
    columns: ["Fächer", "Stunden"],
    all: (data) => data.curricula.map((one) => ({ ...one, name: nameOf(one) })),
    cells: (h, { subjects }, data) => [
      h.span.class("chips").children(
        subjects.map(({ subject, hours }) => {
          const name = data.subjects.find(({ id }) => id === subject)?.name ?? "";
          return h.span
            .key(`${subject}`)
            .class("chip")
            .attr("style", `background:${colourOf(name)}`)
            .children(`${name} ${hoursInGerman(hours)}`);
        }),
      ),
      hoursInGerman(sumOf(subjects.map(({ hours }) => hours))),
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
        ? {
            blocks: true,
            text: h.span(
              "Legen Sie zuerst die ",
              before,
              " an. Die Stundentafeln bauen darauf auf.",
            ),
          }
        : undefined;
    },
  },
  (h, { key, school, data, one, onClosed }) =>
    CurriculumForm(h, {
      key,
      props: { school, data, curriculum: one },
      onEmit: { Closed: onClosed },
    }),
);

export const CurriculaPage = CurriculaPageNoDeps.pipe(
  Component.provide(GetData.layer.pipe(Layer.provide(SchoolData.layerHttp))),
);
