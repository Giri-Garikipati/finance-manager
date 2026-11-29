import { isRealDate } from "../dates";
import { toPaise } from "../money";

// The rules for a payment, the same as the Python back end's (backend/app/schemas.py).
export const NAME_MAX = 100;
export const NOTE_MAX = 500;

/**
 * Checks what was typed into the payment form.
 *
 * `form` holds the fields as typed: { type, amount, name, date, note, currency },
 * where amount is text like "249.50".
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

  const note = (form.note ?? "").trim();
  if (note.length > NOTE_MAX) {
    errors.note = `Use at most ${NOTE_MAX} characters.`;
  }

  if (!/^[A-Z]{3}$/.test(form.currency ?? "")) {
    errors.currency = "Choose a currency.";
  }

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
      note: note === "" ? null : note,
    },
  };
}
