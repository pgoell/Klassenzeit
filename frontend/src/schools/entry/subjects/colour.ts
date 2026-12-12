const colours = {
  Deutsch: "#ffcf5a",
  Mathe: "#8fc4fa",
  Englisch: "#f9aea2",
  Französisch: "#c6b8f5",
  Physik: "#7edadb",
  Biologie: "#9bdc8c",
  Geschichte: "#deba90",
  Erdkunde: "#ccd47c",
  Sport: "#ffaf66",
  Kunst: "#f7a6d0",
  Musik: "#dba9ec",
  Religion: "#b7c8d8",
  Klassenrat: "#e5e3dc",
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
