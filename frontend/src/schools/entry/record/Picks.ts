import type { Html } from "@effect/ui/html";
import { Icon } from "../../../pages/frame/Icons.ts";

interface Option {
  readonly id: number;
  readonly name: string;
  readonly colour?: string;
}

/** Without those that someone else has deleted since they were picked. */
export const stillThere = (
  picked: ReadonlyArray<number>,
  options: ReadonlyArray<{ readonly id: number }>,
) => picked.filter((id) => options.some((one) => one.id === id));

/** Names as chips, in the order of `options`. */
export const Chips = <M>(
  h: Html.H<M>,
  options: ReadonlyArray<Option>,
  picked: ReadonlyArray<number>,
) =>
  h.span.class("chips").children(
    options
      .filter(({ id }) => picked.includes(id))
      .map(({ id, name, colour }) =>
        h.span
          .key(`${id}`)
          .class("chip")
          .attr("style", colour && `background:${colour}`)
          .children(name),
      ),
  );

const pickMark = <M>(h: Html.H<M>, selected: boolean, colour: string | undefined) => {
  if (selected) return Icon(h, "check", 13);
  if (colour === undefined) return null;
  return h.span.class("pick-dot").attrs({ style: `background:${colour}`, "aria-hidden": "true" });
};

const toggleList = <M>(
  h: Html.H<M>,
  options: ReadonlyArray<Option>,
  picked: ReadonlyArray<number>,
  onChange: (picked: ReadonlyArray<number>) => M,
) =>
  h.div.class("chips").children(
    options.map(({ id, name, colour }) => {
      const selected = picked.includes(id);
      const next = selected ? picked.filter((one) => one !== id) : [...picked, id];
      const bg = selected ? (colour ?? "var(--accent-soft)") : undefined;
      return h.button
        .key(`${id}`)
        .class(selected ? "pick-btn picked" : "pick-btn")
        .attrs({
          type: "button",
          "aria-pressed": selected ? "true" : "false",
          style: bg ? `background:${bg}` : undefined,
        })
        .on("click", onChange(next))
        .children(pickMark(h, selected, colour), name);
    }),
  );

/** Picks any number of `options`: toggleable pills for compact lists, or chips with a menu for long ones. */
export const Picks = <M>(
  h: Html.H<M>,
  field: {
    readonly label: string;
    readonly add: string;
    readonly options: ReadonlyArray<Option>;
    readonly picked: ReadonlyArray<number>;
    readonly onChange: (picked: ReadonlyArray<number>) => M;
  },
) => {
  const { label, add, options, picked, onChange } = field;
  if (options.length === 0) {
    return h.fieldset.children(
      h.legend(label),
      h.p.class("state").children("Noch keine Einträge vorhanden."),
    );
  }
  if (options.length <= 16) {
    return h.fieldset.children(h.legend(label), toggleList(h, options, picked, onChange));
  }
  const left = options.filter(({ id }) => !picked.includes(id));
  return h.fieldset.children(
    h.legend(label),
    h.div.class("chips").children(
      options
        .filter(({ id }) => picked.includes(id))
        .map(({ id, name, colour }) =>
          h.span
            .key(`${id}`)
            .class("chip")
            .attr("style", colour && `background:${colour}`)
            .children(
              name,
              h.button
                .attrs({ type: "button", "aria-label": `${name} entfernen` })
                .on("click", onChange(picked.filter((one) => one !== id)))
                .children("×"),
            ),
        ),
      left.length > 0 &&
        h.select
          .class("chip")
          .attr("aria-label", add)
          .value("")
          .on("change", ({ value }) => onChange(value === "" ? picked : [...picked, Number(value)]))
          .children(
            h.option.attr("value", "").children(add),
            left.map(({ id, name }) => h.option.key(`${id}`).attr("value", `${id}`).children(name)),
          ),
    ),
  );
};
