import { Command, UiSchema, type View } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Icon } from "../../../pages/frame/Icons.ts";
import { colourStyle } from "../../colours/colours.ts";
import { type Data, GetData } from "../SchoolData.ts";

const AddButton = Html.ref("recordPage.add", "button");
const RowButton = Html.ref("recordPage.row", "button");

const focus = (ref: typeof RowButton) => HtmlCommand.Focus.make({ ref }).pipe(Command.asNoop);

export const RecordPageMessage = UiSchema.TaggedEnum({
  ClickedAdd: {},
  ClickedRow: { id: Schema.Number },
  UpdatedQuery: { value: Schema.String },
  ClickedClearQuery: {},
  ChangedWaiting: { waiting: Schema.Boolean },
  SavedAndNextForm: {},
  ClosedForm: {},
});

type H = Html.H<typeof RecordPageMessage.Type>;
type SchoolData = typeof Data.Type;

/** What a page says about its kind of entry, and how it shows one. */
export interface Words<One, A = never> {
  readonly name: string;
  readonly title: string;
  readonly add: string;
  readonly none: string;
  readonly gone: string;
  /** What all of them add up to, in a sentence below the title. */
  readonly summary: (data: SchoolData) => string;
  /** A few more words below the name. */
  readonly note: (one: One, data: SchoolData) => string;
  /** Optional hex colour for the name badge in the first column. */
  readonly colour?: (one: One, data: SchoolData) => string | null;
  /** Optional control placed beside the primary add button in the page header. */
  readonly headAction?: (
    h: H,
    data: SchoolData,
    school: number,
  ) => View.Child<typeof RecordPageMessage.Type, A>;
  /** Extra text matched by the live filter beside name and note. */
  readonly search?: (one: One, data: SchoolData) => string;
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

const matchesQuery = <One extends { readonly name: string }, A>(
  words: Words<One, A>,
  one: One,
  data: SchoolData,
  needle: string,
) => {
  if (needle === "") return true;
  const hay = `${one.name} ${words.note(one, data)} ${words.search?.(one, data) ?? ""}`;
  return hay.toLowerCase().includes(needle);
};

const searchBar = (h: H, title: string, query: string, shown: number, total: number) =>
  (total >= 6 || query !== "") &&
  h.div.class("search-bar").children(
    h.span.class("search-icon").children(Icon(h, "search", 15)),
    h.input
      .attrs({
        type: "search",
        placeholder: "Suchen…",
        "aria-label": `${title} durchsuchen`,
      })
      .value(query)
      .on("input", ({ value }) => RecordPageMessage.UpdatedQuery({ value })),
    query !== "" && h.span.class("search-meta").children(`${shown} von ${total}`),
    query !== "" &&
      h.button
        .class("plain")
        .attr("type", "button")
        .on("click", RecordPageMessage.ClickedClearQuery())
        .children("Zurücksetzen"),
  );

const addedBanner = (h: H, added: number) =>
  added > 0 &&
  h.p
    .class("status-banner toast-gap")
    .attr("role", "status")
    .children(
      Icon(h, "check", 15),
      added === 1
        ? "Gespeichert — direkt den nächsten Eintrag eingeben."
        : `${added} Einträge gespeichert — direkt weitermachen.`,
    );

const keyOf = (open: number | "new" | null, draft: number) => {
  if (open !== "new") return `${open}`;
  return draft === 0 ? "new" : `new-${draft}`;
};

/** All entries as a table. A click on a row opens its form. */
const list = <One extends { readonly id: number; readonly name: string }, A>(
  h: H,
  options: {
    readonly words: Words<One, A>;
    readonly data: SchoolData;
    readonly open: number | "new" | null;
    readonly query: string;
    readonly inert: "" | undefined;
  },
) => {
  const { words, data, open, query, inert } = options;
  const all = words.all(data);
  if (all.length === 0) {
    return h.div.class("empty-card").children(h.p.class("state").children(words.none));
  }
  const visible = all.filter((one) => matchesQuery(words, one, data, query.trim().toLowerCase()));
  return h.div
    .class("list-stack")
    .attr("inert", inert)
    .children(
      searchBar(h, words.title, query, visible.length, all.length),
      visible.length === 0
        ? h.div
            .class("empty-card")
            .children(
              h.p.class("state").children(`Keine Treffer für „${query.trim()}“.`),
              h.button
                .class("button quiet")
                .attr("type", "button")
                .on("click", RecordPageMessage.ClickedClearQuery())
                .children("Suche zurücksetzen"),
            )
        : h.div.class("table-card").children(
            h.table.class("list records").children(
              h.thead.children(
                h.tr.children(
                  h.th.attr("scope", "col").children("Name"),
                  words
                    .columns(h, data)
                    .map((column, index) =>
                      h.th.key(`${index}`).attr("scope", "col").children(column),
                    ),
                ),
              ),
              h.tbody.children(
                visible.map((each) => {
                  const colour = words.colour?.(each, data) ?? null;
                  return h.tr
                    .key(`${each.id}`)
                    .class(each.id === open ? "open" : "")
                    .children(
                      h.th.attr("scope", "row").children(
                        h.button
                          .ref(RowButton.at(`${each.id}`))
                          .attr("aria-current", each.id === open ? "true" : undefined)
                          .on("click", RecordPageMessage.ClickedRow({ id: each.id }))
                          .children(
                            colour === null
                              ? each.name
                              : h.span
                                  .class("subject")
                                  .attr("style", colourStyle(colour))
                                  .children(each.name),
                          ),
                        h.span.class("note").children(words.note(each, data)),
                      ),
                      words
                        .cells(h, each, data)
                        .map((cell, index) => h.td.key(`${index}`).children(cell)),
                    );
                }),
              ),
            ),
            words.legend !== undefined &&
              data.term !== null &&
              h.div
                .class("table-foot")
                .children(
                  h.p.class("legend").children(h.i.attr("aria-hidden", "true"), words.legend),
                ),
          ),
    );
};

/**
 * A page with everything of one kind that a school has entered, and the form for one of them
 * beside the list. While the form waits for the server, nothing else opens.
 */
export const recordPage = <
  One extends { readonly id: number; readonly name: string },
  R,
  A = never,
>(
  words: Words<One, A>,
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
        readonly SavedAndNext: () => typeof RecordPageMessage.Type;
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
      draft: Schema.Number,
      added: Schema.Number,
      query: Schema.String,
    }),
    message: RecordPageMessage,
    queries: { data: { query: GetData, args: ({ props }) => ({ school: props.school }) } },
    restore: false,
  }).make({
    init: () => ({ open: null, waiting: false, draft: 0, added: 0, query: "" }),
    update: {
      ClickedAdd: ($) => $.evolve({ open: "new", waiting: false, draft: 0, added: 0 }),
      ClickedRow: ($, { id }) => $.evolve({ open: id, waiting: false, added: 0 }),
      UpdatedQuery: ($, { value }) => $.evolve({ query: value }),
      ClickedClearQuery: ($) => $.evolve({ query: "" }),
      ChangedWaiting: ($, { waiting }) => $.evolve({ waiting }),
      SavedAndNextForm: ($) =>
        $.evolve({
          open: "new",
          waiting: false,
          draft: (n) => n + 1,
          added: (n) => n + 1,
        }),
      ClosedForm: ($) =>
        $.evolve({ open: null, waiting: false, added: 0 }).run(
          focus(typeof $.model.open === "number" ? RowButton.at(`${$.model.open}`) : AddButton),
        ),
    },
    view: (h, { open, waiting, draft, added, query }) => {
      const { school } = h.props;
      const data = Option.getOrNull(AsyncResult.value(h.queries.data));
      const failed =
        AsyncResult.isFailure(h.queries.data) &&
        h.p.attr("role", "alert").children("Die Daten lassen sich gerade nicht laden.");
      const hint = data === null ? undefined : words.hint?.(h, data, school);
      if (data === null || hint !== undefined) {
        return h.div(
          h.div.class("head").children(h.div.class("head-title").children(h.h1(words.title))),
          failed,
          hint !== undefined && h.div.class("hint-card").children(h.p(hint)),
        );
      }
      const all = words.all(data);
      const one = all.find(({ id }) => id === open);
      const isOpen = open === "new" || one !== undefined;
      const inert = waiting && isOpen ? "" : undefined;
      const onEmit = {
        ChangedWaiting: ({ waiting }: { readonly waiting: boolean }) =>
          RecordPageMessage.ChangedWaiting({ waiting }),
        SavedAndNext: () => RecordPageMessage.SavedAndNextForm(),
        Closed: () => RecordPageMessage.ClosedForm(),
      };
      return h.div(
        h.div
          .class("head")
          .attr("inert", inert)
          .children(
            h.div
              .class("head-title")
              .children(
                h.h1(words.title),
                all.length > 0 && h.p.class("state").children(words.summary(data)),
              ),
            h.div.class("head-actions").children(
              words.headAction?.(h, data, school),
              h.button
                .ref(AddButton)
                .class("button")
                .on("click", RecordPageMessage.ClickedAdd())
                .children(Icon(h, "plus", 15), words.add),
            ),
          ),
        failed,
        addedBanner(h, added),
        typeof open === "number" &&
          one === undefined &&
          h.p.attr("role", "alert").children(words.gone),
        h.div
          .class("work")
          .children(
            list(h, { words, data, open, query, inert }),
            isOpen && form(h, { key: keyOf(open, draft), school, data, one: one ?? null, onEmit }),
          ),
      );
    },
  });
