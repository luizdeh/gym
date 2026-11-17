// ═══ WORKOUT LOGIC ═══
// Pure workout rules shared by the dashboard (today.js) and the phone
// app (gym.html): treino rotation, template lookup, pre-fill and the
// plain-text cheat sheet. Reads localStorage, never touches the DOM.

import { loadData, loadWorkoutDays, loadWorkoutPlans, loadExercises, loadEquipamentos } from '../core/storage.js';
import { fmtISO } from '../core/dates.js';

export function activeWorkoutDays() {
  const plan = loadWorkoutPlans().find(p => !p.arquivado);
  if (!plan) return [];
  return loadWorkoutDays().filter(d => d.planoId === plan.id);
}

// Rotation logic: replay gym history in chronological order, removing
// each logged treino from an "owed" set (starts as the full roster).
// The instant owed empties (a full cycle just completed), it resets to
// the full roster for the next cycle. Whatever's left in owed at the
// end, in plan order, is "next" to do. Processing forward (not backward)
// is what makes this correct: scanning backward and stopping once N
// *distinct* names are seen doesn't track real cycle boundaries, so
// A,B,C,A (a clean second lap starting over) wrongly looked like "A,C,B
// just completed a cycle" and re-suggested A instead of B.
// Still matches the skip case: A, then C (skip B) leaves B owed; doing
// A, C, B completes the cycle and wraps back to A.
export function suggestedNextTreino(excludeDate) {
  const order = activeWorkoutDays().map(d => d.nome);
  if (order.length === 0) return null;
  const data = loadData();
  const history = Object.keys(data)
    .filter(d => d !== excludeDate && data[d]?.academia && data[d]?.academiaTreino)
    .sort(); // chronological, oldest first

  let owed = new Set(order);
  for (const d of history) {
    const nome = data[d].academiaTreino;
    if (!owed.has(nome)) continue; // stale name (plan changed) or already done this cycle
    owed.delete(nome);
    if (owed.size === 0) owed = new Set(order);
  }
  const next = order.find(nome => owed.has(nome));
  return next !== undefined ? next : order[0];
}

// A Treino's exercicios is an array of groups (2+ entries in a group are
// done back to back, e.g. a bi-set); older days stored a flat list.
export function getTreinoGroups(nome) {
  const plan = loadWorkoutPlans().find(p => !p.arquivado);
  if (!plan || !nome) return [];
  const day = loadWorkoutDays().find(d => d.planoId === plan.id && d.nome === nome);
  if (!day || !day.exercicios || day.exercicios.length === 0) return [];
  return Array.isArray(day.exercicios[0]) ? day.exercicios : day.exercicios.map(x => [x]);
}

export function getTreinoTemplate(nome) {
  return getTreinoGroups(nome).flat();
}

// ═══ PRE-FILL ═══
// What the log panel and the clipboard cheat sheet both start from, per
// template entry of a Treino, using only that same Treino's history (no
// cross-Treino fallback — Treino A's heavy squat shouldn't seed C's light
// one). Working sets: count from the template, weight/reps from the last
// session of this Treino that logged the exercise, else pesoInicial +
// template reps. Warm-ups: aquecimento 'auto' generates a 40/60/80% ramp
// off the first working weight (kg exercises only — pin positions and BW
// don't scale); otherwise last session's warm-ups are copied. 'so'
// entries are warm-up only (copied, or 3 empty WM rows the first time).
// History only counts from the active plan's creation day on: plans reuse
// letters, and the old plan's Treino C isn't the new one's. A plan's id
// is its Date.now() creation timestamp.

export const AUTO_WARMUP = [[0.4, 8], [0.6, 5], [0.8, 3]];

// Warm-ups land on even kg: a 1 kg plate per side on a barbell, or a
// dumbbell pair that steps in whole kg, rounded to the even number.
export function roundToPlate(kg) {
  return Math.round(kg / 2) * 2;
}

