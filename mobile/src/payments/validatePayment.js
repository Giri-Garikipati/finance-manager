import { isRealDate, isRealTime } from "../dates";
import { toPaise } from "../money";
import { cleanPersonName } from "../people/peopleDb";
import { cleanTagNames, TAG_NAME_MAX, TAGS_PER_PAYMENT_MAX } from "../tags/tagRules";

// The rules for a payment, the same as the Python back end's (backend/app/schemas.py).
export const NAME_MAX = 100;
export const NOTE_MAX = 500;

/**
 * Checks what was typed into the payment form.
 *
 * `form` holds the fields as typed: { type, amount, name, date, time, note, currency,
 * category, methodId, tags, forSomeone, person, remindOn }, where:
 * - amount is text like "249.50" and time is "14:05" or null for none
 * - category is the picked category ({ id, type, ... }) or null for Uncategorised
 * - methodId is the picked payment method's id or null, and tags is a list of tag names
 * - forSomeone is true for money between you and someone else: an expense you paid for
 *   them, or an income where they paid you back. person is their name ("Mom"), and
 *   remindOn the first day to remind you they owe you ("2026-12-09", or null for none).
 *
 * Returns { payment } ready to save (amount in whole paise, note null if empty),
 * or { errors } with a plain-words message for each field that's wrong.
 */
export function validatePayment(form) {
  const errors = {};

  if (form.type !== "expense" && form.type !== "income") {
    errors.type = "Choose expense or income.";
  }

  const amountMinor = toPaise(form.amount);
  if (amountMinor === null) {
    errors.amount = "Enter an amount above 0, like 249.50.";
  }

  const name = (form.name ?? "").trim();
  if (name === "") {
    errors.name = "Say what it was, like “Swiggy order”.";
  } else if (name.length > NAME_MAX) {
    errors.name = `Use at most ${NAME_MAX} characters.`;
  }

  if (!isRealDate(form.date)) {
    errors.date = "Pick a real date.";
  }

  const time = form.time ?? null;
  if (time !== null && !isRealTime(time)) {
    errors.time = "Pick a real time.";
  }

  const note = (form.note ?? "").trim();
  if (note.length > NOTE_MAX) {
    errors.note = `Use at most ${NOTE_MAX} characters.`;
  }

  if (!/^[A-Z]{3}$/.test(form.currency ?? "")) {
    errors.currency = "Choose a currency.";
  }

  // Tags: lowercase, no repeats, at most 10, each at most 30 characters.
  const tags = cleanTagNames(form.tags ?? []);
  if (tags.length > TAGS_PER_PAYMENT_MAX) {
    errors.tags = `Use at most ${TAGS_PER_PAYMENT_MAX} tags.`;
  } else if (tags.some((tag) => tag.length > TAG_NAME_MAX)) {
    errors.tags = `Each tag can have at most ${TAG_NAME_MAX} characters.`;
  }

  // An expense can't be in an income category, and the other way round.
  const category = form.category ?? null;
  if (category && category.type !== form.type) {
    errors.category = `This category is for ${category.type}. Pick another, or none.`;
  }

  // Paid for someone else (or paid back by them): who it was.
  let person = null;
  if (form.forSomeone) {
    const cleaned = cleanPersonName(form.person);
    if (cleaned.error) errors.person = cleaned.error;
    else if (cleaned.name === null) {
      errors.person = form.type === "income" ? "Pick who paid you back, or add a name." : "Pick who it was for, or add a name.";
    } else person = cleaned.name;
  }
  // A reminder only for an expense paid for someone, and only on a real date.
  const remindOn = person && form.type === "expense" && isRealDate(form.remindOn) ? form.remindOn : null;

  if (Object.keys(errors).length > 0) {
    return { errors };
  }
  return {
    payment: {
      type: form.type,
      name,
      amount_minor: amountMinor,
      currency: form.currency,
      payment_date: form.date,
      payment_time: time,
      note: note === "" ? null : note,
      category_id: category ? category.id : null,
      payment_method_id: form.methodId ?? null,
      tags,
      person, // null: your own payment
      remind_on: remindOn,
    },
  };
}
