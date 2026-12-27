export function subscriptionVoltage(access) {
  const explicit = String(access?.maxVoltage ?? "").trim();
  if (explicit) return /^\d+$/.test(explicit) ? Number(explicit) : null;
  const match = /^(11|33)\s*kv$/i.exec(String(access?.voltage ?? "").trim());
  return match ? Number(match[1]) * 1000 : null;
}

export function voltageError(value, access) {
  if (access?.admin) return "";
  const limit = access?.unlimitedVoltage ? Infinity : subscriptionVoltage(access);
  if (!limit || limit <= 0) return "Subscription voltage unavailable. Contact your administrator.";
  const volts = Number(value);
  if (!Number.isFinite(volts) || volts <= 0) return "Enter a positive voltage in V.";
  if (volts > limit) return `Subscription limit: ${limit.toLocaleString("en-IN")} V. Reduce the voltage or upgrade.`;
  return "";
}

export function designRestriction(design, access) {
  return voltageError(design?.lowVoltage, access) || voltageError(design?.highVoltage, access);
}
