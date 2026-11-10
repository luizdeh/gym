// ═══ GYM APP ENTRY (gym.html) ═══
// Phone-only slice of the dashboard: same localStorage keys and the same
// workout rules (workouts/logic.js), four tabs — Hoje, Treino, Histórico,
// Plano. Installed as a PWA; sw.js keeps it working offline.

import { loadData, loadExercises, loadWorkoutPlans } from '../core/storage.js';
import { todayStr, fmtDate, fmtISO, offsetDate } from '../core/dates.js';
import { showToast } from '../core/toast.js';
import { activeWorkoutDays, suggestedNextTreino, getTreinoGroups, unidadeFor, treinoCheatSheet } from '../workouts/logic.js';
import {
  loadDraft, startSession, renderSession, initSession, resumeUi, stopTicking, draftProgress,
  loadSettings, saveSettings,
} from './session.js';
import { loadSync, unsyncedCount, readImportFile, exportToDesktop } from './sync.js';

const APP_VERSION = '1.0.0';
const view = document.getElementById('view');
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const WEEK_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

let tab = 'hoje';
let openHistory = null;
let historyLimit = 20;

const ICON = {
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true" style="stroke-width:2.5"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
};

function d(s) { return new Date(s + 'T12:00:00'); }
function shortDate(s) { const x = d(s); return WEEKDAYS[x.getDay()].slice(0, 3).toLowerCase() + ', ' + x.getDate() + ' ' + MONTHS[x.getMonth()]; }
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function gymDates(data) {
  return Object.keys(data).filter(k => data[k]?.academia).sort().reverse();
}

function lastDoneOf(data, nome) {
  return gymDates(data).find(k => data[k].academiaTreino === nome) || null;
}

function exerciseCount(nome) {
  return new Set(getTreinoGroups(nome).flat().map(t => t.exercicioId)).size;
}

// ═══ NAV ═══
function go(next) {
  tab = next;
  stopTicking();
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  render();
  window.scrollTo(0, 0);
}

function render() {
  const inSession = tab === 'treino' && !!loadDraft();
  document.body.classList.toggle('in-session', inSession);
  syncWakeLock(inSession);
  if (inSession) { renderSession(view); return; }
  if (tab === 'hoje') renderHoje();
  else if (tab === 'treino') renderPicker();
  else if (tab === 'historico') renderHistorico();
  else renderPlano();
}

function begin(nome, date) {
  const draft = loadDraft();
  if (draft && (draft.treino !== nome || draft.date !== (date || todayStr()))) {
    showToast('Termine ou descarte o treino em andamento primeiro.', true);
    go('treino');
    return;
  }
  if (!draft) startSession(nome, date);
  go('treino');
}

// ═══ HOJE ═══
function heroHtml(data) {
  const today = todayStr();
  const draft = loadDraft();
  const entry = data[today] || {};
  const days = activeWorkoutDays();

  if (draft) {
    const { done, total } = draftProgress(draft);
    return `
      <button type="button" class="hero" data-action="h-resume">
        <div class="hero-top"><span>Em andamento</span><span class="hero-chip">${done} de ${total} exercícios</span></div>
        <div class="hero-title">Treino ${escapeHtml(draft.treino)}</div>
        <div class="hero-cta"><span>Continuar treino</span>${ICON.arrow}</div>
      </button>`;
  }
  if (days.length === 0) {
    return `
      <div class="card">
        <span style="font-size:16px;font-weight:600">Nenhum plano por aqui ainda</span>
        <span class="muted" style="font-size:14px;line-height:1.5">Exporte o JSON no dashboard do computador e importe aqui para trazer plano, exercícios e histórico.</span>
        <button type="button" class="btn-primary" data-action="h-import">Importar dados</button>
      </div>`;
  }
  if (entry.academia && entry.academiaTreino) {
    const n = (entry.treinoLog || []).length;
    return `
      <button type="button" class="hero quiet" data-action="h-start" data-nome="${escapeHtml(entry.academiaTreino)}">
        <div class="hero-top"><span>Feito hoje</span><span class="hero-chip">${n ? n + ' exercícios registrados' : 'sem séries registradas'}</span></div>
        <div class="hero-title">Treino ${escapeHtml(entry.academiaTreino)}</div>
        <div class="hero-cta"><span>${n ? 'Ver e editar' : 'Registrar séries'}</span>${ICON.arrow}</div>
      </button>`;
  }
  const next = suggestedNextTreino(today);
  const last = lastDoneOf(data, next);
  return `
    <button type="button" class="hero" data-action="h-start" data-nome="${escapeHtml(next)}">
      <div class="hero-top"><span>Próximo treino</span>${last ? `<span class="hero-chip">último: ${shortDate(last)}</span>` : ''}</div>
      <div class="hero-title">Treino ${escapeHtml(next)}</div>
      <div class="hero-sub">${exerciseCount(next)} exercícios</div>
      <div class="hero-cta"><span>Começar treino</span>${ICON.arrow}</div>
    </button>`;
}

