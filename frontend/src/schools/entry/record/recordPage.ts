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
  /** The heads of the columns after the name. */
  readonly columns: ReadonlyArray<string>;
  readonly all: (data: SchoolData) => ReadonlyArray<One>;
  /** One cell for each column. */
  readonly cells: (
    h: H,
    one: One,
    data: SchoolData,
  ) => ReadonlyArray<View.Input<typeof RecordPageMessage.Type>>;
  /** What has to be there first, or anything else to know before adding one. */
  readonly hint?: (h: H, data: SchoolData, school: number) => Hint | undefined;
}

interface Hint {
  readonly text: View.Input<typeof RecordPageMessage.Type>;
  readonly blocks: boolean;
}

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
      if (data === null) return h.div(h.div.class("head").children(h.h1(words.title)), failed);
      const all = words.all(data);
      const one = all.find(({ id }) => id === open);
      const hint = words.hint?.(h, data, school);
      const blocked = hint?.blocks === true;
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
            h.h1(words.title),
            h.span.class("count").children(`${all.length}`),
            !blocked &&
              h.button
                .ref(AddButton)
                .class("button")
                .on("click", RecordPageMessage.ClickedAdd())
                .children(words.add),
          ),
        failed,
        hint !== undefined && h.p.class("hint").children(hint.text),
        typeof open === "number" &&
          one === undefined &&
          h.p.attr("role", "alert").children(words.gone),
        !blocked &&
          h.div.class("work").children(
            all.length === 0
              ? h.p.class("state").children(words.none)
              : h.table
                  .class("list records")
                  .attr("inert", inert)
                  .children(
                    h.thead.children(
                      h.tr.children(
                        h.th.attr("scope", "col").children("Name"),
                        words.columns.map((column) =>
                          h.th.key(column).attr("scope", "col").children(column),
                        ),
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
                            ),
                            words
                              .cells(h, each, data)
                              .map((cell, index) => h.td.key(`${index}`).children(cell)),
                          ),
                      ),
                    ),
                  ),
            isOpen && form(h, { key: `${open}`, school, data, one: one ?? null, onEmit }),
          ),
      );
    },
  });
