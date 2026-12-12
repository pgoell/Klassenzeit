import type { Html } from "@effect/ui/html";
import { Brand } from "../frame/Brand.ts";
import { Contact } from "./Contact.ts";

export const ImpressumPage = <M>(h: Html.H<M>) =>
  h.article
    .class("sheet legal")
    .children(Brand(h), h.h1("Impressum"), h.p("Angaben gemäß § 5 DDG"), Contact(h));
