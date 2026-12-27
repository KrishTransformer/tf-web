import { designRestriction, subscriptionVoltage, voltageError } from "./designAccess";

test.each([
  [{ voltage: "11kV" }, 11000],
  [{ maxVoltage: null, voltage: "33kV" }, 33000],
  [{ maxVoltage: "", voltage: "11 kV" }, 11000],
  [{ maxVoltage: 11000, voltage: "33kV" }, 11000],
])("resolves the customer voltage for %j", (access, limit) => {
  expect(subscriptionVoltage(access)).toBe(limit);
  expect(voltageError(limit, access)).toBe("");
  expect(voltageError(limit + 1, access)).toMatch(/limit/);
});

test.each([11000, 33000])("checks both rated voltages at the %i V boundary", (maxVoltage) => {
  const access = { maxVoltage };
  const design = { lowVoltage: "433", highVoltage: String(maxVoltage) };
  expect(designRestriction(design, access)).toBe("");
  for (const field of ["lowVoltage", "highVoltage"]) {
    expect(designRestriction({ ...design, [field]: maxVoltage + 1 }, access)).toMatch(/limit/);
  }
});

test("Premium accepts high voltage on either winding while checking valid input", () => {
  const premium = { unlimitedVoltage: true, voltage: "11kV" };
  expect(designRestriction({ lowVoltage: 33000, highVoltage: 132000 }, premium)).toBe("");
  expect(voltageError("", premium)).toMatch(/positive/);
});

test("fails closed for missing customer limits and exempts admins", () => {
  expect(voltageError(433, {})).toMatch(/unavailable/);
  expect(voltageError(132000, { admin: true })).toBe("");
  expect(voltageError(33000, { maxVoltage: 11000 })).toMatch(/11,000/);
});
