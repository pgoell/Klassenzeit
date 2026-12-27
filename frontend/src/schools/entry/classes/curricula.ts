import type { Class, Curriculum, Data } from "../SchoolData.ts";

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

const effectiveHours = (
  one: Pick<typeof Class.Type, "curriculum" | "subjects">,
  curricula: ReadonlyArray<typeof Curriculum.Type>,
) => {
  const hours = new Map(
    (curricula.find(({ id }) => id === one.curriculum)?.subjects ?? []).map(
      ({ subject, hours }) => [subject, hours],
    ),
  );
  for (const { subject, hours: override } of one.subjects) hours.set(subject, override);
  return hours;
};

/** What a class has per week: its Stundentafel with any class-specific overrides applied. */
export const subjectsOf = (
  one: Pick<typeof Class.Type, "curriculum" | "subjects">,
  { curricula, subjects }: Pick<typeof Data.Type, "curricula" | "subjects">,
) => {
  const hours = effectiveHours(one, curricula);
  return subjects
    .map(({ id, name }) => ({ subject: id, name, hours: hours.get(id) ?? 0 }))
    .filter(({ hours }) => hours > 0);
};

/** The hours per week that all classes together need, of one subject or of all. */
export const neededHours = (
  { classes, curricula }: Pick<typeof Data.Type, "classes" | "curricula">,
  subject?: number,
) =>
  sumOf(
    classes.flatMap((one) => {
      const hours = effectiveHours(one, curricula);
      if (subject !== undefined) return [hours.get(subject) ?? 0];
      return [...hours.values()].filter((value) => value > 0);
    }),
  );
