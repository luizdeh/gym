import {
  loadExercises, saveExercises, loadWorkoutDays, saveWorkoutDays,
  loadWorkoutPlans, saveWorkoutPlans, loadEquipamentos, saveEquipamentos,
} from '../core/storage.js';
import { todayStr, fmtDate } from '../core/dates.js';
import { showToast } from '../core/toast.js';

let exEditingId = null;
let exAddingNew = false;
let eqEditingId = null;
let eqAddingNew = false;
let dayEditingId = null;
let dayAddingNew = false;
let planEditingId = null;
const expandedArchivedIds = new Set();

// ═══ COLLAPSIBLE SECTIONS (Equipamentos / Exercícios) ═══
// Collapsed by default to keep the plan/dias de treino cards front and
// center; auto-expand when adding/editing so the form is visible.

function toggleCollapsible(key) {
  const header = document.querySelector(`[data-action="${key === 'equipamentos' ? 'eq' : 'ex'}-toggle-collapse"]`);
  const body = document.getElementById(`${key}-body`);
  const open = body.style.display !== 'none';
  body.style.display = open ? 'none' : '';
  header.classList.toggle('open', !open);
}

function expandCollapsible(key) {
  const header = document.querySelector(`[data-action="${key === 'equipamentos' ? 'eq' : 'ex'}-toggle-collapse"]`);
  const body = document.getElementById(`${key}-body`);
  body.style.display = '';
  header.classList.add('open');
}

// ═══ EQUIPAMENTOS ═══
// A physical machine whose load isn't tracked per-exercise but per-slot: an
// exercise points at one of these (equipamentoId) instead of carrying its
// own unit, so when the gym swaps a machine out, editing the one equipamento
// entry (name/unit) updates every exercise that uses it — no per-exercise
// retagging.

function equipamentoRowHtml(eq) {
  return `
    <div class="ledger-row">
      <div class="ledger-row-main">
        <div class="ledger-row-title">${eq.nome} <span class="ex-unit-tag">${eq.unidade === 'pos' ? 'pino' : 'kg'}</span></div>
      </div>
      <button class="trade-row-edit" data-action="eq-edit" data-id="${eq.id}" title="Editar"><i class="ti ti-pencil"></i></button>
      <button class="trade-row-del" data-action="eq-delete" data-id="${eq.id}" title="Remover"><i class="ti ti-trash"></i></button>
    </div>`;
}

function equipamentoFormHtml(eq) {
  const unidade = eq && eq.unidade === 'pos' ? 'pos' : 'kg';
  return `
    <div class="ledger-form">
      <div class="trade-form-group full">
        <label class="trade-label">Nome do equipamento</label>
        <input type="text" class="trade-input" id="eq-f-nome" placeholder="ex: Puxada / Remada" value="${eq ? eq.nome : ''}">
      </div>
      <div class="trade-form-group full">
        <label class="trade-label">Unidade de carga</label>
        <div class="wlog-flags">
          <button type="button" class="wlog-flag-btn${unidade === 'kg' ? ' active' : ''}" data-action="eq-set-unidade" data-unidade="kg">KG</button>
          <button type="button" class="wlog-flag-btn${unidade === 'pos' ? ' active' : ''}" data-action="eq-set-unidade" data-unidade="pos" title="Posição do pino, para máquinas sem peso em kg marcado">POS</button>
        </div>
        <input type="hidden" id="eq-f-unidade" value="${unidade}">
      </div>
      <div class="btn-row">
        <button class="btn-save" data-action="eq-save" data-id="${eq ? eq.id : ''}">Salvar</button>
        <button class="btn-cancel" data-action="eq-cancel">Cancelar</button>
      </div>
    </div>`;
}

