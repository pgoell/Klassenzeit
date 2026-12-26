const colours = {
  Deutsch: "#fce7b2",
  Mathe: "#d3e7fc",
  Englisch: "#fad8d0",
  Französisch: "#e4dcfa",
  Physik: "#cbeceb",
  Biologie: "#d6eed1",
  Geschichte: "#eedec7",
  Erdkunde: "#e4ebc1",
  Sport: "#fddcc0",
  Kunst: "#f9d6e8",
  Musik: "#eed5f5",
  Religion: "#d9e4ee",
  Klassenrat: "#eae7df",
};

/**
 * The colour of a subject wherever it shows. "Mathematik" and "Ev. Religion" take the one of
 * the subject in their name. Any other name always gets the same one of these.
 */
export const colourOf = (subject: string): string => {
  const known = Object.entries(colours).find(([name]) => subject.includes(name));
  if (known !== undefined) return known[1];
  const all = Object.values(colours);
  const sum = [...subject].reduce((sum, letter) => sum * 31 + (letter.codePointAt(0) ?? 0), 7);
  return all[sum % all.length] ?? colours.Klassenrat;
};
