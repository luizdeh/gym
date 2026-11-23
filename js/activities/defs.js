import { loadTherapy } from '../core/storage.js';

// Activities added later only count (and can only be marked) from these dates on.
export const ACTIVITY_START = {
  volei:   '2026-10-31',
  ensaio:  '2026-11-01',
  terapia: '2026-11-01',
};

export function activityStarted(key, date) {
  return !ACTIVITY_START[key] || date >= ACTIVITY_START[key];
}

// Terapia isn't a flag on the day: a day counts when the Registros therapy
// ledger has a session on that date, so the two can't drift apart.
export function therapyDates() {
  return new Set(loadTherapy().map(r => r.date));
}
