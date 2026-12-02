/*
 * The plural of a portion's or a counted basis's name (the owner's decision
 * at the design gate, T1.6, 2 Dec 2026): "2 slices", not "2 slice". The
 * plural is stored with the name and the member can correct it; `pluralOf()`
 * is only the guess the food editor starts with, and what a food saved before
 * plurals existed is read with. English only (feature spec, Decisions).
 */

/** Words whose plural no ending rule gives. Lower case. */
const IRREGULAR: Record<string, string> = {
  half: "halves",
  knife: "knives",
  leaf: "leaves",
  loaf: "loaves",
  potato: "potatoes",
  tomato: "tomatoes",
  mango: "mangoes",
  child: "children",
  person: "people",
  foot: "feet",
  tooth: "teeth",
  mouse: "mice",
};

function pluralWord(word: string): string {
  const lower = word.toLowerCase();
  const irregular = IRREGULAR[lower];
  if (irregular !== undefined) {
    // Keep a capital the member typed on the first letter.
    return word[0] === lower[0] ? irregular : irregular[0]?.toUpperCase() + irregular.slice(1);
  }
  if (!/[a-z]$/i.test(word)) return word;
  if (/(s|x|z|ch|sh)$/i.test(word)) return `${word}es`;
  if (/[^aeiou]y$/i.test(word)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

/**
 * A guess at a name's plural: the last word of what comes before " of ", a
 * bracket or a comma takes the ending, so "slice of bread" is "slices of
 * bread" and "cup (chopped)" is "cups (chopped)". Empty stays empty.
 */
export function pluralOf(name: string): string {
  const trimmed = name.trim();
  if (trimmed === "") return "";
  const split = trimmed.search(/ of |\s*\(|,/i);
  const head = split === -1 ? trimmed : trimmed.slice(0, split);
  const tail = split === -1 ? "" : trimmed.slice(split);
  const match = /^(.*?)(\S+)$/.exec(head);
  if (match === null) return trimmed;
  return `${match[1]}${pluralWord(match[2] ?? "")}${tail}`;
}

/**
 * The name an amount is counted in: the singular for one or less ("½ slice",
 * "1 slice"), the plural for more ("1.5 slices"). A plural left empty falls
 * back to the guess.
 */
export function countedName(quantity: number, named: { name: string; plural: string }): string {
  if (quantity <= 1) return named.name;
  return named.plural.trim() !== "" ? named.plural : pluralOf(named.name);
}
