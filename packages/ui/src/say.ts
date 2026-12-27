/** What a sentence is about, for the places written as `{{name}}` in it. */
export type Values = Record<string, string | number>;

/** The words a component shows when a page gives it none. An application sets them once, in its language. */
let words = (english: string, values: Values) =>
  english.replace(/\{\{(\w+)\}\}/g, (place, name: string) => String(values[name] ?? place));

export const setWords = (say: typeof words) => {
  words = say;
};

export const say = (english: string, values: Values = {}) => words(english, values);
