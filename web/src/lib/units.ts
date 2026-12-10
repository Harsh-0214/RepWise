// Weight unit conversion. The API always stores kilograms; the screen shows the user's unit.
import type { Units } from "./types.ts";

export const KG_PER_LB = 0.45359237; // exact, by international definition

/** Kilograms -> the user's unit, rounded to 0.1 so 135 lb doesn't show as 134.99. */
export function fromKg(kg: number, units: Units): number {
  const value = units === "kg" ? kg : kg / KG_PER_LB;
  return Math.round(value * 10) / 10;
}

/** A number typed in the user's unit -> kilograms, rounded to 3 decimals like the database. */
export function toKg(value: number, units: Units): number {
  const kg = units === "kg" ? value : value * KG_PER_LB;
  return Math.round(kg * 1000) / 1000;
}

/** "102.5 kg" or "225 lb" */
export function formatWeight(kg: number, units: Units): string {
  return `${fromKg(kg, units)} ${units}`;
}

/** The usual smallest plate jump: 2.5 kg or 5 lb. */
export function weightStep(units: Units): number {
  return units === "kg" ? 2.5 : 5;
}