export function renderEquipamentos() {
  const el = document.getElementById('equipamentos-list');
  if (!el) return;
  const items = loadEquipamentos();
  if (items.length === 0 && !eqAddingNew) {
    el.innerHTML = `<div class="ledger-empty">Nenhum equipamento cadastrado.</div>`;
    return;
  }
  const newHtml = eqAddingNew ? equipamentoFormHtml(null) : '';
  el.innerHTML = newHtml + items.map(eq => eq.id === eqEditingId ? equipamentoFormHtml(eq) : equipamentoRowHtml(eq)).join('');
}

function saveEquipamento(id) {
  const nome = document.getElementById('eq-f-nome').value.trim();
  if (!nome) { showToast('Dê um nome ao equipamento.', true); return; }
  const unidade = document.getElementById('eq-f-unidade').value === 'pos' ? 'pos' : 'kg';
  const equipamentos = loadEquipamentos();
  if (id) {
    const eq = equipamentos.find(x => x.id === id);
    if (eq) { eq.nome = nome; eq.unidade = unidade; }
  } else {
    equipamentos.push({ id: Date.now(), nome, unidade });
  }
  saveEquipamentos(equipamentos);
  eqEditingId = null;
  eqAddingNew = false;
  renderEquipamentos();
  renderExercicios();
  showToast(id ? 'Equipamento atualizado!' : 'Equipamento criado!');
}

function deleteEquipamento(id) {
  if (!confirm('Remover este equipamento? Exercícios vinculados a ele passarão a usar peso livre (kg).')) return;
  saveEquipamentos(loadEquipamentos().filter(eq => eq.id !== id));
  const exercises = loadExercises();
  exercises.forEach(e => { if (e.equipamentoId === id) e.equipamentoId = null; });
  saveExercises(exercises);
  renderEquipamentos();
  renderExercicios();
  showToast('Equipamento removido.');
}

// ═══ EXERCÍCIOS ═══

function exerciseRowHtml(e) {
  const eq = e.equipamentoId ? loadEquipamentos().find(q => q.id === e.equipamentoId) : null;
  return `
    <div class="ledger-row">
      <div class="ledger-row-main">
        <div class="ledger-row-title">${e.nome}${eq ? ` <span class="ex-unit-tag">${eq.nome}</span>` : ''}</div>
      </div>
      <button class="trade-row-edit" data-action="ex-edit" data-id="${e.id}" title="Editar"><i class="ti ti-pencil"></i></button>
      <button class="trade-row-del" data-action="ex-delete" data-id="${e.id}" title="Remover"><i class="ti ti-trash"></i></button>
    </div>`;
}

function exerciseFormHtml(e) {
  const equipamentos = loadEquipamentos();
  return `
    <div class="ledger-form">
      <div class="trade-form-group full">
        <label class="trade-label">Nome do exercício</label>
        <input type="text" class="trade-input" id="ex-f-nome" placeholder="ex: Levantamento terra" value="${e ? e.nome : ''}">
      </div>
      <div class="trade-form-group full">
        <label class="trade-label">Equipamento (opcional)</label>
        <select class="trade-input" id="ex-f-equipamento">
          <option value="">Nenhum (peso livre)</option>
          ${equipamentos.map(eq => `<option value="${eq.id}" ${e && e.equipamentoId === eq.id ? 'selected' : ''}>${eq.nome}</option>`).join('')}
        </select>
      </div>
      <div class="btn-row">
        <button class="btn-save" data-action="ex-save" data-id="${e ? e.id : ''}">Salvar</button>
        <button class="btn-cancel" data-action="ex-cancel">Cancelar</button>
      </div>
    </div>`;
}

export function renderExercicios() {
  const el = document.getElementById('exercicios-list');
  if (!el) return;
  const items = loadExercises();
  if (items.length === 0 && !exAddingNew) {
    el.innerHTML = `<div class="ledger-empty">Nenhum exercício cadastrado.</div>`;
    return;
  }
  const newHtml = exAddingNew ? exerciseFormHtml(null) : '';
  el.innerHTML = newHtml + items.map(e => e.id === exEditingId ? exerciseFormHtml(e) : exerciseRowHtml(e)).join('');
}

