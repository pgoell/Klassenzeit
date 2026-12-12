import type { Html } from "@effect/ui/html";

/** Who runs the site, as both legal pages name them. */
export const Contact = <M>(h: Html.H<M>) => [
  h.p("Pascal Göllner"),
  h.p("E-Mail: ", h.a.attr("href", "mailto:hello@pgoell.com").children("hello@pgoell.com")),
];
