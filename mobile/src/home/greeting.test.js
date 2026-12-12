/** @jest-environment node */
import { greeting } from "./greeting";

test.each([
  [0, "Good morning"], // just after midnight
  [11, "Good morning"],
  [12, "Good afternoon"],
  [16, "Good afternoon"],
  [17, "Good evening"],
  [23, "Good evening"],
])("at %i o'clock it says %j", (hour, words) => {
  expect(greeting(hour)).toBe(words);
});
