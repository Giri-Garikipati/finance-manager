// Sorting rules: "if the description contains this word, give the payment this category,
// payment method and name". Plain functions with no database, so they're quick to test.

export const KEYWORD_MIN = 2;
export const KEYWORD_MAX = 40;
export const LABEL_MAX = 100; // the longest payment name

/**
 * Text made easy to compare: capitals, apostrophes and punctuation don't matter.
 * "UPI/DR/123/Domino's.com" -> " UPI DR 123 DOMINOS COM " (spaces at both ends, so a
 * whole word can be found by looking for " WORD ").
 */
export function normalise(text) {
  const words = String(text ?? "")
    .toUpperCase()
    .replace(/['’]/g, "")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
  return ` ${words} `;
}

/** A rule's word as it's saved: "  swiggy   instamart " -> "SWIGGY INSTAMART". */
export function cleanKeyword(text) {
  return normalise(text).trim();
}

/** Whether `keyword` appears in `text` as whole words: "OLA" is in "UPI/OLA/Ride", not in "COCA COLA". */
export function containsWord(text, keyword) {
  const word = cleanKeyword(keyword);
  return word !== "" && normalise(text).includes(` ${word} `);
}

/**
 * What the rules say about one payment, from its description and type ("expense" or
 * "income"). Each of the three is worked out on its own, from the longest matching word
 * that sets it, so "SWIGGY INSTAMART" beats "SWIGGY", and "UPI" can set the method while
 * "SWIGGY" sets the category. A category is only used if it's for the payment's type.
 *
 * rules: [{ keyword, category_id, category_type, payment_method_id, label }]
 * Returns { category, method, label }: the matching rule for each, or null.
 */
export function matchRules(description, type, rules) {
  const matching = rules
    .filter((rule) => containsWord(description, rule.keyword))
    .sort((a, b) => cleanKeyword(b.keyword).length - cleanKeyword(a.keyword).length);
  return {
    category: matching.find((rule) => rule.category_id != null && rule.category_type === type) ?? null,
    method: matching.find((rule) => rule.payment_method_id != null) ?? null,
    label: matching.find((rule) => rule.label) ?? null,
  };
}

// Words in bank descriptions that say how or where money moved, not who it went to.
const NOT_A_NAME = new Set([
  "UPI", "DR", "CR", "NEFT", "IMPS", "RTGS", "POS", "ATM", "WDL", "ECS", "NACH", "ACH", "MMT",
  "TO", "BY", "FROM", "TRANSFER", "PAYMENT", "PAY", "PAID", "CARD", "DEBIT", "CREDIT", "REF", "INR",
  "BANK", "TXN", "TRANSACTION", "PURCHASE", "ONLINE", "SENT", "RECEIVED", "COM", "WWW", "IN",
  "YESB", "HDFC", "ICIC", "SBIN", "UTIB", "KKBK", "AXIS", "PUNB", "BARB", "IDFB", "INDB", "PAYTM",
  "YBL", "OKAXIS", "OKHDFCBANK", "OKSBI", "OKICICI", "IBL", "APL", "AXL",
  // Everyday words that describe a payment but don't name who it went to.
  "PART", "TIME", "FULL", "ORDER", "FOOD", "RIDE", "TRIP", "FEE", "FEES", "BILL", "SHOPPING",
  "GROCERIES", "RECHARGE", "SUBSCRIPTION", "MONTHLY", "SPLIT", "SHARE",
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
  "JANUARY", "FEBRUARY", "MARCH", "APRIL", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER",
  "NOVEMBER", "DECEMBER",
]);

/**
 * A good word to remember for a description: the first word that looks like a name,
 * skipping bank words and numbers. "UPI/DR/430712345678/BLINKIT/YESB/Groceries" ->
 * "BLINKIT"; "POS 4211XXXXXX1234 NETFLIX.COM" -> "NETFLIX". "" if there's none.
 */
export function guessKeyword(description) {
  const words = cleanKeyword(description).split(" ");
  return (
    words.find((word) => /[A-Z]{3,}/.test(word) && !/\d{3,}/.test(word) && !NOT_A_NAME.has(word)) ?? ""
  );
}

/**
 * Checks a rule before saving: { keyword, categoryId, methodId, label }.
 * others: the other rules (for "already used"); ignoreId: the rule being changed.
 * Returns { rule } cleaned and ready to save, or { error }.
 */
export function checkRule({ keyword, categoryId = null, methodId = null, label = null }, others = [], ignoreId = null) {
  const word = cleanKeyword(keyword);
  if (word.length < KEYWORD_MIN) return { error: `Use a word of at least ${KEYWORD_MIN} letters or digits.` };
  if (word.length > KEYWORD_MAX) return { error: `Use at most ${KEYWORD_MAX} characters.` };
  if (others.some((rule) => rule.id !== ignoreId && cleanKeyword(rule.keyword) === word)) {
    return { error: `There's already a rule for “${word}”.` };
  }
  const name = (label ?? "").trim();
  if (name.length > LABEL_MAX) return { error: `Use at most ${LABEL_MAX} characters for the name.` };
  if (categoryId == null && methodId == null && name === "") {
    return { error: "Choose a category, a payment method or a name for it." };
  }
  return { rule: { keyword: word, category_id: categoryId, payment_method_id: methodId, label: name === "" ? null : name } };
}

/**
 * A statement payment (from readPayments) with what the rules say filled in:
 *   category_id, payment_method_id   from the rules, or null
 *   name                             the rule's name, or the description (cut to fit)
 *   note                             the full description when the name isn't it
 *   matched                          { category, method, label } rules, for the screen
 */
export function applyRules(payment, rules) {
  const matched = matchRules(payment.description, payment.type, rules);
  const label = matched.label?.label ?? null;
  return {
    ...payment,
    category_id: matched.category?.category_id ?? null,
    payment_method_id: matched.method?.payment_method_id ?? null,
    name: label ?? payment.description.slice(0, LABEL_MAX),
    note: label || payment.description.length > LABEL_MAX ? payment.description : null,
    matched,
  };
}
