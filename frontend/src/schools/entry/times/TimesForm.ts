import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { Icon } from "../../../pages/frame/Icons.ts";
import { DataTag, Lesson, SchoolData, Term, takesPlace } from "../SchoolData.ts";
import { after, suggestion } from "./suggestion.ts";

export const weekdays = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag"] as const;

const End = Schema.Literals(["starts", "ends"]);

export const TimesFormMessage = UiSchema.TaggedEnum({
  UpdatedTerm: { end: End, value: Schema.String },
  UpdatedPeriod: { index: Schema.Number, end: End, value: Schema.String },
  ToggledWeekday: { index: Schema.Number, weekday: Schema.Number },
  ToggledDay: { weekday: Schema.Number },
  ClickedAdd: {},
  ClickedRemove: {},
  SubmittedForm: {},
  SucceededSaveTerm: {},
  FailedSaveTerm: { reason: Schema.String },
});

export class SaveTerm extends Command.Service<SaveTerm>()("schools/SaveTerm", {
  args: { school: Schema.Number, term: Term },
  success: TimesFormMessage,
  mode: "queue",
  invalidates: () => [DataTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const data = yield* SchoolData;
      return ({ school, term }) =>
        data.setTerm(school, term).pipe(
          Effect.match({
            onSuccess: () => TimesFormMessage.SucceededSaveTerm(),
            onFailure: ({ reason }) => TimesFormMessage.FailedSaveTerm({ reason }),
          }),
        );
    }),
  );
}

type Lessons = typeof Term.Type;

const termOf = ({
  model,
  props,
}: {
  readonly model: { readonly draft: Lessons | null; readonly suggested: Lessons };
  readonly props: { readonly stored: Lessons | null };
}) => model.draft ?? props.stored ?? model.suggested;

const changed = (
  term: Lessons,
  index: number,
  change: (period: Lessons["periods"][number]) => Lessons["periods"][number],
): Lessons => ({
  ...term,
  periods: term.periods.map((period, at) => (at === index ? change(period) : period)),
});

/**
 * The dates of the half-year and the times of its lessons, all saved together. Until someone
 * changes something it shows what the server has, also when that comes in later.
 */
