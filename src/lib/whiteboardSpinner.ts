export const MAX_SPINNER_ENTRY_LENGTH = 48;

/**
 * Normalizes a spinner entry label by trimming surrounding whitespace and capping length.
 */
export function sanitizeSpinnerEntry(raw: string): string {
  return raw.trim().slice(0, MAX_SPINNER_ENTRY_LENGTH);
}

/**
 * Returns a new entries array with the target index renamed, or null when the edit is
 * empty, out of range, or unchanged.
 */
export function renameSpinnerEntry(
  entries: ReadonlyArray<string>,
  index: number,
  nextRawLabel: string
): string[] | null {
  if (index < 0 || index >= entries.length) return null;
  const clean = sanitizeSpinnerEntry(nextRawLabel);
  if (!clean || clean === entries[index]) return null;
  return entries.map((item, i) => (i === index ? clean : item));
}

/**
 * Keeps the highlighted spinner winner pointing at the same entry after a drag reorder.
 */
export function remapSpinnerSelectedIndex(
  selectedIndex: number | null,
  fromIdx: number,
  toIdx: number
): number | null {
  if (selectedIndex === null) return null;
  if (selectedIndex === fromIdx) return toIdx;
  if (fromIdx < selectedIndex && toIdx >= selectedIndex) return selectedIndex - 1;
  if (fromIdx > selectedIndex && toIdx <= selectedIndex) return selectedIndex + 1;
  return selectedIndex;
}