function renderHoje() {
  const data = loadData();
  const today = todayStr();
  const x = d(today);
  const week = Array.from({ length: 7 }, (_, i) => offsetDate(today, i - 6));
  const doneCount = week.filter(k => data[k]?.academia).length;
  const draft = loadDraft();
  const entry = data[today] || {};
  const featured = draft ? draft.treino : entry.academia ? entry.academiaTreino : suggestedNextTreino(today);
  const others = draft ? [] : activeWorkoutDays().filter(t => t.nome !== featured);

  view.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:4px">
      <p class="eyebrow">${WEEKDAYS[x.getDay()]}, ${x.getDate()} ${MONTHS[x.getMonth()]}</p>
      <h1 class="h1">${entry.academia ? 'Treino feito' : 'Bora treinar'}</h1>
    </div>
    <div class="card">
      <div class="week-head"><span>Últimos 7 dias</span><span><b>${doneCount}</b> treino${doneCount === 1 ? '' : 's'}</span></div>
      <div class="week">
        ${week.map(k => `<div class="day${data[k]?.academia ? ' done' : ''}${k === today ? ' today' : ''}"><span>${WEEK_LETTERS[d(k).getDay()]}</span><i>${d(k).getDate()}</i></div>`).join('')}
      </div>
    </div>
    ${heroHtml(data)}
    ${others.length ? `
    <div class="list">
      <p class="eyebrow">Outros treinos</p>
      ${others.map(t => {
        const last = lastDoneOf(data, t.nome);
        return `
        <button type="button" class="list-btn" data-action="h-start" data-nome="${escapeHtml(t.nome)}">
          <span class="badge-k">${escapeHtml(String(t.nome).slice(0, 2))}</span>
          <span class="grow"><span class="t">Treino ${escapeHtml(t.nome)}</span><span class="s">${exerciseCount(t.nome)} exercícios${last ? ' · último: ' + shortDate(last) : ''}</span></span>
          ${ICON.chevron}
        </button>`;
      }).join('')}
    </div>` : ''}`;
}

// ═══ TREINO (no session yet) ═══
function renderPicker() {
  const days = activeWorkoutDays();
  const next = suggestedNextTreino(todayStr());
  view.innerHTML = `
    <h1 class="h1">Treino</h1>
    ${days.length ? `
    <div class="list">
      <p class="eyebrow">Escolha o treino</p>
      ${days.map(t => `
        <button type="button" class="list-btn" data-action="h-start" data-nome="${escapeHtml(t.nome)}">
          <span class="badge-k">${escapeHtml(String(t.nome).slice(0, 2))}</span>
          <span class="grow"><span class="t">Treino ${escapeHtml(t.nome)}</span><span class="s">${exerciseCount(t.nome)} exercícios${t.nome === next ? ' · próximo' : ''}</span></span>
          ${ICON.chevron}
        </button>`).join('')}
    </div>` : `<div class="empty">Nenhum treino no plano. Importe os dados na aba Plano.</div>`}`;
}

// ═══ HISTÓRICO ═══
function fmtSet(s) {
  return (s.corporal ? 'BW' : String(s.peso).replace('.', ',')) + '×' + (s.reps ?? '?');
}

function sessionDetailsHtml(k, entry, exById) {
  const log = entry.treinoLog || [];
  const body = log.length ? log.map(l => {
    const ex = exById.get(l.exercicioId);
    const pos = unidadeFor(ex) === 'pos';
    const aq = l.sets.filter(s => s.aquecimento);
    const work = l.sets.filter(s => !s.aquecimento);
    return `
      <div class="sess-ex">
        <b>${ex ? escapeHtml(ex.nome) : 'Exercício removido'}${pos ? ' <span class="muted" style="display:inline;font-weight:400">(pos)</span>' : ''}</b>
        ${aq.length ? `<span class="aq">aq ${aq.map(fmtSet).join(' · ')}</span>` : ''}
        ${work.length ? `<span>${work.map(fmtSet).join(' · ')}</span>` : ''}
      </div>`;
  }).join('') : '<div class="muted" style="font-size:14px">Sem séries registradas.</div>';
  return `
    <div class="sess-details">
      ${body}
      <button type="button" class="btn-secondary" data-action="h-edit" data-date="${k}" data-nome="${escapeHtml(entry.academiaTreino || '')}">Editar este treino</button>
    </div>`;
}

function renderHistorico() {
  const data = loadData();
  const exById = new Map(loadExercises().map(e => [e.id, e]));
  const all = gymDates(data);
  const dates = all.slice(0, historyLimit);

  view.innerHTML = `
    <div class="page-head">
      <h1 class="h1">Histórico</h1>
      <button type="button" class="pill-btn" data-action="h-copy">${ICON.copy}Copiar próximo</button>
    </div>
    ${dates.length ? `
    <div class="list">
      <p class="eyebrow">Sessões</p>
      ${dates.map(k => {
        const e = data[k];
        const log = e.treinoLog || [];
        const sets = log.reduce((n, l) => n + l.sets.filter(s => !s.aquecimento).length, 0);
        const x = d(k);
        return `
        <div class="sess-item">
          <button type="button" class="list-btn" data-action="h-toggle" data-date="${k}" aria-expanded="${openHistory === k}">
            <span class="sess-date"><b>${x.getDate()}</b><span>${MONTHS[x.getMonth()]}</span></span>
            <span class="grow"><span class="t">${e.academiaTreino ? 'Treino ' + escapeHtml(e.academiaTreino) : 'Academia'}</span>
              <span class="s">${log.length ? log.length + ' exercícios · ' + sets + ' séries' : 'sem séries registradas'}</span></span>
            ${ICON.chevron}
          </button>
          ${openHistory === k ? sessionDetailsHtml(k, e, exById) : ''}
        </div>`;
      }).join('')}
      ${all.length > dates.length ? `<button type="button" class="btn-secondary" data-action="h-more">Mostrar mais</button>` : ''}
    </div>` : '<div class="empty">Nenhum treino registrado ainda.</div>'}`;
}

// ═══ PLANO ═══
function planExHtml(t, exById) {
  const ex = exById.get(t.exercicioId);
  const nome = ex ? escapeHtml(ex.nome) : 'Exercício removido';
  const meta = t.aquecimento === 'so'
    ? 'só aquecimento'
    : `${t.series}×${t.repeticoes}${t.pesoInicial != null ? ' · ' + String(t.pesoInicial).replace('.', ',') : ''}${t.aquecimento === 'auto' ? ' · aq auto' : ''}`;
  return `<div class="plan-ex"><span>${nome}</span><span>${meta}</span></div>`;
}

function renderPlano() {
  const plan = loadWorkoutPlans().find(p => !p.arquivado);
  const exById = new Map(loadExercises().map(e => [e.id, e]));
  const settings = loadSettings();
  const sync = loadSync();
  const pending = unsyncedCount();
  const fmtWhen = ms => ms ? fmtDate(fmtISO(new Date(ms))) : 'nunca';

  view.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:4px">
      <p class="eyebrow">Plano atual</p>
      <h1 class="h1">${plan ? escapeHtml(plan.nome) : 'Plano'}</h1>
    </div>
    ${plan ? activeWorkoutDays().map(t => `
      <div class="plan-day">
        <h3>Treino ${escapeHtml(t.nome)}</h3>
        ${getTreinoGroups(t.nome).map(g => g.length > 1
          ? `<div class="plan-grp">${g.map(x => planExHtml(x, exById)).join('')}</div>`
          : planExHtml(g[0], exById)).join('')}
      </div>`).join('') : '<div class="empty">Nenhum plano importado.</div>'}

    <div class="section">
      <p class="eyebrow">Descanso padrão</p>
      <div class="chips">
        ${[60, 90, 120, 180].map(s => `<button type="button" class="chip${settings.descanso === s ? ' active' : ''}" data-action="h-rest" data-s="${s}" aria-pressed="${settings.descanso === s}">${s < 120 ? s + 's' : s / 60 + ' min'}</button>`).join('')}
      </div>
    </div>

    <div class="section">
      <p class="eyebrow">Dados</p>
      <div class="card">
        <button type="button" class="btn-primary" data-action="h-export">Enviar para o computador${pending ? ` (${pending} novo${pending > 1 ? 's' : ''})` : ''}</button>
        <button type="button" class="btn-secondary" data-action="h-import">Importar do computador</button>
        <div class="kv"><span>Última importação</span><span>${fmtWhen(sync.lastImportAt)}</span></div>
        <div class="kv"><span>Último envio</span><span>${fmtWhen(sync.lastExportAt)}</span></div>
        <p class="fine">Enviar gera um arquivo só com os treinos registrados no celular; no computador, use Importar JSON. Importar traz plano, exercícios e histórico do arquivo exportado no dashboard — o plano do celular é substituído pelo do arquivo.</p>
      </div>
      <p class="fine" id="persist-note"></p>
      <p class="fine">Versão ${APP_VERSION}</p>
    </div>`;

  if (navigator.storage && navigator.storage.persisted) {
    navigator.storage.persisted().then(p => {
      const el = document.getElementById('persist-note');
      if (el) el.textContent = p ? 'Armazenamento protegido: o Android não apaga estes dados para liberar espaço.' : 'Armazenamento ainda não protegido — salvar um treino pede a proteção.';
    });
  }
}

