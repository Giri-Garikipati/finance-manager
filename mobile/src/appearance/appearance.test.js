/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { cleanAppearance, resolveScheme } from "./appearance";
import { getAppearance, setAppearance } from "./appearanceDb";

test.each([
  ["system", "dark", "dark"],
  ["system", "light", "light"],
  ["system", null, "light"], // a phone that doesn't say gets light
  ["light", "dark", "light"], // your choice wins over the phone's
  ["dark", "light", "dark"],
])("choosing %j on a %j phone looks %j", (appearance, phone, look) => {
  expect(resolveScheme(appearance, phone)).toBe(look);
});

test("anything that isn't one of the three choices means 'Follow phone'", () => {
  expect(cleanAppearance("dark")).toBe("dark");
  expect(cleanAppearance(undefined)).toBe("system");
  expect(cleanAppearance("purple")).toBe("system");
});

test("the choice is 'Follow phone' until you change it, and your choice is saved", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  expect(await getAppearance(db)).toBe("system");

  await setAppearance(db, "dark");
  await setAppearance(db, "light");
  expect(await getAppearance(db)).toBe("light");

  await expect(setAppearance(db, "purple")).rejects.toThrow();
  expect(await getAppearance(db)).toBe("light");
});