export function lastSetsInTreino(data, nome, exercicioId, sinceDate, beforeDate) {
  const dates = Object.keys(data)
    .filter(d => d >= sinceDate && (!beforeDate || d < beforeDate) && data[d]?.academiaTreino === nome && data[d]?.treinoLog)
    .sort().reverse();
  for (const d of dates) {
    const l = data[d].treinoLog.find(x => x.exercicioId === exercicioId);
    if (l && l.sets && l.sets.length) return l.sets;
  }
  return [];
}

export function prefillTreino(nome, beforeDate) {
  const data = loadData();
  const exercises = loadExercises();
  const plan = loadWorkoutPlans().find(p => !p.arquivado);
  const sinceDate = plan ? fmtISO(new Date(plan.id)) : '';
  const seen = new Set();
  const grupoOf = new Map();
  getTreinoGroups(nome).forEach((g, i) => g.forEach(t => { if (!grupoOf.has(t.exercicioId)) grupoOf.set(t.exercicioId, i); }));
  return getTreinoTemplate(nome).map(t => {
    const ex = exercises.find(e => e.id === t.exercicioId);
    if (!ex || seen.has(ex.id)) return null;
    seen.add(ex.id);
    const last = lastSetsInTreino(data, nome, ex.id, sinceDate, beforeDate);
    const lastWarm = last.filter(s => s.aquecimento).map(s => ({ ...s }));
    const lastWork = last.filter(s => !s.aquecimento);

    if (t.aquecimento === 'so') {
      // Every set of a warm-up-only entry is a warm-up, even if WM was left off when logging.
      const sets = last.length ? last.map(s => ({ ...s, aquecimento: true }))
        : Array.from({ length: 3 }, () => ({ peso: '', reps: '', aquecimento: true }));
      return { ex, sets, grupo: grupoOf.get(ex.id) };
    }

    const working = Array.from({ length: t.series }, (_, i) => {
      const s = lastWork[i] || lastWork[lastWork.length - 1];
      if (s) return { peso: s.peso, reps: s.reps, corporal: !!s.corporal, aquecimento: false };
      return { peso: t.pesoInicial ?? '', reps: t.repeticoes, aquecimento: false };
    });

    let warmups = lastWarm;
    const top = working[0];
    if (t.aquecimento === 'auto' && unidadeFor(ex) === 'kg' && top && !top.corporal && typeof top.peso === 'number') {
      warmups = AUTO_WARMUP.map(([pct, reps]) => ({ peso: roundToPlate(top.peso * pct), reps, aquecimento: true }));
    }
    return { ex, sets: [...warmups, ...working], grupo: grupoOf.get(ex.id) };
  }).filter(Boolean);
}

export function unidadeFor(ex) {
  if (!ex || !ex.equipamentoId) return 'kg';
  const eq = loadEquipamentos().find(q => q.id === ex.equipamentoId);
  return eq && eq.unidade === 'pos' ? 'pos' : 'kg';
}

// ═══ CHEAT SHEET ═══
// Plain-text version of what pre-fill would give a Treino, for pasting
// into WhatsApp: warm-ups on an "aq:" line, then one line per working set.

export function fmtPrefillSet(s) {
  return (s.corporal ? 'BW' : (s.peso === '' || s.peso == null ? '?' : s.peso)) + 'x' + (s.reps || '?');
}

export function prefillExportBlock(ex, sets) {
  const warm = sets.filter(s => s.aquecimento && (s.corporal || (s.peso !== '' && s.peso != null)));
  const work = sets.filter(s => !s.aquecimento);
  const lines = [];
  if (warm.length) lines.push('aq: ' + warm.map(fmtPrefillSet).join(' · '));
  work.forEach(s => lines.push(fmtPrefillSet(s)));
  if (lines.length === 0) lines.push('aq: (sem histórico)');
  return ex.nome + '\n' + lines.join('\n');
}

export function treinoCheatSheet(nome) {
  const blocks = prefillTreino(nome).map(({ ex, sets }) => prefillExportBlock(ex, sets));
  if (blocks.length === 0) return null;
  return 'Treino ' + nome + '\n\n' + blocks.join('\n\n');
}
