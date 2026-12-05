// macOS-style substitutions, made as each character is typed: what was typed becomes the
// typographic character, and Undo right after gives the typed text back.
const SUBSTITUTIONS = new Map([
  ["<-->", "⟷"],
  ["<==>", "⟺"],
  ["===>", "⟹"],
  ["<===", "⟸"],
  ["<->", "↔"],
  ["<=>", "⇔"],
  ["-->", "⟶"],
  ["<--", "⟵"],
  ["==>", "⇒"],
  ["<==", "⇐"],
  ["...", "…"],
  ["->", "→"],
  ["<-", "←"],
  ["<=", "≤"],
  [">=", "≥"],
  ["=>", "≥"],
  ["!=", "≠"],
  ["--", "—"],
]);
const TOKEN_RUN = /[-<>=.!]+$/;
const OPENING_CONTEXT = /[\s([{“‘—–]/;
const SMART_QUOTES = { '"': ["“", "”"], "'": ["‘", "’"] };

/**
 * How the run of symbol characters just before the caret should read after one more character
 * was typed, or null when it reads right already. textBefore ends with that character. previous
 * is the substitution ({ typed, replacement }) that ended right before it, so "—" then ">" is read
 * as "-->". A whole run that is a symbol shows the symbol; any other run, such as "--->" or
 * "<<=", shows what was typed. Returns the length of text to replace, its new text, and the
 * substitution it makes, if any.
 */
export function retypedRun(textBefore, previous) {
  const character = textBefore.at(-1);
  if (!TOKEN_RUN.test(character ?? "")) return null;
  const { shown, typed } = runBefore(textBefore, previous);
  const replacement = SUBSTITUTIONS.get(typed);
  const text = replacement ?? typed;
  if (text === shown) return null;
  return { length: shown.length, text, substitution: replacement ? { typed, replacement } : null };
}

// The run as shown in the note, and as it was typed.
function runBefore(textBefore, previous) {
  const character = textBefore.at(-1);
  if (previous && textBefore.slice(0, -1).endsWith(previous.replacement)) {
    return { shown: previous.replacement + character, typed: previous.typed + character };
  }
  const run = textBefore.match(TOKEN_RUN)[0];
  return { shown: run, typed: run };
}

export const isStraightQuote = (key) => Object.hasOwn(SMART_QUOTES, key);

// A quote at the start of a line or after a space or bracket opens; anywhere else, as in
// "don't", it closes.
export function smartQuote(quote, previousCharacter) {
  const [opening, closing] = SMART_QUOTES[quote];
  return !previousCharacter || OPENING_CONTEXT.test(previousCharacter) ? opening : closing;
}