function saveExercise(id) {
  const nome = document.getElementById('ex-f-nome').value.trim();
  if (!nome) { showToast('Dê um nome ao exercício.', true); return; }
  const equipamentoId = Number(document.getElementById('ex-f-equipamento').value) || null;
  const exercises = loadExercises();
  if (id) {
    const e = exercises.find(x => x.id === id);
    if (e) { e.nome = nome; e.equipamentoId = equipamentoId; }
  } else {
    exercises.push({ id: Date.now(), nome, equipamentoId });
  }
  saveExercises(exercises);
  exEditingId = null;
  exAddingNew = false;
  renderExercicios();
  renderWorkoutDays();
  showToast(id ? 'Exercício atualizado!' : 'Exercício criado!');
}

function deleteExercise(id) {
  if (!confirm('Remover este exercício? Ele será removido de todos os treinos.')) return;
  saveExercises(loadExercises().filter(e => e.id !== id));
  const days = loadWorkoutDays();
  days.forEach(d => {
    d.exercicios = toGroups(d.exercicios)
      .map(g => g.filter(x => x.exercicioId !== id))
      .filter(g => g.length > 0);
  });
  saveWorkoutDays(days);
  renderExercicios();
  renderWorkoutDays();
  renderArchivedPlans();
  showToast('Exercício removido.');
}

// ═══ PLANO ATIVO ═══
// The active plan is the one workout plan (nome + a few named days like
// A/B/C/D) currently being run. Only one is active at a time; archiving it
// snapshots it into history and clears the slate for a new plan.

function getActivePlan() {
  return loadWorkoutPlans().find(p => !p.arquivado) || null;
}

function planHeaderHtml() {
  const plan = getActivePlan();
  if (!plan) {
    return `
      <div class="wd-card">
        <div class="trade-form-group full">
          <label class="trade-label">Nome do plano de treino atual</label>
          <input type="text" class="trade-input" id="plan-f-nome" placeholder="ex: Upper/Lower 2026">
        </div>
        <div class="btn-row"><button class="btn-save" data-action="plan-create">Criar plano</button></div>
      </div>`;
  }
  if (planEditingId === plan.id) {
    return `
      <div class="wd-card">
        <div class="trade-form-group full">
          <label class="trade-label">Nome do plano</label>
          <input type="text" class="trade-input" id="plan-f-nome" value="${plan.nome}">
        </div>
        <div class="btn-row">
          <button class="btn-save" data-action="plan-rename-save" data-id="${plan.id}">Salvar</button>
          <button class="btn-cancel" data-action="plan-rename-cancel">Cancelar</button>
        </div>
      </div>`;
  }
  return `
    <div class="plan-header-row">
      <div>
        <p class="section-title" style="margin-bottom:2px">Plano atual</p>
        <div class="plan-name">${plan.nome}</div>
      </div>
      <div class="plan-header-actions">
        <button class="trade-row-edit" data-action="plan-rename" data-id="${plan.id}" title="Renomear"><i class="ti ti-pencil"></i></button>
        <button class="btn-tags" data-action="plan-archive" data-id="${plan.id}">ARQUIVAR</button>
      </div>
    </div>`;
}

function renderPlanHeader() {
  const el = document.getElementById('plan-header');
  if (!el) return;
  el.innerHTML = planHeaderHtml();
  const hasActive = !!getActivePlan();
  document.getElementById('workout-days-header').style.display = hasActive ? '' : 'none';
  document.getElementById('workout-days-list').style.display = hasActive ? '' : 'none';
}

