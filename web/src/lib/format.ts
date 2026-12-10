// Small display helpers. Pure functions, tested in format.test.ts.

/** "full_body" -> "Full body" */
export function labelize(value: string): string {
  const words = value.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
