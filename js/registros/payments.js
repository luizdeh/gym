import { loadPayments, savePayments, loadPaymentTags, savePaymentTags } from '../core/storage.js';
import { todayStr, daysBetween, offsetDate, fmtDate } from '../core/dates.js';
import { showToast } from '../core/toast.js';

const FREQ = { anual: 365, mensal: 30 };
const DUE_SOON_DAYS = 14;
const REMINDER_DAYS = 7;
// Each entry pairs a vivid swatch (for the color picker) with a light tint
// background + dark text of the same hue (for the rendered chip), so the
// chip itself always reads as "light bg, dark complementary text".
export const TAG_COLORS = [
  { swatch: '#ef4444', bg: 'rgba(239,68,68,0.16)',  text: '#b91c1c' },
  { swatch: '#f97316', bg: 'rgba(249,115,22,0.16)', text: '#c2410c' },
  { swatch: '#eab308', bg: 'rgba(234,179,8,0.20)',  text: '#a16207' },
  { swatch: '#22c55e', bg: 'rgba(34,197,94,0.16)',  text: '#15803d' },
  { swatch: '#14b8a6', bg: 'rgba(20,184,166,0.16)', text: '#0f766e' },
  { swatch: '#06b6d4', bg: 'rgba(6,182,212,0.16)',  text: '#0e7490' },
  { swatch: '#3b82f6', bg: 'rgba(59,130,246,0.16)', text: '#1d4ed8' },
  { swatch: '#8b5cf6', bg: 'rgba(139,92,246,0.16)', text: '#6d28d9' },
  { swatch: '#ec4899', bg: 'rgba(236,72,153,0.16)', text: '#be185d' },
  { swatch: '#a3e635', bg: 'rgba(163,230,53,0.22)', text: '#4d7c0f' },
];

function colorInfo(swatch) {
  return TAG_COLORS.find(c => c.swatch === swatch) || TAG_COLORS[0];
}
let editingId = null;
let addingNew = false;
let payingId = null;
const expandedIds = new Set();
let tagsPanelOpen = false;
let tagEditingId = null;
let tagAddingNew = false;

function freqOptionOf(days) {
  if (days === FREQ.anual) return 'anual';
  if (days === FREQ.mensal) return 'mensal';
  return 'personalizado';
}

function statusOf(p) {
  const days = daysBetween(todayStr(), p.proximoVencimento);
  if (days < 0) return { cls: 'overdue', label: `Atrasado (${-days}d)` };
  if (days <= DUE_SOON_DAYS) return { cls: 'soon', label: days === 0 ? 'Vence hoje' : `Vence em ${days}d` };
  return { cls: 'ok', label: 'Em dia' };
}

// Feeds the Hoje-page reminders: a small heads-up starting a week out,
// growing more prominent as the due date arrives or passes.
export function dueReminders() {
  return loadPayments()
    .map(p => {
      const days = daysBetween(todayStr(), p.proximoVencimento);
      const stage = days < 0 ? 'overdue' : days === 0 ? 'due' : days <= REMINDER_DAYS ? 'soon' : null;
      return { p, days, stage };
    })
    .filter(x => x.stage)
    .sort((a, b) => a.p.proximoVencimento.localeCompare(b.p.proximoVencimento));
}

function cardHtml(p, expanded, paying) {
  const st = statusOf(p);
  const allTags = loadPaymentTags();
  const cardTags = (p.tags || []).map(id => allTags.find(t => t.id === id)).filter(Boolean);
  const tagsHtml = cardTags.length
    ? `<div class="pay-card-tags">${cardTags.map(t => { const c = colorInfo(t.cor); return `<span class="tag-chip" style="background:${c.bg};color:${c.text}">${t.nome}</span>`; }).join('')}</div>`
    : '';
  const histEntries = (p.historico || []).slice().reverse().slice(0, 5);
  const histHtml = expanded && histEntries.length
    ? `<p class="pay-card-hist-label">Histórico de pagamentos</p>
       <div class="pay-card-hist">
        ${histEntries.map((h, i) => `
          <div class="pay-hist-row">
            <span>${fmtDate(h.data)}</span>
            ${i === 0 ? `<button class="pay-hist-undo" data-action="undo-pay" data-id="${p.id}" title="Desfazer pagamento"><i class="ti ti-arrow-back-up"></i></button>` : ''}
          </div>`).join('')}
      </div>`
    : '';
  const payHtml = paying
    ? `<div class="pay-pagar-confirm">
         <input type="date" class="trade-input" id="pay-pay-date-${p.id}" value="${todayStr()}">
         <div class="pay-pagar-actions">
           <button class="btn-save" data-action="confirm-pay" data-id="${p.id}">Confirmar</button>
           <button class="trade-row-del" data-action="cancel-pay" title="Cancelar"><i class="ti ti-x"></i></button>
         </div>
       </div>`
    : `<button class="pay-btn-pagar" data-action="toggle-pay" data-id="${p.id}">PAGAR</button>`;
  return `
    <div class="pay-card" id="pay-card-${p.id}">
      <div class="pay-card-info">
        <div class="ledger-row-title">${p.nome}</div>
        <div class="ledger-row-sub">vence ${fmtDate(p.proximoVencimento)}</div>
        ${histHtml}
      </div>
      ${tagsHtml}
      ${payHtml}
      ${p.comentario ? `<div class="pay-card-comment">${p.comentario}</div>` : ''}
      <div class="pay-card-side">
        <span class="pay-badge pay-badge-${st.cls}">${st.label}</span>
        <div class="pay-card-actions">
          <button class="trade-row-edit" data-action="edit" data-id="${p.id}" title="Editar"><i class="ti ti-pencil"></i></button>
          <button class="trade-row-del" data-action="delete" data-id="${p.id}" title="Remover"><i class="ti ti-trash"></i></button>
        </div>
      </div>
    </div>`;
}

