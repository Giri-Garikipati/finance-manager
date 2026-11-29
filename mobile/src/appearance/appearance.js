// Light or dark: your choice in Settings, or (by default) whatever the phone uses.
// Plain functions, so the rules are quick to test.

export const APPEARANCE_CHOICES = [
  { value: "system", label: "Follow phone" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];
export const DEFAULT_APPEARANCE = "system";

/**
 * The look to use: "light" or "dark".
 * appearance: your choice ("system", "light" or "dark")
 * phoneScheme: what the phone uses ("light", "dark", or null if it doesn't say)
 */
export function resolveScheme(appearance, phoneScheme) {
  if (appearance === "light" || appearance === "dark") return appearance;
  return phoneScheme === "dark" ? "dark" : "light";
}

/** A saved value, checked: anything that isn't one of the choices means "Follow phone". */
export function cleanAppearance(value) {
  return APPEARANCE_CHOICES.some((choice) => choice.value === value) ? value : DEFAULT_APPEARANCE;
}
