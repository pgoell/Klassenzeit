import type { Html } from "@effect/ui/html";
import { AppRoute } from "../../routes.ts";

export const LegalLinks = <M>(h: Html.H<M>) =>
  h.nav
    .class("legal-links")
    .attr("aria-label", "Rechtliches")
    .children(
      h.a.attr("href", AppRoute.print(AppRoute.Impressum())).children("Impressum"),
      h.a.attr("href", AppRoute.print(AppRoute.Datenschutz())).children("Datenschutz"),
    );