function createPlan(nome) {
  const plans = loadWorkoutPlans();
  const plan = { id: Date.now(), nome, arquivado: false };
  plans.push(plan);
  saveWorkoutPlans(plans);
  // Any pre-existing days without a plan (created before plans existed)
  // are adopted into the first plan the user names.
  const days = loadWorkoutDays();
  let migrated = false;
  days.forEach(d => { if (d.planoId == null) { d.planoId = plan.id; migrated = true; } });
  if (migrated) saveWorkoutDays(days);
}

function renamePlan(id, nome) {
  const plans = loadWorkoutPlans();
  const p = plans.find(x => x.id === id);
  if (p) p.nome = nome;
  saveWorkoutPlans(plans);
}

function archivePlan(id) {
  if (!confirm('Arquivar este plano? Os dias de treino atuais saem de uso e você poderá criar um novo plano.')) return;
  const plans = loadWorkoutPlans();
  const p = plans.find(x => x.id === id);
  if (p) { p.arquivado = true; p.arquivadoEm = todayStr(); }
  saveWorkoutPlans(plans);
  renderPlanSection();
  showToast('Plano arquivado.');
}

function deleteArchivedPlan(id) {
  if (!confirm('Remover este plano arquivado e os treinos dele para sempre?')) return;
  saveWorkoutPlans(loadWorkoutPlans().filter(p => p.id !== id));
  saveWorkoutDays(loadWorkoutDays().filter(d => d.planoId !== id));
  expandedArchivedIds.delete(id);
  renderArchivedPlans();
  showToast('Removido.');
}

function archivedPlanCardHtml(plan) {
  const expanded = expandedArchivedIds.has(plan.id);
  const days = loadWorkoutDays().filter(d => d.planoId === plan.id);
  const daysHtml = expanded
    ? days.map(d => `<div class="wd-card" style="margin-bottom:6px"><div class="ledger-row-title">Treino ${d.nome}</div>${dayExerciseListHtml(d)}</div>`).join('') || '<div class="ledger-empty">Sem dias de treino.</div>'
    : '';
  return `
    <div class="wd-card">
      <div class="wd-card-top" data-action="plan-toggle" data-id="${plan.id}" style="cursor:pointer">
        <div>
          <div class="ledger-row-title">${plan.nome}</div>
          <div class="ledger-row-sub">Arquivado em ${fmtDate(plan.arquivadoEm)} · ${days.length} treino(s)</div>
        </div>
        <button class="trade-row-del" data-action="plan-delete" data-id="${plan.id}" title="Remover"><i class="ti ti-trash"></i></button>
      </div>
      ${daysHtml}
    </div>`;
}

export function renderArchivedPlans() {
  const el = document.getElementById('archived-plans-list');
  if (!el) return;
  const plans = loadWorkoutPlans().filter(p => p.arquivado);
  if (plans.length === 0) {
    el.innerHTML = `<div class="ledger-empty">Nenhum plano arquivado.</div>`;
    return;
  }
  el.innerHTML = plans.map(archivedPlanCardHtml).join('');
}

// ═══ DIAS DE TREINO ═══
// `exercicios` is stored as an array of groups, where each group is an
// array of 1+ {exercicioId, series, repeticoes, pesoInicial?, aquecimento?}.
// A group with 2+ entries is a superset (performed back-to-back with no
// rest between them). pesoInicial pre-fills the working sets until this
// Treino has its own history for the exercise. aquecimento is 'auto'
// (generate 3 ramp sets from the working weight) or 'so' (warm-up-only
// entry, series 0 — e.g. pulldowns before pull-ups); absent means copy
// last session's warm-ups. See prefillTreino() in today.js.
// Days saved before supersets existed have a flat array of entries —
// toGroups() treats each of those as its own single-exercise group.

function toGroups(exercicios) {
  if (!exercicios || exercicios.length === 0) return [];
  return Array.isArray(exercicios[0]) ? exercicios : exercicios.map(x => [x]);
}

