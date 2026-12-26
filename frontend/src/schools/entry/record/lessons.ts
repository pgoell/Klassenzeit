import type { Html } from "@effect/ui/html";
import { type Lesson, type Term, takesPlace } from "../SchoolData.ts";

const days = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"] as const;
export const schoolDays = days.slice(0, 5);

type Lessons = ReadonlyArray<typeof Lesson.Type>;
export type Periods = (typeof Term.Type)["periods"];

const numbersOf = (periods: Periods) => [...new Set(periods.map(({ number }) => number))];

/** The numbers of the lessons on a weekday. */
const lessonsOf = (periods: Periods, weekday: number) =>
  periods.filter(({ weekdays }) => weekdays.includes(weekday)).map(({ number }) => number);

export const includes = (lessons: Lessons, { weekday, period }: typeof Lesson.Type) =>
  lessons.some((one) => one.weekday === weekday && one.period === period);

export const toggled = (lessons: Lessons, lesson: typeof Lesson.Type): Lessons =>
  includes(lessons, lesson)
    ? lessons.filter((one) => !includes([lesson], one))
    : [...lessons, lesson];

/**
 * Toggles every lesson on one weekday at once. When `storedMeansFree` is true, lessons in the list
 * are free; otherwise lessons in the list are unavailable. If any lesson that day is free, the
 * whole day becomes unavailable; otherwise the whole day becomes free.
 */
export const toggledDay = (
  lessons: Lessons,
  periods: Periods,
  weekday: number,
  storedMeansFree: boolean,
): Lessons => {
  const dayLessons = lessonsOf(periods, weekday).map((period) => ({ weekday, period }));
  if (dayLessons.length === 0) return lessons;
  const anyFree = dayLessons.some((one) =>
    storedMeansFree ? includes(lessons, one) : !includes(lessons, one),
  );
  const wantInList = storedMeansFree ? !anyFree : anyFree;
  const rest = lessons.filter((one) => one.weekday !== weekday);
  return wantInList ? [...rest, ...dayLessons] : rest;
};

/** The lessons of the week as fields to tap. Free lessons show a check, unavailable ones a cross. */
export const LessonGrid = <M>(
  h: Html.H<M>,
  options: {
    readonly periods: Periods;
    readonly isFree: (lesson: typeof Lesson.Type) => boolean;
    readonly onToggle: (lesson: typeof Lesson.Type) => M;
    readonly onToggleDay?: (weekday: number) => M;
  },
) =>
  h.div.children(
    h.div
      .class("grid-key")
      .attr("aria-hidden", "true")
      .children(
        h.span.children(h.i.class("free").children("✓"), "Verfügbar"),
        h.span.children(h.i.class("off").children("×"), "Nicht verfügbar"),
      ),
    h.div.class("presence").children(
      h.span(),
      schoolDays.map((day, index) =>
        options.onToggleDay === undefined
          ? h.span.key(day).children(day.slice(0, 2))
          : h.button
              .key(day)
              .class("day-toggle")
              .attrs({
                type: "button",
                "aria-label": `Ganzen ${day} umschalten`,
                title: `Ganzen ${day} umschalten`,
              })
              .on("click", options.onToggleDay(index + 1))
              .children(day.slice(0, 2)),
      ),
      numbersOf(options.periods).flatMap((period) => [
        h.b.key(`${period}`).children(`${period}`),
        ...schoolDays.map((day, index) => {
          const lesson = { weekday: index + 1, period };
          const free = options.isFree(lesson);
          const key = `${period} ${day}`;
          return takesPlace(options.periods, lesson)
            ? h.button
                .key(key)
                .class("cell")
                .attrs({
                  type: "button",
                  "aria-pressed": free ? "true" : "false",
                  "aria-label": `${day}, ${period}. Stunde verfügbar`,
                })
                .on("click", options.onToggle(lesson))
                .children(free ? "✓" : "×")
            : h.span.key(key);
        }),
      ]),
    ),
  );

/** Lessons of a week in short: "Mo, Di ab 5. Std., Mi 2., 3. Std." */
export const lessonsInShort = (picked: Lessons, periods: Periods) =>
  days
    .flatMap((day, index) => {
      const short = day.slice(0, 2);
      const lessons = lessonsOf(periods, index + 1);
      const here = lessons.filter((period) => includes(picked, { weekday: index + 1, period }));
      if (here.length === 0) return [];
      if (here.length === lessons.length) return [short];
      const late = lessons.slice(-here.length);
      return here.length > 1 && late.every((lesson) => here.includes(lesson))
        ? [`${short} ab ${late[0]}. Std.`]
        : [`${short} ${here.map((lesson) => `${lesson}.`).join(", ")} Std.`];
    })
    .join(", ");

/** The heads of the days above a column of weeks. */
export const WeekHead = <M>(h: Html.H<M>, label: string) =>
  h.span.class("mini-week").children(
    h.span.class("hidden").children(label),
    schoolDays.map((day) => h.span.key(day).attr("aria-hidden", "true").children(day.slice(0, 2))),
  );

/**
 * A week as small as a thumbnail, tinted where a lesson is taken away and empty where there is
 * none, so that a row is the same lesson on every day. `text` says the same.
 */
export const Week = <M>(
  h: Html.H<M>,
  options: {
    readonly periods: Periods;
    readonly isFree: (lesson: typeof Lesson.Type) => boolean;
    readonly text: string;
  },
) => {
  const { periods, isFree, text } = options;
  const look = (lesson: typeof Lesson.Type) => {
    if (!takesPlace(periods, lesson)) return "none";
    return isFree(lesson) ? "" : "taken";
  };
  return h.span.class("mini-week").children(
    h.span.class("hidden").children(text),
    schoolDays.map((day, index) =>
      h.span
        .key(day)
        .attr("aria-hidden", "true")
        .children(
          numbersOf(periods).map((period) =>
            h.i.key(`${period}`).class(look({ weekday: index + 1, period })),
          ),
        ),
    ),
  );
};
