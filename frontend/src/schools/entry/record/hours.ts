/** "13,5" as Germans write it, or nothing when it is no number of hours. */
export const hoursOf = (typed: string) => {
  const text = typed.trim().replace(",", ".");
  return /^\d{1,2}(\.\d{1,2})?$/.test(text) ? Number(text) : undefined;
};

export const hoursInGerman = (hours: number) => `${hours}`.replace(".", ",");