function dayRowFieldsHtml(row, allExercises) {
  const so = row.aquecimento === 'so';
  return `
    <div class="wd-row">
      <div class="wd-row-main">
        <select class="trade-input wd-row-exercicio">
          ${allExercises.map(e => `<option value="${e.id}" ${row.exercicioId === e.id ? 'selected' : ''}>${e.nome}</option>`).join('')}
        </select>
        <input type="number" class="trade-input wd-row-series" placeholder="Séries" min="1" step="1" value="${so ? '' : (row.series != null ? row.series : '')}" ${so ? 'disabled' : ''}>
        <input type="number" class="trade-input wd-row-reps" placeholder="Reps" min="1" step="1" value="${so ? '' : (row.repeticoes != null ? row.repeticoes : '')}" ${so ? 'disabled' : ''}>
        <button type="button" class="trade-row-del" data-action="wd-remove-row" title="Remover"><i class="ti ti-trash"></i></button>
      </div>
      <div class="wd-row-extra">
        <input type="number" class="trade-input wd-row-peso" placeholder="Peso inicial" min="0" step="0.5" value="${so || row.pesoInicial == null ? '' : row.pesoInicial}" ${so ? 'disabled' : ''}>
        <div class="wlog-flags">
          <button type="button" class="wlog-flag-btn wd-aq-btn${row.aquecimento === 'auto' ? ' active' : ''}" data-action="wd-set-aq" data-aq="auto" title="Gerar 3 séries de aquecimento (40/60/80% do peso de trabalho)">AQ AUTO</button>
          <button type="button" class="wlog-flag-btn wd-aq-btn${so ? ' active' : ''}" data-action="wd-set-aq" data-aq="so" title="Só aquecimento, sem séries de trabalho (ex: puxada antes da barra)">SÓ AQ</button>
        </div>
      </div>
    </div>`;
}

function dayGroupHtml(group, allExercises, groupIdx, isFirst, isLast) {
  const isSuperset = group.length > 1;
  return `
    <div class="wd-group-wrap">
      <div class="wd-group-move">
        <button type="button" class="wd-move-btn" data-action="wd-move-group" data-dir="-1" data-group-idx="${groupIdx}" title="Mover para cima" ${isFirst ? 'disabled' : ''}><i class="ti ti-chevron-up"></i></button>
        <button type="button" class="wd-move-btn" data-action="wd-move-group" data-dir="1" data-group-idx="${groupIdx}" title="Mover para baixo" ${isLast ? 'disabled' : ''}><i class="ti ti-chevron-down"></i></button>
      </div>
      <div class="wd-group${isSuperset ? ' wd-group-superset' : ''}">
        ${isSuperset ? `<div class="wd-superset-label">Superset</div>` : ''}
        ${group.map(row => dayRowFieldsHtml(row, allExercises)).join('')}
        <button type="button" class="wd-superset-btn" data-action="wd-add-to-superset" data-group-idx="${groupIdx}">+ combinar em superset</button>
      </div>
    </div>`;
}

function dayFormGroupsHtml(groups, allExercises) {
  return groups.map((g, i) => dayGroupHtml(g, allExercises, i, i === 0, i === groups.length - 1)).join('');
}

function readDayFormGroups() {
  return Array.from(document.querySelectorAll('#wd-f-rows .wd-group')).map(groupEl =>
    Array.from(groupEl.querySelectorAll('.wd-row')).map(rowEl => ({
      exercicioId: Number(rowEl.querySelector('.wd-row-exercicio').value),
      series: rowEl.querySelector('.wd-row-series').value,
      repeticoes: rowEl.querySelector('.wd-row-reps').value,
      pesoInicial: rowEl.querySelector('.wd-row-peso').value,
      aquecimento: rowEl.querySelector('.wd-aq-btn.active')?.dataset.aq || null,
    }))
  );
}

function rerenderDayFormRows(groups, allExercises) {
  document.getElementById('wd-f-rows').innerHTML = dayFormGroupsHtml(groups, allExercises);
}

