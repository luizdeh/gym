// ═══ PHONE ⇄ DESKTOP SYNC (manual, via JSON files) ═══
// The desktop is the source of truth for the plan: exercises, treinos,
// plans and equipamentos are replaced wholesale on import (the phone
// never edits them, and replacing is what makes desktop deletions show
// up here). Sessions flow both ways, but only the gym fields of a day
// (academia, academiaTreino, treinoLog) ever live on the phone.
//
// Export sends only the days saved on the phone, so a stale phone copy
// of a day edited on the desktop can't travel back and overwrite it.
// Import skips days saved on the phone after its last export: those are
// unsynced phone sessions the desktop file can't know about yet.

import {
  loadData, saveData, saveExercises, saveWorkoutDays, saveWorkoutPlans, saveEquipamentos,
} from '../core/storage.js';
import { todayStr } from '../core/dates.js';

const SYNC_KEY = 'gym_sync_v1';
const GYM_FIELDS = ['academia', 'academiaTreino', 'treinoLog'];

// { savedOnPhone: { 'YYYY-MM-DD': savedAtMs }, lastExportAt, lastImportAt }
export function loadSync() {
  try { return Object.assign({ savedOnPhone: {}, lastExportAt: 0, lastImportAt: 0 }, JSON.parse(localStorage.getItem(SYNC_KEY))); }
  catch (e) { return { savedOnPhone: {}, lastExportAt: 0, lastImportAt: 0 }; }
}
function saveSync(s) { localStorage.setItem(SYNC_KEY, JSON.stringify(s)); }

export function markSavedOnPhone(date) {
  const s = loadSync();
  s.savedOnPhone[date] = Date.now();
  saveSync(s);
}

// A deleted day stops counting as a phone session (deletions aren't sent
// to the desktop; a later import brings the day back if the desktop has it).
export function forgetSavedOnPhone(date) {
  const s = loadSync();
  delete s.savedOnPhone[date];
  saveSync(s);
}

export function unsyncedCount() {
  const s = loadSync();
  return Object.values(s.savedOnPhone).filter(t => t > s.lastExportAt).length;
}

function gymFieldsOf(entry) {
  const out = {};
  GYM_FIELDS.forEach(k => { if (entry && entry[k] !== undefined) out[k] = entry[k]; });
  return out;
}

// Returns { sessions, exercises } counts for the confirmation toast.
export function importBundle(raw) {
  const isBundle = raw && (raw.wellness || raw.exercises || raw.workoutDays || raw.workoutPlans || raw.equipamentos);
  if (!isBundle) throw new Error('not a bundle');

  if (raw.exercises)    saveExercises(raw.exercises);
  if (raw.workoutDays)  saveWorkoutDays(raw.workoutDays);
  if (raw.workoutPlans) saveWorkoutPlans(raw.workoutPlans);
  if (raw.equipamentos) saveEquipamentos(raw.equipamentos);

  const sync = loadSync();
  const data = loadData();
  let sessions = 0;
  Object.entries(raw.wellness || {}).forEach(([d, entry]) => {
    const fields = gymFieldsOf(entry);
    if (Object.keys(fields).length === 0) return;
    if ((sync.savedOnPhone[d] || 0) > sync.lastExportAt) return;
    data[d] = { ...(data[d] || {}), ...fields };
    if (fields.academia) sessions++;
  });
  saveData(data);

  sync.lastImportAt = Date.now();
  saveSync(sync);
  return { sessions, exercises: (raw.exercises || []).length };
}

export function readImportFile(file) {
  return file.text().then(text => importBundle(JSON.parse(text)));
}

// Shape matches the desktop bundle, so its Importar JSON takes it as is.
function buildExport() {
  const data = loadData();
  const wellness = {};
  Object.keys(loadSync().savedOnPhone).sort().forEach(d => {
    if (data[d]) wellness[d] = gymFieldsOf(data[d]);
  });
  return { wellness };
}

// Android's share sheet when it can take files (WhatsApp, Drive, Gmail…),
// else a plain download. Resolves false if there was nothing to send or
// the share was cancelled.
export async function exportToDesktop() {
  const bundle = buildExport();
  if (Object.keys(bundle.wellness).length === 0) return false;
  const name = 'dashboard_gym_' + todayStr() + '.json';
  const file = new File([JSON.stringify(bundle, null, 2)], name, { type: 'application/json' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
    } catch (e) {
      if (e.name === 'AbortError') return false;
      throw e;
    }
  } else {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  }
  const s = loadSync();
  s.lastExportAt = Date.now();
  saveSync(s);
  return true;
}