// Renders inline in place of the card being edited (or at the top of the
// list for a new entry) instead of a single shared form at the page bottom.
function formCardHtml(p) {
  const freqOpt = p ? freqOptionOf(p.frequenciaDias) : 'anual';
  const allTags = loadPaymentTags();
  const selectedTags = p ? (p.tags || []) : [];
  const tagPickerHtml = allTags.length
    ? allTags.map(t => { const c = colorInfo(t.cor); return `<button type="button" class="tag-chip tag-chip-pick${selectedTags.includes(t.id) ? ' selected' : ''}" data-action="toggle-tag-pick" data-tag-id="${t.id}" style="background:${c.bg};color:${c.text}">${t.nome}</button>`; }).join('')
    : `<span class="ledger-empty" style="padding:0">Nenhuma tag criada ainda.</span>`;
  return `
    <div class="pay-card pay-form-card" id="${p ? `pay-card-${p.id}` : 'pay-card-new'}">
      <div class="trade-form-grid">
        <div class="trade-form-group full">
          <label class="trade-label">Nome</label>
          <input type="text" class="trade-input" id="pay-f-nome" placeholder="ex: IPVA" value="${p ? p.nome : ''}">
        </div>
        <div class="trade-form-group full">
          <label class="trade-label">Tags</label>
          <div class="tag-picker" id="pay-f-tags">${tagPickerHtml}</div>
        </div>
        <div class="trade-form-group">
          <label class="trade-label">Frequência</label>
          <select class="trade-input" id="pay-f-freq" data-action="freq-change">
            <option value="anual" ${freqOpt === 'anual' ? 'selected' : ''}>Anual</option>
            <option value="mensal" ${freqOpt === 'mensal' ? 'selected' : ''}>Mensal</option>
            <option value="personalizado" ${freqOpt === 'personalizado' ? 'selected' : ''}>Personalizada (dias)</option>
          </select>
        </div>
        <div class="trade-form-group" id="pay-custom-wrap" style="display:${freqOpt === 'personalizado' ? '' : 'none'}">
          <label class="trade-label">A cada quantos dias</label>
          <input type="number" class="trade-input" id="pay-f-custom" min="1" step="1" value="${p && freqOpt === 'personalizado' ? p.frequenciaDias : ''}">
        </div>
        <div class="trade-form-group">
          <label class="trade-label">Próximo vencimento</label>
          <input type="date" class="trade-input" id="pay-f-data" value="${p ? p.proximoVencimento : todayStr()}">
        </div>
        <div class="trade-form-group full">
          <label class="trade-label">Comentário</label>
          <textarea class="trade-input" id="pay-f-comentario" rows="2" placeholder="Opcional">${p && p.comentario ? p.comentario : ''}</textarea>
        </div>
      </div>
      <div class="btn-row">
        <button class="btn-save" data-action="save">Salvar</button>
        <button class="btn-cancel" data-action="cancel">Cancelar</button>
      </div>
    </div>`;
}

export function renderPayments() {
  const el = document.getElementById('pay-list');
  if (!el) return;
  const items = [...loadPayments()].sort((a, b) => a.proximoVencimento.localeCompare(b.proximoVencimento));
  if (items.length === 0 && !addingNew) {
    el.innerHTML = `<div class="ledger-empty">Nenhum pagamento periódico cadastrado.</div>`;
    return;
  }
  const newHtml = addingNew ? formCardHtml(null) : '';
  el.innerHTML = newHtml + items.map(p => p.id === editingId
    ? formCardHtml(p)
    : cardHtml(p, expandedIds.has(p.id), payingId === p.id)
  ).join('');
}

