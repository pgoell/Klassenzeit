import type { Html } from "@effect/ui/html";
import { AppRoute } from "../routes.ts";
import { Brand } from "./Brand.ts";

const week = [
  ["Deutsch", "Deutsch", "Mathe", "Englisch", "Biologie"],
  ["Englisch", "Französisch", "Mathe", "Geschichte", "Sport"],
  ["Französisch", "Mathe", "Physik", "Physik", "Religion"],
  ["Deutsch", "Englisch", "Französisch", "Erdkunde", "Kunst"],
  ["Klassenrat", "Französisch", "Englisch", "Geschichte", "Musik"],
];

const colours: Readonly<Record<string, string>> = {
  Deutsch: "#ffcf5a",
  Mathe: "#8fc4fa",
  Englisch: "#f9aea2",
  Französisch: "#c6b8f5",
  Physik: "#7edadb",
  Biologie: "#9bdc8c",
  Geschichte: "#deba90",
  Erdkunde: "#ccd47c",
  Sport: "#ffaf66",
  Kunst: "#f7a6d0",
  Musik: "#dba9ec",
  Religion: "#b7c8d8",
  Klassenrat: "#e5e3dc",
};

/** What visitors see who are not logged in. */
export const Landing = <M>(h: Html.H<M>) =>
  h.div.class("landing").children(
    h.header
      .class("bar")
      .children(
        Brand(h),
        h.a
          .class("button quiet")
          .attr("href", AppRoute.print(AppRoute.Login()))
          .children("Anmelden"),
      ),
    h.section
      .class("hero")
      .children(
        h.h1("Der Stundenplan für Ihre Schule"),
        h.p("Klassenzeit ist noch im Aufbau. Ein Konto können Sie schon anlegen."),
        h.a
          .class("button")
          .attr("href", AppRoute.print(AppRoute.SignUp()))
          .children("Registrieren"),
      ),
    h.div
      .class("week")
      .attr("aria-hidden", "true")
      .children(
        week.map((day) =>
          h.div(
            day.map((subject) =>
              h.span.attr("style", `background:${colours[subject]}`).children(subject),
            ),
          ),
        ),
      ),
  );
