/**
 * Computes the next Bordereau number by incrementing the numeric sequence of the last number.
 * Preserves zero-padding and year suffixes like "000458/2026" -> "000459/2026".
 */
export function incrementBordereauNumber(
  lastNumero: string,
  step = 1,
): string {
  const trimmed = lastNumero.trim();
  if (!trimmed) {
    return String(Math.max(1, step)).padStart(6, "0");
  }

  // Handle patterns like "000458/2026" or "BL-0012/2026" where the year suffix follows "/"
  const slashYearMatch = trimmed.match(/^(.*?)(\d+)(\/\d{4})$/);
  if (slashYearMatch) {
    const [, prefix, numStr, suffix] = slashYearMatch;
    const nextNum = Number.parseInt(numStr, 10) + step;
    const padded = String(Math.max(0, nextNum)).padStart(numStr.length, "0");
    return `${prefix}${padded}${suffix}`;
  }

  // Otherwise increment the final numeric sequence in the string
  const tailMatch = trimmed.match(/^(.*?)(\d+)([^0-9]*)$/);
  if (tailMatch) {
    const [, prefix, numStr, suffix] = tailMatch;
    const nextNum = Number.parseInt(numStr, 10) + step;
    const padded = String(Math.max(0, nextNum)).padStart(numStr.length, "0");
    return `${prefix}${padded}${suffix}`;
  }

  return `${trimmed}-${step}`;
}

/**
 * Extracts the last 4 characters of a Supply documentAchat (e.g. "4520003088" -> "3088").
 */
export function extractBcLast4(documentAchat: string): string {
  const clean = documentAchat.trim();
  if (!clean) return "";
  return clean.length >= 4 ? clean.slice(-4) : clean;
}
