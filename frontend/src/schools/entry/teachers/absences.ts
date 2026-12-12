import type { Term } from "../SchoolData.ts";

const days = ["Mo", "Di", "Mi", "Do", "Fr", "Sa"];

interface Absence {
  readonly weekday: number;
  readonly period: number;
}

/** When a teacher is away, in short: "Mo, Di ab 5. Std., Mi 2., 3. Std." */
export const absencesInShort = (
  absences: ReadonlyArray<Absence>,
  periods: (typeof Term.Type)["periods"],
) =>
  days
    .flatMap((day, index) => {
      const lessons = periods
        .filter(({ weekdays }) => weekdays.includes(index + 1))
        .map(({ number }) => number);
      const away = lessons.filter((lesson) =>
        absences.some(({ weekday, period }) => weekday === index + 1 && period === lesson),
      );
      if (away.length === 0) return [];
      if (away.length === lessons.length) return [day];
      const late = lessons.slice(-away.length);
      return away.length > 1 && late.every((lesson) => away.includes(lesson))
        ? [`${day} ab ${late[0]}. Std.`]
        : [`${day} ${away.map((lesson) => `${lesson}.`).join(", ")} Std.`];
    })
    .join(", ");
