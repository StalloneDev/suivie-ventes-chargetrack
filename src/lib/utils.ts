import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const docNumberCollator = new Intl.Collator("fr", {
  numeric: true,
  sensitivity: "base",
});

/**
 * Compares document or delivery numbers in descending numeric/natural order
 * (e.g. 4520003322 before 4520003321 before 4520003320).
 */
export function compareDocNumberDesc(a: string, b: string): number {
  const sa = a.trim();
  const sb = b.trim();
  const aIsNum = /^\d+$/.test(sa);
  const bIsNum = /^\d+$/.test(sb);

  if (aIsNum && bIsNum) {
    const na = BigInt(sa);
    const nb = BigInt(sb);
    if (na !== nb) return nb > na ? 1 : -1;
    return 0;
  }
  if (aIsNum !== bIsNum) {
    return aIsNum ? -1 : 1;
  }
  return docNumberCollator.compare(sb, sa);
}
