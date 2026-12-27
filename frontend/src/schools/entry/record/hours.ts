import type { Html } from "@effect/ui/html";
import { colourOf } from "../../colours/colours.ts";

/** "13,5" as Germans write it, or nothing when it is no number of hours. */
export const hoursOf = (typed: string) => {
  const text = typed.trim().replace(",", ".");
  return /^\d{1,2}(\.\d{1,2})?$/.test(text) ? Number(text) : undefined;
};

export const hoursInGerman = (hours: number) => `${hours}`.replace(".", ",");

/** A number of hours, and a bar that shows how it compares with the highest one. */
export const HoursBar = <M>(h: Html.H<M>, hours: number, highest: number) =>
  h.span
    .class("hours-bar")
    .children(
      h.b(hoursInGerman(hours)),
      h.span
        .attr("aria-hidden", "true")
        .children(
          h.span.attr("style", `width:${highest === 0 ? 0 : Math.round((hours / highest) * 100)}%`),
        ),
    );

/** The subjects of a class side by side, each as wide as its hours. The text says the same. */
export const SubjectStrip = <M>(
  h: Html.H<M>,
  subjects: ReadonlyArray<{ readonly name: string; readonly hours: number }>,
) =>
  h.span
    .class("strip")
    .attr("style", `--hours:${subjects.reduce((sum, { hours }) => sum + hours, 0)}`)
    .children(
      h.span
        .class("hidden")
        .children(subjects.map(({ name, hours }) => `${name} ${hoursInGerman(hours)}`).join(", ")),
      subjects.map(({ name, hours }) =>
        h.i.key(name).attr("style", `flex-grow:${hours};background:${colourOf(name)}`),
      ),
    );
