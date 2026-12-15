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

/**
 * Returns the current local year-month key in YYYY-MM format.
 */
export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/**
 * Collects unique YYYY-MM month strings from ISO dates (always including currentMonth) sorted descending.
 */
export function extractMonthOptions(
  dates: string[],
  currentMonth: string,
): string[] {
  const set = new Set<string>();
  set.add(currentMonth);
  for (const raw of dates) {
    const ym = raw.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) {
      set.add(ym);
    }
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

/**
 * Formats a YYYY-MM key as a French month label, marking the current month.
 */
export function formatMonthOptionLabel(
  ym: string,
  currentMonth: string,
): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1, 1);
  const label = d.toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
  });
  const capitalized = label.charAt(0).toUpperCase() + label.slice(1);
  return ym === currentMonth ? `${capitalized} (Mois en cours)` : capitalized;
}