function dayExerciseListHtml(d) {
  const allExercises = loadExercises();
  const rows = [];
  toGroups(d.exercicios).forEach(group => {
    group.forEach((x, i) => {
      const ex = allExercises.find(e => e.id === x.exercicioId);
      if (!ex) return;
      const prefix = i > 0 ? '<span class="wd-superset-plus">+</span> ' : '';
      const sets = x.aquecimento === 'so'
        ? 'só aquecimento'
        : `${x.series}x${x.repeticoes}${x.pesoInicial != null ? ` · ${x.pesoInicial}` : ''}${x.aquecimento === 'auto' ? ' · aq auto' : ''}`;
      rows.push(`<div class="wd-exercise-row"><span class="wd-exercise-name">${prefix}${ex.nome}</span><span class="wd-exercise-sets">${sets}</span></div>`);
    });
  });
  return rows.length ? `<div class="wd-exercise-list">${rows.join('')}</div>` : '<div class="ledger-empty">Sem exercícios.</div>';
}

function dayCardHtml(d) {
  return `
    <div class="wd-card" id="wd-card-${d.id}">
      <div class="wd-card-top wd-card-top-centered">
        <div class="wd-card-top-spacer"></div>
        <div class="ledger-row-title">Treino ${d.nome}</div>
        <div class="wd-card-actions">
          <button class="trade-row-edit" data-action="wd-edit" data-id="${d.id}" title="Editar"><i class="ti ti-pencil"></i></button>
          <button class="trade-row-del" data-action="wd-delete" data-id="${d.id}" title="Remover"><i class="ti ti-trash"></i></button>
        </div>
      </div>
      ${dayExerciseListHtml(d)}
    </div>`;
}

function dayFormHtml(d) {
  const allExercises = loadExercises();
  if (allExercises.length === 0) {
    return `
      <div class="wd-card wd-form-card" id="${d ? `wd-card-${d.id}` : 'wd-card-new'}">
        <div class="ledger-empty">Cadastre ao menos um exercício antes de montar um treino.</div>
        <div class="btn-row"><button class="btn-cancel" data-action="wd-cancel">Fechar</button></div>
      </div>`;
  }
  const groups = d && d.exercicios && d.exercicios.length ? toGroups(d.exercicios) : [[{ exercicioId: allExercises[0].id, series: '', repeticoes: '' }]];
  return `
    <div class="wd-card wd-form-card" id="${d ? `wd-card-${d.id}` : 'wd-card-new'}">
      <div class="trade-form-group full">
        <label class="trade-label">Nome do treino</label>
        <input type="text" class="trade-input" id="wd-f-nome" placeholder="ex: A" value="${d ? d.nome : ''}">
      </div>
      <div class="wd-rows" id="wd-f-rows">${dayFormGroupsHtml(groups, allExercises)}</div>
      <button type="button" class="ledger-add-btn" data-action="wd-add-row"><i class="ti ti-plus"></i> Adicionar exercício</button>
      <div class="btn-row">
        <button class="btn-save" data-action="wd-save" data-id="${d ? d.id : ''}">Salvar</button>
        <button class="btn-cancel" data-action="wd-cancel">Cancelar</button>
      </div>
    </div>`;
}

export function renderWorkoutDays() {
  const el = document.getElementById('workout-days-list');
  if (!el) return;
  const plan = getActivePlan();
  if (!plan) { el.innerHTML = ''; return; }
  const items = loadWorkoutDays().filter(d => d.planoId === plan.id);
  if (items.length === 0 && !dayAddingNew) {
    el.innerHTML = `<div class="ledger-empty">Nenhum dia de treino cadastrado.</div>`;
    return;
  }
  const newHtml = dayAddingNew ? dayFormHtml(null) : '';
  el.innerHTML = newHtml + items.map(d => d.id === dayEditingId ? dayFormHtml(d) : dayCardHtml(d)).join('');
}

