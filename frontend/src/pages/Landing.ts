import type { Html } from "@effect/ui/html";
import { AppRoute } from "../routes.ts";
import { colourOf } from "../schools/entry/subjects/colour.ts";
import { Brand } from "./frame/Brand.ts";
import { Icon } from "./frame/Icons.ts";

const days = ["Mo", "Di", "Mi", "Do", "Fr"];

const shortNames: Readonly<Record<string, string>> = {
  Deutsch: "De",
  Mathe: "Ma",
  Englisch: "En",
  Französisch: "Fr",
  Physik: "Ph",
  Biologie: "Bio",
  Geschichte: "Ge",
  Erdkunde: "Ek",
  Sport: "Sp",
  Kunst: "Ku",
  Musik: "Mu",
  Religion: "Rel",
  Klassenrat: "KR",
};

const week = [
  ["Deutsch", "Deutsch", "Mathe", "Englisch", "Biologie"],
  ["Englisch", "Französisch", "Mathe", "Geschichte", "Sport"],
  ["Französisch", "Mathe", "Physik", "Physik", "Religion"],
  ["Deutsch", "Englisch", "Französisch", "Erdkunde", "Kunst"],
  ["Klassenrat", "Französisch", "Englisch", "Geschichte", "Musik"],
];

/** What visitors see who are not logged in. */
export const Landing = <M>(h: Html.H<M>) =>
  h.div.class("landing").children(
    h.header
      .class("landing-bar")
      .children(
        Brand(h),
        h.a
          .class("button quiet")
          .attr("href", AppRoute.print(AppRoute.Login()))
          .children("Anmelden"),
      ),
    h.div.class("landing-body").children(
      h.section.class("hero").children(
        h.span.class("hero-kicker").children(Icon(h, "sparkle", 14), "Entspannt planen"),
        h.h1("Der Stundenplan für Ihre Schule"),
        h.p(
          "Fächer, Zeiten, Stundentafeln, Klassen, Lehrkräfte und Räume an einem ruhigen, übersichtlichen Ort erfassen.",
        ),
        h.div.class("hero-actions").children(
          h.a
            .class("button")
            .attr("href", AppRoute.print(AppRoute.SignUp()))
            .children("Registrieren", Icon(h, "arrowRight", 16)),
        ),
      ),
      h.div
        .class("preview-card")
        .attr("aria-hidden", "true")
        .children(
          h.div
            .class("preview-head")
            .children(h.strong("Klasse 4a · Wochenübersicht"), h.span("25 Stunden")),
          h.div.class("preview-days").children(
            h.span(),
            days.map((day) => h.span.key(day).children(day)),
          ),
          h.div.class("week").children(
            h.div
              .class("week-nums")
              .children(
                [1, 2, 3, 4, 5].map((period) => h.span.key(`${period}`).children(`${period}`)),
              ),
            week.map((day, index) =>
              h.div
                .key(`${index}`)
                .class("week-col")
                .children(
                  day.map((subject, at) =>
                    h.span
                      .key(`${at}`)
                      .class("week-tile")
                      .attr("style", `background:${colourOf(subject)}`)
                      .children(
                        h.span.class("tile-full").children(subject),
                        h.span
                          .class("tile-short")
                          .children(shortNames[subject] ?? subject.slice(0, 3)),
                      ),
                  ),
                ),
            ),
          ),
        ),
    ),
  );
