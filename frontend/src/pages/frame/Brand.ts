import type { Html } from "@effect/ui/html";
import { AppRoute } from "../../routes.ts";

const tiles = [
  { x: "1", y: "1", height: "12", opacity: "1" },
  { x: "11", y: "1", height: "5", opacity: "0.55" },
  { x: "11", y: "8", height: "11", opacity: "1" },
  { x: "1", y: "15", height: "4", opacity: "0.55" },
];

/** The mark and the name, as a link to the start page. */
export const Brand = <M>(h: Html.H<M>) =>
  h.a
    .class("brand")
    .attr("href", AppRoute.print(AppRoute.Home()))
    .children(
      h.svg
        .attrs({ viewBox: "0 0 20 20", fill: "currentColor", "aria-hidden": "true" })
        .children(tiles.map((tile) => h.rect.attrs({ ...tile, width: "8", rx: "2" }))),
      "Klassenzeit",
    );
