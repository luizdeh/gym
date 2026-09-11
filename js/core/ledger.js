import { todayStr } from './dates.js';
import { showToast } from './toast.js';

// Shared list+form+summary controller for simple dated-record trackers
// (medication purchases, car maintenance, therapy sessions). Payments has
// its own controller since it's shaped around due dates, not a plain log.
export function createLedger(cfg) {
  const p = cfg.key;
  let editingId = null;

  function chronological() {
    return [...cfg.load()].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  }

  function render() {
    const records = chronological();
    renderSummary(records);
    renderList(records);
  }

  function renderSummary(records) {
    const el = document.getElementById(`${p}-summary`);
    if (!el) return;
    el.innerHTML = cfg.summary(records).map(s => `
      <div class="ledger-stat">
        <div class="ledger-stat-val">${s.value}</div>
        <div class="ledger-stat-lbl">${s.label}</div>
      </div>`).join('');
  }

  function renderList(records) {
    const el = document.getElementById(`${p}-list`);
    if (!el) return;
    if (records.length === 0) {
      el.innerHTML = `<div class="ledger-empty">${cfg.emptyText}</div>`;
      return;
    }
    el.innerHTML = [...records].reverse().map(r => {
      const idx = records.indexOf(r);
      const prev = idx > 0 ? records[idx - 1] : null;
      return cfg.rowHtml(r, prev);
    }).join('');
  }

  function clearForm() {
    editingId = null;
    document.getElementById(`${p}-f-date`).value = todayStr();
    cfg.fields.forEach(f => { document.getElementById(`${p}-f-${f.id}`).value = ''; });
  }

  function fillForm(rec) {
    document.getElementById(`${p}-f-date`).value = rec.date;
    cfg.fields.forEach(f => { document.getElementById(`${p}-f-${f.id}`).value = rec[f.id] ?? ''; });
  }

  function toggleForm() {
    const form = document.getElementById(`${p}-form`);
    const opening = form.style.display === 'none';
    form.style.display = opening ? '' : 'none';
    if (opening) clearForm();
  }

  function editRecord(id) {
    const rec = cfg.load().find(r => r.id === id);
    if (!rec) return;
    editingId = id;
    fillForm(rec);
    document.getElementById(`${p}-form`).style.display = '';
  }

  function saveRecord() {
    const date = document.getElementById(`${p}-f-date`).value;
    if (!date) { showToast('Escolha uma data.', true); return; }
    const rec = { id: editingId ?? Date.now(), date };
    for (const f of cfg.fields) {
      const raw = document.getElementById(`${p}-f-${f.id}`).value.trim();
      if (f.required && !raw) { showToast(`Preencha "${f.label}".`, true); return; }
      rec[f.id] = f.type === 'number' ? (raw === '' ? null : parseFloat(raw)) : raw;
    }
    const data = cfg.load();
    const wasEditing = editingId != null;
    if (wasEditing) {
      const idx = data.findIndex(r => r.id === editingId);
      if (idx !== -1) data[idx] = rec;
    } else {
      data.push(rec);
    }
    cfg.save(data);
    toggleForm();
    render();
    showToast(wasEditing ? 'Atualizado!' : 'Registrado!');
  }

  function deleteRecord(id) {
    if (!confirm('Remover este registro?')) return;
    cfg.save(cfg.load().filter(r => r.id !== id));
    render();
    showToast('Removido.');
  }

  function fieldHtml(f) {
    const attrs = [
      f.step != null ? `step="${f.step}"` : '',
      f.min  != null ? `min="${f.min}"`   : '',
    ].join(' ');
    return `
      <div class="trade-form-group${f.full ? ' full' : ''}">
        <label class="trade-label">${f.label}</label>
        ${f.type === 'textarea'
          ? `<textarea class="trade-input" id="${p}-f-${f.id}" rows="2" placeholder="${f.placeholder || ''}"></textarea>`
          : `<input type="${f.type}" class="trade-input" id="${p}-f-${f.id}" placeholder="${f.placeholder || ''}" ${attrs}>`}
      </div>`;
  }

  function mount(containerId) {
    const el = document.getElementById(containerId);
    el.innerHTML = `
      <div class="ledger-summary" id="${p}-summary"></div>
      <div class="ledger-list" id="${p}-list"></div>
      <button class="ledger-add-btn" data-action="toggle"><i class="ti ti-plus"></i> Novo registro</button>
      <div class="ledger-form" id="${p}-form" style="display:none">
        <div class="trade-form-grid">
          <div class="trade-form-group">
            <label class="trade-label">Data</label>
            <input type="date" class="trade-input" id="${p}-f-date">
          </div>
          ${cfg.fields.map(fieldHtml).join('')}
        </div>
        <div class="btn-row">
          <button class="btn-save" data-action="add">Salvar</button>
          <button class="btn-cancel" data-action="toggle">Cancelar</button>
        </div>
      </div>`;
    el.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'toggle') toggleForm();
      else if (btn.dataset.action === 'add') saveRecord();
      else if (btn.dataset.action === 'edit') editRecord(Number(btn.dataset.id));
      else if (btn.dataset.action === 'delete') deleteRecord(Number(btn.dataset.id));
    });
    document.getElementById(`${p}-f-date`).value = todayStr();
    render();
  }

  return { mount, render };
}