export const TimesFormNoDeps = Html.component({
  name: "TimesForm",
  props: Schema.Struct({
    school: Schema.Number,
    stored: Schema.NullOr(Term),
    /** Lessons in which a teacher is away or that a room is limited to. */
    entered: Schema.Array(Lesson),
  }),
  model: Schema.Struct({
    draft: Schema.NullOr(Term),
    suggested: Term,
    state: Schema.Literals(["untouched", "edited", "saving", "saved"]),
    error: Schema.String,
  }),
  message: TimesFormMessage,
  restore: false,
}).make({
  init: () => ({ draft: null, suggested: suggestion(new Date()), state: "untouched", error: "" }),
  update: {
    UpdatedTerm: ($, { end, value }) =>
      $.evolve({ state: "edited", draft: { ...termOf($), [end]: value } }),
    UpdatedPeriod: ($, { index, end, value }) =>
      $.evolve({
        state: "edited",
        draft: changed(termOf($), index, (period) => ({ ...period, [end]: value })),
      }),
    ToggledWeekday: ($, { index, weekday }) =>
      $.evolve({
        state: "edited",
        draft: changed(termOf($), index, (period) => ({
          ...period,
          weekdays: period.weekdays.includes(weekday)
            ? period.weekdays.filter((day) => day !== weekday)
            : [...period.weekdays, weekday].sort(),
        })),
      }),
    ToggledDay: ($, { weekday }) => {
      const term = termOf($);
      const anyActive = term.periods.some(({ weekdays }) => weekdays.includes(weekday));
      return $.evolve({
        state: "edited",
        draft: {
          ...term,
          periods: term.periods.map((period) => ({
            ...period,
            weekdays: anyActive
              ? period.weekdays.filter((day) => day !== weekday)
              : period.weekdays.includes(weekday)
                ? period.weekdays
                : [...period.weekdays, weekday].sort(),
          })),
        },
      });
    },
    ClickedAdd: ($) => {
      const term = termOf($);
      const last = term.periods.at(-1);
      const next = {
        number: (last?.number ?? 0) + 1,
        weekdays: [1, 2, 3, 4, 5],
        ...after(last?.ends ?? "08:00"),
      };
      return $.evolve({ state: "edited", draft: { ...term, periods: [...term.periods, next] } });
    },
    ClickedRemove: ($) => {
      const term = termOf($);
      return $.evolve({
        state: "edited",
        draft: { ...term, periods: term.periods.slice(0, -1) },
      });
    },
    SubmittedForm: ($) => {
      if ($.model.state === "saving") return $.model;
      const term = termOf($);
      return $.evolve({ state: "saving", draft: term, error: "" }).run(
        SaveTerm.make({
          school: $.props.school,
          term: { ...term, periods: term.periods.filter(({ weekdays }) => weekdays.length > 0) },
        }),
      );
    },
    SucceededSaveTerm: ($) =>
      $.evolve({ state: (state) => (state === "saving" ? "saved" : state) }),
    FailedSaveTerm: ($, { reason }) => $.evolve({ state: "edited", error: reason }),
  },
  view: (h, model) => {
    const { state, error } = model;
    const { stored } = h.props;
    const term = termOf({ model, props: h.props });
    const forgets = h.props.entered.some((lesson) => !takesPlace(term.periods, lesson));
    const time = (
      label: string,
      value: string,
      onInput: (value: string) => typeof TimesFormMessage.Type,
    ) =>
      h.input
        .attrs({ type: "time", "aria-label": label })
        .value(value)
        .on("input", ({ value }) => onInput(value));
    const saved = state === "saved" || (state === "untouched" && stored !== null);
    return h.form
      .class("times")
      .attr("novalidate", "")
      .on("submit", TimesFormMessage.SubmittedForm())
      .children(
        state === "untouched" &&
          stored === null &&
          h.p
            .class("warn-banner")
            .children(
              "Das ist ein Vorschlag. Passen Sie ihn an Ihre Schule an und speichern Sie ihn.",
            ),
        h.section.class("times-card").children(
          h.h2("Halbjahr"),
          h.div.class("pair").children(
            (["starts", "ends"] as const).map((end) =>
              h.label.key(end).children(
                end === "starts" ? "Das Halbjahr beginnt am" : "und endet am",
                h.input
                  .attr("type", "date")
                  .value(term[end])
                  .on("input", ({ value }) => TimesFormMessage.UpdatedTerm({ end, value })),
              ),
            ),
          ),
        ),
        h.section.class("times-card").children(
          h.h2("Unterrichtsstunden"),
          h.p
            .class("state")
            .children("Findet eine Stunde an einem Tag nicht statt? Dann tippen Sie auf ihr Feld."),
          h.div
            .class("grid-key")
            .attr("aria-hidden", "true")
            .children(
              h.span.children(h.i.class("free").children("✓"), "Findet statt"),
              h.span.children(h.i.class("off").children("×"), "Entfällt"),
            ),
          h.div.class("grid").children(
            h.div.class("row names").children(
              h.span.attr("aria-hidden", "true").children("Std."),
              h.span.attr("aria-hidden", "true").children("Beginn"),
              h.span.attr("aria-hidden", "true").children("Ende"),
              weekdays.map((day, at) =>
                h.button
                  .key(day)
                  .class("day day-toggle")
                  .attrs({
                    type: "button",
                    "aria-label": `Ganzen ${day} umschalten`,
                    title: `Ganzen ${day} umschalten`,
                  })
                  .on("click", TimesFormMessage.ToggledDay({ weekday: at + 1 }))
                  .children(day.slice(0, 2)),
              ),
            ),
            term.periods.map((period, index) =>
              h.div
                .key(`${index}`)
                .class("row")
                .attrs({ role: "group", "aria-label": `${period.number}. Stunde` })
                .children(
                  h.b(`${period.number}`),
                  time(`Beginn der ${period.number}. Stunde`, period.starts, (value) =>
                    TimesFormMessage.UpdatedPeriod({ index, end: "starts", value }),
                  ),
                  time(`Ende der ${period.number}. Stunde`, period.ends, (value) =>
                    TimesFormMessage.UpdatedPeriod({ index, end: "ends", value }),
                  ),
                  weekdays.map((day, at) => {
                    const active = period.weekdays.includes(at + 1);
                    return h.button
                      .key(day)
                      .class("cell")
                      .attrs({
                        type: "button",
                        "data-day": day.slice(0, 2),
                        "aria-pressed": active ? "true" : "false",
                        "aria-label": `${day}, ${period.number}. Stunde findet statt`,
                      })
                      .on("click", TimesFormMessage.ToggledWeekday({ index, weekday: at + 1 }))
                      .children(active ? "✓" : "×");
                  }),
                ),
            ),
          ),
          h.div.class("more").children(
            h.button
              .class("button quiet")
              .attr("type", "button")
              .on("click", TimesFormMessage.ClickedAdd())
              .children(Icon(h, "plus", 15), "Stunde hinzufügen"),
            term.periods.length > 1 &&
              h.button
                .class("plain danger-link")
                .attr("type", "button")
                .on("click", TimesFormMessage.ClickedRemove())
                .children("Letzte Stunde entfernen"),
          ),
        ),
        forgets &&
          h.p
            .class("warn-banner")
            .attr("role", "status")
            .children(
              "In einer Stunde, die es dann nicht mehr gibt, ist eine Lehrkraft nicht da oder ein Raum verfügbar. Wenn Sie speichern, geht dieser Eintrag verloren.",
            ),
        error !== "" && h.p.attr("role", "alert").children(error),
        h.div.class("times-foot").children(
          h.button
            .class("button")
            .attr("type", "submit")
            .disabled(state === "saving")
            .children("Speichern"),
          h.p
            .class(saved ? "saved-badge" : "state")
            .attr("role", "status")
            .children(saved ? Icon(h, "check", 15) : null, saved ? "Gespeichert" : ""),
        ),
      );
  },
});

export const TimesForm = TimesFormNoDeps.pipe(
  Component.provide(SaveTerm.layer.pipe(Layer.provide(SchoolData.layerHttp))),
);