function saveDay(id) {
  const plan = getActivePlan();
  if (!plan) return;
  const nome = document.getElementById('wd-f-nome').value.trim();
  if (!nome) { showToast('Dê um nome ao treino.', true); return; }
  const exercicios = readDayFormGroups()
    .map(g => g.filter(r => r.exercicioId && (r.aquecimento === 'so' || (r.series && r.repeticoes))))
    .filter(g => g.length > 0)
    .map(g => g.map(r => {
      if (r.aquecimento === 'so') return { exercicioId: r.exercicioId, series: 0, repeticoes: 0, aquecimento: 'so' };
      const row = { exercicioId: r.exercicioId, series: parseInt(r.series), repeticoes: parseInt(r.repeticoes) };
      const peso = parseFloat(r.pesoInicial);
      if (!isNaN(peso)) row.pesoInicial = peso;
      if (r.aquecimento === 'auto') row.aquecimento = 'auto';
      return row;
    }));
  if (exercicios.length === 0) { showToast('Adicione ao menos um exercício com séries e repetições.', true); return; }
  const days = loadWorkoutDays();
  if (id) {
    const d = days.find(x => x.id === id);
    if (d) Object.assign(d, { nome, exercicios });
  } else {
    days.push({ id: Date.now(), nome, exercicios, planoId: plan.id });
  }
  saveWorkoutDays(days);
  dayEditingId = null;
  dayAddingNew = false;
  renderWorkoutDays();
  showToast(id ? 'Treino atualizado!' : 'Treino criado!');
}

function deleteDay(id) {
  if (!confirm('Remover este dia de treino?')) return;
  saveWorkoutDays(loadWorkoutDays().filter(d => d.id !== id));
  renderWorkoutDays();
  showToast('Removido.');
}

export function renderPlanSection() {
  renderPlanHeader();
  renderWorkoutDays();
  renderArchivedPlans();
}

export function renderWorkouts() {
  renderEquipamentos();
  renderExercicios();
  renderPlanSection();
}

