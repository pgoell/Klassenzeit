import { Command, UiSchema, type View } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { type Data, GetData } from "../SchoolData.ts";

const AddButton = Html.ref("recordPage.add", "button");
const RowButton = Html.ref("recordPage.row", "button");

const focus = (ref: typeof RowButton) => HtmlCommand.Focus.make({ ref }).pipe(Command.asNoop);

export const RecordPageMessage = UiSchema.TaggedEnum({
  ClickedAdd: {},
  ClickedRow: { id: Schema.Number },
  ChangedWaiting: { waiting: Schema.Boolean },
  ClosedForm: {},
});

type H = Html.H<typeof RecordPageMessage.Type>;
type SchoolData = typeof Data.Type;

/** What a page says about its kind of entry, and how it shows one. */
export interface Words<One> {
  readonly name: string;
  readonly title: string;
  readonly add: string;
  readonly none: string;
  readonly gone: string;
  /** What all of them add up to, in a sentence below the title. */
  readonly summary: (data: SchoolData) => string;
  /** A few more words below the name. */
  readonly note: (one: One, data: SchoolData) => string;
  /** The heads of the columns after the name. */
  readonly columns: (
    h: H,
    data: SchoolData,
  ) => ReadonlyArray<View.Input<typeof RecordPageMessage.Type>>;
  /** What a dark lesson in a small week means, when there is such a column. */
  readonly legend?: string;
  readonly all: (data: SchoolData) => ReadonlyArray<One>;
  /** One cell for each column. */
  readonly cells: (
    h: H,
    one: One,
    data: SchoolData,
  ) => ReadonlyArray<View.Input<typeof RecordPageMessage.Type>>;
  /** What has to be there first. While it is missing there is no list. */
  readonly hint?: (
    h: H,
    data: SchoolData,
    school: number,
  ) => View.Input<typeof RecordPageMessage.Type> | undefined;
}

/** All entries as a table. A click on a row opens its form. */
const list = <One extends { readonly id: number; readonly name: string }>(
  h: H,
  options: {
    readonly words: Words<One>;
    readonly data: SchoolData;
    readonly open: number | "new" | null;
    readonly inert: "" | undefined;
  },
) => {
  const { words, data, open, inert } = options;
  const all = words.all(data);
  if (all.length === 0) return h.p.class("state").children(words.none);
  return h.div(
    h.table
      .class("list records")
      .attr("inert", inert)
      .children(
        h.thead.children(
          h.tr.children(
            h.th.attr("scope", "col").children("Name"),
            words
              .columns(h, data)
              .map((column, index) => h.th.key(`${index}`).attr("scope", "col").children(column)),
          ),
        ),
        h.tbody.children(
          all.map((each) =>
            h.tr
              .key(`${each.id}`)
              .class(each.id === open ? "open" : "")
              .children(
                h.th.attr("scope", "row").children(
                  h.button
                    .ref(RowButton.at(`${each.id}`))
                    .attr("aria-current", each.id === open ? "true" : undefined)
                    .on("click", RecordPageMessage.ClickedRow({ id: each.id }))
                    .children(each.name),
                  h.span.class("note").children(words.note(each, data)),
                ),
                words
                  .cells(h, each, data)
                  .map((cell, index) => h.td.key(`${index}`).children(cell)),
              ),
          ),
        ),
      ),
    words.legend !== undefined &&
      data.term !== null &&
      h.p.class("legend").children(h.i.attr("aria-hidden", "true"), words.legend),
  );
};

/**
 * A page with everything of one kind that a school has entered, and the form for one of them
 * beside the list. While the form waits for the server, nothing else opens.
 */
export const recordPage = <One extends { readonly id: number; readonly name: string }, R>(
  words: Words<One>,
  form: (
    h: H,
    options: {
      readonly key: string;
      readonly school: number;
      readonly data: SchoolData;
      readonly one: One | null;
      readonly onEmit: {
        readonly ChangedWaiting: (event: {
          readonly waiting: boolean;
        }) => typeof RecordPageMessage.Type;
        readonly Closed: () => typeof RecordPageMessage.Type;
      };
    },
  ) => View.Child<typeof RecordPageMessage.Type, R>,
) =>
  Html.component({
    name: words.name,
    props: Schema.Struct({ school: Schema.Number }),
    model: Schema.Struct({
      open: Schema.NullOr(Schema.Union([Schema.Literal("new"), Schema.Number])),
      waiting: Schema.Boolean,
    }),
    message: RecordPageMessage,
    queries: { data: { query: GetData, args: ({ props }) => ({ school: props.school }) } },
    restore: false,
  }).make({
    init: () => ({ open: null, waiting: false }),
    update: {
      ClickedAdd: () => ({ open: "new", waiting: false }),
      ClickedRow: (_, { id }) => ({ open: id, waiting: false }),
      ChangedWaiting: ($, { waiting }) => $.evolve({ waiting }),
      ClosedForm: ($) =>
        $.set({ open: null, waiting: false }).run(
          focus(typeof $.model.open === "number" ? RowButton.at(`${$.model.open}`) : AddButton),
        ),
    },
    view: (h, { open, waiting }) => {
      const { school } = h.props;
      const data = Option.getOrNull(AsyncResult.value(h.queries.data));
      const failed =
        AsyncResult.isFailure(h.queries.data) &&
        h.p.attr("role", "alert").children("Die Daten lassen sich gerade nicht laden.");
      const hint = data === null ? undefined : words.hint?.(h, data, school);
      if (data === null || hint !== undefined) {
        return h.div(
          h.div.class("head").children(h.h1(words.title)),
          failed,
          hint !== undefined && h.p.class("hint").children(hint),
        );
      }
      const all = words.all(data);
      const one = all.find(({ id }) => id === open);
      const isOpen = open === "new" || one !== undefined;
      const inert = waiting && isOpen ? "" : undefined;
      const onEmit = {
        ChangedWaiting: ({ waiting }: { readonly waiting: boolean }) =>
          RecordPageMessage.ChangedWaiting({ waiting }),
        Closed: () => RecordPageMessage.ClosedForm(),
      };
      return h.div(
        h.div
          .class("head")
          .attr("inert", inert)
          .children(
            h.div(
              h.h1(words.title),
              all.length > 0 && h.p.class("state").children(words.summary(data)),
            ),
            h.button
              .ref(AddButton)
              .class("button")
              .on("click", RecordPageMessage.ClickedAdd())
              .children(words.add),
          ),
        failed,
        typeof open === "number" &&
          one === undefined &&
          h.p.attr("role", "alert").children(words.gone),
        h.div
          .class("work")
          .children(
            list(h, { words, data, open, inert }),
            isOpen && form(h, { key: `${open}`, school, data, one: one ?? null, onEmit }),
          ),
      );
    },
  });