export function toggleNewPayment() {
  addingNew = !addingNew;
  editingId = null;
  renderPayments();
}

function editPayment(id) {
  editingId = id;
  addingNew = false;
  renderPayments();
}

function cancelForm() {
  editingId = null;
  addingNew = false;
  renderPayments();
}

function savePayment() {
  const nome = document.getElementById('pay-f-nome').value.trim();
  const freq = document.getElementById('pay-f-freq').value;
  const customDays = parseInt(document.getElementById('pay-f-custom').value) || null;
  const data = document.getElementById('pay-f-data').value;
  const comentario = document.getElementById('pay-f-comentario').value.trim();
  const tags = Array.from(document.querySelectorAll('#pay-f-tags .tag-chip-pick.selected')).map(el => Number(el.dataset.tagId));
  if (!nome) { showToast('Dê um nome ao pagamento.', true); return; }
  if (!data) { showToast('Escolha a próxima data de vencimento.', true); return; }
  const frequenciaDias = freq === 'personalizado' ? customDays : FREQ[freq];
  if (!frequenciaDias) { showToast('Informe a frequência em dias.', true); return; }
  const payments = loadPayments();
  const wasEditing = editingId != null;
  if (wasEditing) {
    const p = payments.find(x => x.id === editingId);
    if (p) Object.assign(p, { nome, frequenciaDias, proximoVencimento: data, comentario, tags });
  } else {
    payments.push({ id: Date.now(), nome, frequenciaDias, proximoVencimento: data, historico: [], comentario, tags });
  }
  savePayments(payments);
  editingId = null;
  addingNew = false;
  renderPayments();
  showToast(wasEditing ? 'Atualizado!' : 'Pagamento cadastrado!');
}

function toggleHist(id) {
  if (expandedIds.has(id)) expandedIds.delete(id); else expandedIds.add(id);
  renderPayments();
}

function confirmPay(id) {
  const dateInput = document.getElementById('pay-pay-date-' + id);
  const date = dateInput ? dateInput.value : '';
  if (!date) { showToast('Escolha uma data.', true); return; }
  const payments = loadPayments();
  const p = payments.find(x => x.id === id);
  if (!p) return;
  p.historico = p.historico || [];
  p.historico.push({ data: date });
  p.proximoVencimento = offsetDate(p.proximoVencimento, p.frequenciaDias);
  savePayments(payments);
  payingId = null;
  renderPayments();
  showToast('Pagamento registrado!');
}

function undoPay(id) {
  const payments = loadPayments();
  const p = payments.find(x => x.id === id);
  if (!p || !p.historico || !p.historico.length) return;
  p.historico.pop();
  p.proximoVencimento = offsetDate(p.proximoVencimento, -p.frequenciaDias);
  savePayments(payments);
  renderPayments();
  showToast('Pagamento desfeito.');
}

function deletePayment(id) {
  if (!confirm('Remover este pagamento periódico?')) return;
  savePayments(loadPayments().filter(p => p.id !== id));
  renderPayments();
  showToast('Removido.');
}

function tagRowHtml(t) {
  const c = colorInfo(t.cor);
  return `
    <div class="tag-row">
      <span class="tag-chip" style="background:${c.bg};color:${c.text}">${t.nome}</span>
      <div class="tag-row-actions">
        <button class="trade-row-edit" data-action="tag-edit" data-id="${t.id}" title="Editar"><i class="ti ti-pencil"></i></button>
        <button class="trade-row-del" data-action="tag-delete" data-id="${t.id}" title="Remover"><i class="ti ti-trash"></i></button>
      </div>
    </div>`;
}

function tagFormHtml(t) {
  const selected = t ? t.cor : TAG_COLORS[0].swatch;
  return `
    <div class="tag-form">
      <input type="text" class="trade-input" id="tag-f-nome" placeholder="Nome da tag" value="${t ? t.nome : ''}">
      <div class="tag-color-swatches" id="tag-f-swatches">
        ${TAG_COLORS.map(c => `<button type="button" class="tag-swatch${c.swatch === selected ? ' selected' : ''}" data-action="tag-pick-color" data-color="${c.swatch}" style="background:${c.swatch}"></button>`).join('')}
      </div>
      <input type="hidden" id="tag-f-color" value="${selected}">
      <div class="btn-row">
        <button class="btn-save" data-action="tag-save" data-id="${t ? t.id : ''}">Salvar</button>
        <button class="btn-cancel" data-action="tag-cancel">Cancelar</button>
      </div>
    </div>`;
}

