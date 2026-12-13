import type { Curriculum, Data } from "../SchoolData.ts";

/** "Grundschule, Klasse 3 und 4" */
export const nameOf = ({
  track,
  first_grade: first,
  last_grade: last,
}: Pick<typeof Curriculum.Type, "track" | "first_grade" | "last_grade">) => {
  const grades =
    first === last ? `${first}` : `${first} ${last - first === 1 ? "und" : "bis"} ${last}`;
  return `${track}, Klasse ${grades}`;
};

/** Without the noise that adding fractions leaves, such as 0.30000000000000004. */
export const sumOf = (hours: ReadonlyArray<number>) =>
  Math.round(hours.reduce((sum, one) => sum + one, 0) * 100) / 100;

/** The hours per week that all classes together need, of one subject or of all. */
export const neededHours = (
  { classes, curricula }: Pick<typeof Data.Type, "classes" | "curricula">,
  subject?: number,
) =>
  sumOf(
    classes
      .flatMap(({ curriculum }) => curricula.find(({ id }) => id === curriculum)?.subjects ?? [])
      .filter((one) => subject === undefined || one.subject === subject)
      .map(({ hours }) => hours),
  );
