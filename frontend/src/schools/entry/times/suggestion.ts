import type { Term } from "../SchoolData.ts";

const lessons = [
  ["08:00", "08:45"],
  ["08:45", "09:30"],
  ["09:50", "10:35"],
  ["10:35", "11:20"],
  ["11:40", "12:25"],
  ["12:25", "13:10"],
] as const;

/** The half-year that runs today, with six lessons a day as many schools have them. */
export const suggestion = (today: Date): typeof Term.Type => {
  const month = today.getMonth() + 1;
  const year = today.getFullYear();
  const first = month === 1 ? year - 1 : year;
  return {
    ...(month >= 2 && month <= 7
      ? { starts: `${year}-02-01`, ends: `${year}-07-31` }
      : { starts: `${first}-08-01`, ends: `${first + 1}-01-31` }),
    periods: lessons.map(([starts, ends], index) => ({
      number: index + 1,
      starts,
      ends,
      weekdays: [1, 2, 3, 4, 5],
    })),
  };
};

/** 45 minutes, right after the lesson that ends then. */
export const after = (ends: string) => {
  const [hour = 8, minute = 0] = ends.split(":").map(Number);
  const late = Math.min(hour * 60 + minute + 45, 23 * 60 + 59);
  const two = (part: number) => `${part}`.padStart(2, "0");
  return { starts: ends, ends: `${two(Math.floor(late / 60))}:${two(late % 60)}` };
};