// ═══ EVENTS (everything outside an active session) ═══
view.addEventListener('click', e => {
  if (document.body.classList.contains('in-session')) return; // session.js owns those clicks
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const a = btn.dataset.action;
  if (a === 'h-start') begin(btn.dataset.nome);
  else if (a === 'h-resume') go('treino');
  else if (a === 'h-import') document.getElementById('import-file').click();
  else if (a === 'h-toggle') { openHistory = openHistory === btn.dataset.date ? null : btn.dataset.date; renderHistorico(); }
  else if (a === 'h-more') { historyLimit += 20; renderHistorico(); }
  else if (a === 'h-edit') {
    if (!btn.dataset.nome) { showToast('Esse dia não tem treino definido.', true); return; }
    begin(btn.dataset.nome, btn.dataset.date);
  }
  else if (a === 'h-copy') {
    const next = suggestedNextTreino(todayStr());
    const text = next && treinoCheatSheet(next);
    if (!text) { showToast('Nenhum treino cadastrado no plano atual.', true); return; }
    navigator.clipboard.writeText(text).then(() => showToast('Treino ' + next + ' copiado!')).catch(() => showToast('Erro ao copiar.', true));
  }
  else if (a === 'h-rest') { saveSettings({ ...loadSettings(), descanso: +btn.dataset.s }); renderPlano(); }
  else if (a === 'h-export') {
    exportToDesktop()
      .then(sent => {
        if (sent) showToast('Arquivo pronto!');
        else if (Object.keys(loadSync().savedOnPhone).length === 0) showToast('Nada registrado no celular ainda.', true);
        renderPlano();
      })
      .catch(() => showToast('Erro ao exportar.', true));
  }
});

document.getElementById('import-file').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  readImportFile(file)
    .then(({ sessions, exercises }) => { showToast(`Importado: ${sessions} treinos, ${exercises} exercícios`); render(); })
    .catch(() => showToast('Arquivo inválido.', true));
  e.target.value = '';
});

document.getElementById('tabbar').addEventListener('click', e => {
  const t = e.target.closest('[data-tab]');
  if (t) go(t.dataset.tab);
});

initSession(view, () => go('hoje'));

// ═══ KEEP SCREEN ON during a session ═══
let wakeLock = null;
async function syncWakeLock(on) {
  if (!('wakeLock' in navigator)) return;
  try {
    if (on && !wakeLock && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch (err) { wakeLock = null; }
}

// Android drops the wake lock whenever the app is backgrounded; coming
// back also repaints, so the rest timer and Hoje are current.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') render();
});

// ═══ BOOT ═══
if (loadDraft()) { resumeUi(); tab = 'treino'; }
go(tab);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
