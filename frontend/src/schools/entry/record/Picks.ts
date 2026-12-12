import type { Html } from "@effect/ui/html";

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

/** Picks any number of `options`: the picked ones as chips, the others in a menu. */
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
