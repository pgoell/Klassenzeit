import { Command, Component, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Layer, Schema } from "effect";
import { DataTag, SchoolData, Term } from "../SchoolData.ts";
import { after, suggestion } from "./suggestion.ts";

export const weekdays = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag"] as const;

const End = Schema.Literals(["starts", "ends"]);

export const TimesFormMessage = UiSchema.TaggedEnum({
  UpdatedTerm: { end: End, value: Schema.String },
  UpdatedPeriod: { index: Schema.Number, end: End, value: Schema.String },
  ToggledWeekday: { index: Schema.Number, weekday: Schema.Number },
  ClickedAdd: {},
  ClickedRemove: {},
  SubmittedForm: {},
  SucceededSaveTerm: {},
  FailedSaveTerm: { reason: Schema.String },
});

export class SaveTerm extends Command.Service<SaveTerm>()("schools/SaveTerm", {
  args: { school: Schema.Number, term: Term },
  success: TimesFormMessage,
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

/** The dates of the half-year and the times of its lessons, all saved together. */
export const TimesFormNoDeps = Html.component({
  name: "TimesForm",
  props: Schema.Struct({ school: Schema.Number, initial: Schema.NullOr(Term) }),
  model: Schema.Struct({
    term: Term,
    state: Schema.Literals(["suggested", "edited", "saving", "saved"]),
    error: Schema.String,
  }),
  message: TimesFormMessage,
  restore: false,
}).make({
  init: ($) => ({
    term: $.props.initial ?? suggestion(new Date()),
    state: $.props.initial === null ? "suggested" : "saved",
    error: "",
  }),
  update: {
    UpdatedTerm: ($, { end, value }) =>
      $.evolve({ state: "edited", term: (term) => ({ ...term, [end]: value }) }),
    UpdatedPeriod: ($, { index, end, value }) =>
      $.evolve({
        state: "edited",
        term: (term) => ({
          ...term,
          periods: term.periods.map((period, at) =>
            at === index ? { ...period, [end]: value } : period,
          ),
        }),
      }),
    ToggledWeekday: ($, { index, weekday }) =>
      $.evolve({
        state: "edited",
        term: (term) => ({
          ...term,
          periods: term.periods.map((period, at) =>
            at === index
              ? {
                  ...period,
                  weekdays: period.weekdays.includes(weekday)
                    ? period.weekdays.filter((day) => day !== weekday)
                    : [...period.weekdays, weekday].sort(),
                }
              : period,
          ),
        }),
      }),
    ClickedAdd: ($) =>
      $.evolve({
        state: "edited",
        term: (term) => {
          const last = term.periods.at(-1);
          const next = {
            number: (last?.number ?? 0) + 1,
            weekdays: [1, 2, 3, 4, 5],
            ...after(last?.ends ?? "08:00"),
          };
          return { ...term, periods: [...term.periods, next] };
        },
      }),
    ClickedRemove: ($) =>
      $.evolve({
        state: "edited",
        term: (term) => ({ ...term, periods: term.periods.slice(0, -1) }),
      }),
    SubmittedForm: ($) =>
      $.model.state === "saving"
        ? $.model
        : $.evolve({ state: "saving", error: "" }).run(
            SaveTerm.make({
              school: $.props.school,
              term: {
                ...$.model.term,
                periods: $.model.term.periods.filter(({ weekdays }) => weekdays.length > 0),
              },
            }),
          ),
    SucceededSaveTerm: ($) =>
      $.evolve({ state: (state) => (state === "saving" ? "saved" : state) }),
    FailedSaveTerm: ($, { reason }) => $.evolve({ state: "edited", error: reason }),
  },
  view: (h, { term, state, error }) => {
    const time = (
      label: string,
      value: string,
      onInput: (value: string) => typeof TimesFormMessage.Type,
    ) =>
      h.input
        .attrs({ type: "time", "aria-label": label })
        .value(value)
        .on("input", ({ value }) => onInput(value));
    return h.form
      .class("times")
      .attr("novalidate", "")
      .on("submit", TimesFormMessage.SubmittedForm())
      .children(
        state === "suggested" &&
          h.p
            .class("state")
            .children(
              "Das ist ein Vorschlag. Passen Sie ihn an Ihre Schule an und speichern Sie ihn.",
            ),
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
        h.p
          .class("state")
          .children("Findet eine Stunde an einem Tag nicht statt? Dann tippen Sie auf ihr Feld."),
        h.div.class("grid").children(
          h.div
            .class("row names")
            .attr("aria-hidden", "true")
            .children(
              h.span("Std."),
              h.span("Beginn"),
              h.span("Ende"),
              weekdays.map((day) => h.span.key(day).class("day").children(day.slice(0, 2))),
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
                weekdays.map((day, at) =>
                  h.button
                    .key(day)
                    .class("cell")
                    .attrs({
                      type: "button",
                      "data-day": day.slice(0, 2),
                      "aria-pressed": period.weekdays.includes(at + 1) ? "true" : "false",
                      "aria-label": `${day}, ${period.number}. Stunde findet statt`,
                    })
                    .on("click", TimesFormMessage.ToggledWeekday({ index, weekday: at + 1 }))
                    .children(period.weekdays.includes(at + 1) ? "" : "×"),
                ),
              ),
          ),
        ),
        h.div
          .class("more")
          .children(
            h.button
              .class("button quiet")
              .attr("type", "button")
              .on("click", TimesFormMessage.ClickedAdd())
              .children("Stunde hinzufügen"),
            term.periods.length > 1 &&
              h.button
                .class("plain")
                .attr("type", "button")
                .on("click", TimesFormMessage.ClickedRemove())
                .children("Letzte Stunde entfernen"),
          ),
        error !== "" && h.p.attr("role", "alert").children(error),
        h.div.class("end").children(
          h.button
            .class("button")
            .attr("type", "submit")
            .disabled(state === "saving")
            .children("Speichern"),
          h.p
            .class("state")
            .attr("role", "status")
            .children(state === "saved" ? "Gespeichert" : ""),
        ),
      );
  },
});

export const TimesForm = TimesFormNoDeps.pipe(
  Component.provide(SaveTerm.layer.pipe(Layer.provide(SchoolData.layerHttp))),
);