export function initWorkouts() {
  const el = document.getElementById('page-treinos');
  el.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = Number(btn.dataset.id) || null;

    if (action === 'ex-new') { exAddingNew = true; exEditingId = null; renderExercicios(); expandCollapsible('exercicios'); }
    else if (action === 'ex-edit') { exEditingId = Number(btn.dataset.id); exAddingNew = false; renderExercicios(); expandCollapsible('exercicios'); }
    else if (action === 'ex-cancel') { exEditingId = null; exAddingNew = false; renderExercicios(); }
    else if (action === 'ex-save') saveExercise(id);
    else if (action === 'ex-delete') deleteExercise(Number(btn.dataset.id));
    else if (action === 'ex-toggle-collapse') toggleCollapsible('exercicios');

    else if (action === 'eq-new') { eqAddingNew = true; eqEditingId = null; renderEquipamentos(); expandCollapsible('equipamentos'); }
    else if (action === 'eq-edit') { eqEditingId = Number(btn.dataset.id); eqAddingNew = false; renderEquipamentos(); expandCollapsible('equipamentos'); }
    else if (action === 'eq-cancel') { eqEditingId = null; eqAddingNew = false; renderEquipamentos(); }
    else if (action === 'eq-save') saveEquipamento(id);
    else if (action === 'eq-delete') deleteEquipamento(Number(btn.dataset.id));
    else if (action === 'eq-set-unidade') {
      document.getElementById('eq-f-unidade').value = btn.dataset.unidade;
      btn.parentElement.querySelectorAll('.wlog-flag-btn').forEach(b => b.classList.toggle('active', b === btn));
    }
    else if (action === 'eq-toggle-collapse') toggleCollapsible('equipamentos');

    else if (action === 'plan-create') {
      const nome = document.getElementById('plan-f-nome').value.trim();
      if (!nome) { showToast('Dê um nome ao plano.', true); return; }
      createPlan(nome);
      renderPlanSection();
      showToast('Plano criado!');
    }
    else if (action === 'plan-rename') { planEditingId = id; renderPlanHeader(); }
    else if (action === 'plan-rename-cancel') { planEditingId = null; renderPlanHeader(); }
    else if (action === 'plan-rename-save') {
      const nome = document.getElementById('plan-f-nome').value.trim();
      if (!nome) { showToast('Dê um nome ao plano.', true); return; }
      renamePlan(id, nome);
      planEditingId = null;
      renderPlanHeader();
      showToast('Plano atualizado!');
    }
    else if (action === 'plan-archive') archivePlan(id);
    else if (action === 'plan-toggle') {
      if (expandedArchivedIds.has(id)) expandedArchivedIds.delete(id); else expandedArchivedIds.add(id);
      renderArchivedPlans();
    }
    else if (action === 'plan-delete') deleteArchivedPlan(id);

    else if (action === 'wd-new') { dayAddingNew = true; dayEditingId = null; renderWorkoutDays(); }
    else if (action === 'wd-edit') { dayEditingId = Number(btn.dataset.id); dayAddingNew = false; renderWorkoutDays(); }
    else if (action === 'wd-cancel') { dayEditingId = null; dayAddingNew = false; renderWorkoutDays(); }
    else if (action === 'wd-save') saveDay(id);
    else if (action === 'wd-delete') deleteDay(Number(btn.dataset.id));
    else if (action === 'wd-add-row') {
      const allExercises = loadExercises();
      const groups = readDayFormGroups();
      groups.push([{ exercicioId: allExercises[0].id, series: '', repeticoes: '' }]);
      rerenderDayFormRows(groups, allExercises);
    }
    else if (action === 'wd-move-group') {
      const allExercises = loadExercises();
      const groups = readDayFormGroups();
      const idx = Number(btn.dataset.groupIdx);
      const targetIdx = idx + Number(btn.dataset.dir);
      if (targetIdx < 0 || targetIdx >= groups.length) return;
      [groups[idx], groups[targetIdx]] = [groups[targetIdx], groups[idx]];
      rerenderDayFormRows(groups, allExercises);
    }
    else if (action === 'wd-add-to-superset') {
      const allExercises = loadExercises();
      const groups = readDayFormGroups();
      const groupIdx = Number(btn.dataset.groupIdx);
      groups[groupIdx].push({ exercicioId: allExercises[0].id, series: '', repeticoes: '' });
      rerenderDayFormRows(groups, allExercises);
    }
    else if (action === 'wd-set-aq') {
      // AQ AUTO / SÓ AQ are mutually exclusive; tapping the active one clears it.
      const rowEl = btn.closest('.wd-row');
      const wasActive = btn.classList.contains('active');
      rowEl.querySelectorAll('.wd-aq-btn').forEach(b => b.classList.remove('active'));
      if (!wasActive) btn.classList.add('active');
      const so = !wasActive && btn.dataset.aq === 'so';
      rowEl.querySelectorAll('.wd-row-series, .wd-row-reps, .wd-row-peso').forEach(inp => {
        inp.disabled = so;
        if (so) inp.value = '';
      });
    }
    else if (action === 'wd-remove-row') {
      const allExercises = loadExercises();
      const groupEl = btn.closest('.wd-group');
      const rowEl = btn.closest('.wd-row');
      const groups = readDayFormGroups();
      const groupIdx = Array.from(document.querySelectorAll('#wd-f-rows .wd-group')).indexOf(groupEl);
      const rowIdx = Array.from(groupEl.querySelectorAll('.wd-row')).indexOf(rowEl);
      groups[groupIdx].splice(rowIdx, 1);
      if (groups[groupIdx].length === 0) groups.splice(groupIdx, 1);
      rerenderDayFormRows(groups, allExercises);
    }
  });
  renderWorkouts();
}