export function renderTagsPanel() {
  const el = document.getElementById('tags-panel');
  if (!el) return;
  if (!tagsPanelOpen) { el.innerHTML = ''; return; }
  const tags = loadPaymentTags();
  const rows = tags.map(t => t.id === tagEditingId ? tagFormHtml(t) : tagRowHtml(t)).join('');
  el.innerHTML = `
    <div class="tags-panel-box">
      <p class="section-title">Tags</p>
      <div class="tags-panel-list">${rows || '<div class="ledger-empty">Nenhuma tag criada.</div>'}</div>
      ${tagAddingNew ? tagFormHtml(null) : `<button class="ledger-add-btn" data-action="tag-new"><i class="ti ti-plus"></i> Nova tag</button>`}
    </div>`;
}

export function toggleTagsPanel() {
  tagsPanelOpen = !tagsPanelOpen;
  tagEditingId = null;
  tagAddingNew = false;
  renderTagsPanel();
}

function saveTag(id) {
  const nome = document.getElementById('tag-f-nome').value.trim();
  const cor = document.getElementById('tag-f-color').value;
  if (!nome) { showToast('Dê um nome à tag.', true); return; }
  const tags = loadPaymentTags();
  if (id) {
    const t = tags.find(x => x.id === id);
    if (t) Object.assign(t, { nome, cor });
  } else {
    tags.push({ id: Date.now(), nome, cor });
  }
  savePaymentTags(tags);
  tagEditingId = null;
  tagAddingNew = false;
  renderTagsPanel();
  renderPayments();
  showToast(id ? 'Tag atualizada!' : 'Tag criada!');
}

function deleteTag(id) {
  if (!confirm('Remover esta tag? Ela será removida de todos os pagamentos.')) return;
  savePaymentTags(loadPaymentTags().filter(t => t.id !== id));
  const payments = loadPayments();
  payments.forEach(p => { if (p.tags) p.tags = p.tags.filter(tid => tid !== id); });
  savePayments(payments);
  renderTagsPanel();
  renderPayments();
  showToast('Tag removida.');
}

export function mountTagsPanel(containerId) {
  const el = document.getElementById(containerId);
  el.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id) || null;
    if (btn.dataset.action === 'tag-new') { tagAddingNew = true; tagEditingId = null; renderTagsPanel(); }
    else if (btn.dataset.action === 'tag-edit') { tagEditingId = Number(btn.dataset.id); tagAddingNew = false; renderTagsPanel(); }
    else if (btn.dataset.action === 'tag-cancel') { tagEditingId = null; tagAddingNew = false; renderTagsPanel(); }
    else if (btn.dataset.action === 'tag-save') saveTag(id);
    else if (btn.dataset.action === 'tag-delete') deleteTag(Number(btn.dataset.id));
    else if (btn.dataset.action === 'tag-pick-color') {
      document.getElementById('tag-f-color').value = btn.dataset.color;
      document.getElementById('tag-f-swatches').querySelectorAll('.tag-swatch').forEach(s => s.classList.remove('selected'));
      btn.classList.add('selected');
    }
  });
}

export function mountPayments(containerId) {
  const el = document.getElementById(containerId);
  el.innerHTML = `<div class="ledger-list" id="pay-list"></div>`;
  el.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (btn) {
      const id = Number(btn.dataset.id);
      if (btn.dataset.action === 'save') savePayment();
      else if (btn.dataset.action === 'cancel') cancelForm();
      else if (btn.dataset.action === 'edit') editPayment(id);
      else if (btn.dataset.action === 'delete') deletePayment(id);
      else if (btn.dataset.action === 'toggle-pay') { payingId = id; renderPayments(); }
      else if (btn.dataset.action === 'cancel-pay') { payingId = null; renderPayments(); }
      else if (btn.dataset.action === 'confirm-pay') confirmPay(id);
      else if (btn.dataset.action === 'undo-pay') undoPay(id);
      else if (btn.dataset.action === 'toggle-tag-pick') btn.classList.toggle('selected');
      return;
    }
    if (e.target.closest('.pay-pagar-confirm')) return;
    const card = e.target.closest('.pay-card');
    if (card && !card.classList.contains('pay-form-card')) {
      toggleHist(Number(card.id.replace('pay-card-', '')));
    }
  });
  el.addEventListener('change', e => {
    if (e.target.id === 'pay-f-freq') {
      document.getElementById('pay-custom-wrap').style.display = e.target.value === 'personalizado' ? '' : 'none';
    }
  });
  renderPayments();
}
