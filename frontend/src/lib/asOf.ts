/**
 * The "today" used by date-based reports (Aging stock, and later others).
 * Our sample data is a snapshot that ends in late October 2026, so reports are
 * calculated as of this date. Future work (F-3): switch this to today's date in
 * US Central Time (America/Chicago) once live data keeps coming in.
 */
export const AS_OF_DATE = "2026-10-28";
