import { loadPayments, savePayments } from '../core/storage.js';
import { todayStr, daysBetween, offsetDate, fmtDate } from '../core/dates.js';
import { fmtBRL } from '../core/format.js';
import { showToast } from '../core/toast.js';

const FREQ = { anual: 365, mensal: 30 };
const DUE_SOON_DAYS = 14;

function statusOf(p) {
  const days = daysBetween(todayStr(), p.proximoVencimento);
  if (days < 0) return { cls: 'overdue', label: `Atrasado (${-days}d)` };
  if (days <= DUE_SOON_DAYS) return { cls: 'soon', label: days === 0 ? 'Vence hoje' : `Vence em ${days}d` };
  return { cls: 'ok', label: 'Em dia' };
}

export function dueSoon() {
  return loadPayments()
    .map(p => ({ p, status: statusOf(p) }))
    .filter(x => x.status.cls !== 'ok')
    .sort((a, b) => a.p.proximoVencimento.localeCompare(b.p.proximoVencimento));
}

export function renderPayments() {
  const el = document.getElementById('pay-list');
  if (!el) return;
  const items = [...loadPayments()].sort((a, b) => a.proximoVencimento.localeCompare(b.proximoVencimento));
  if (items.length === 0) {
    el.innerHTML = `<div class="ledger-empty">Nenhum pagamento periódico cadastrado.</div>`;
    return;
  }
  el.innerHTML = items.map(p => {
    const st = statusOf(p);
    const hist = (p.historico || []).slice().reverse().slice(0, 3)
      .map(h => `${fmtDate(h.data)} — ${fmtBRL(h.valor)}`).join(' · ');
    return `
      <div class="pay-card">
        <div class="pay-card-top">
          <div>
            <div class="ledger-row-title">${p.nome}</div>
            <div class="ledger-row-sub">${fmtBRL(p.valor)} · vence ${fmtDate(p.proximoVencimento)}</div>
          </div>
          <span class="pay-badge pay-badge-${st.cls}">${st.label}</span>
        </div>
        ${hist ? `<div class="pay-card-hist">${hist}</div>` : ''}
        <div class="pay-card-actions">
          <button class="btn-save" data-action="pay" data-id="${p.id}">Marcar como pago</button>
          <button class="trade-row-del" data-action="delete" data-id="${p.id}" title="Remover"><i class="ti ti-trash"></i></button>
        </div>
      </div>`;
  }).join('');
}

function toggleForm() {
  const form = document.getElementById('pay-form');
  const opening = form.style.display === 'none';
  form.style.display = opening ? '' : 'none';
  if (opening) clearForm();
}

function clearForm() {
  document.getElementById('pay-f-nome').value = '';
  document.getElementById('pay-f-valor').value = '';
  document.getElementById('pay-f-freq').value = 'anual';
  document.getElementById('pay-f-custom').value = '';
  document.getElementById('pay-custom-wrap').style.display = 'none';
  document.getElementById('pay-f-data').value = todayStr();
}

function addPayment() {
  const nome = document.getElementById('pay-f-nome').value.trim();
  const valor = parseFloat(document.getElementById('pay-f-valor').value);
  const freq = document.getElementById('pay-f-freq').value;
  const customDays = parseInt(document.getElementById('pay-f-custom').value) || null;
  const data = document.getElementById('pay-f-data').value;
  if (!nome) { showToast('Dê um nome ao pagamento.', true); return; }
  if (!data) { showToast('Escolha a próxima data de vencimento.', true); return; }
  const frequenciaDias = freq === 'personalizado' ? customDays : FREQ[freq];
  if (!frequenciaDias) { showToast('Informe a frequência em dias.', true); return; }
  const payments = loadPayments();
  payments.push({ id: Date.now(), nome, valor: isNaN(valor) ? 0 : valor, frequenciaDias, proximoVencimento: data, historico: [] });
  savePayments(payments);
  toggleForm();
  renderPayments();
  showToast('Pagamento cadastrado!');
}

function markPaid(id) {
  const payments = loadPayments();
  const p = payments.find(x => x.id === id);
  if (!p) return;
  p.historico = p.historico || [];
  p.historico.push({ data: todayStr(), valor: p.valor });
  p.proximoVencimento = offsetDate(p.proximoVencimento, p.frequenciaDias);
  savePayments(payments);
  renderPayments();
  showToast('Pagamento registrado!');
}

function deletePayment(id) {
  if (!confirm('Remover este pagamento periódico?')) return;
  savePayments(loadPayments().filter(p => p.id !== id));
  renderPayments();
  showToast('Removido.');
}

export function mountPayments(containerId) {
  const el = document.getElementById(containerId);
  el.innerHTML = `
    <div class="ledger-list" id="pay-list"></div>
    <button class="ledger-add-btn" data-action="toggle"><i class="ti ti-plus"></i> Novo pagamento periódico</button>
    <div class="ledger-form" id="pay-form" style="display:none">
      <div class="trade-form-grid">
        <div class="trade-form-group full">
          <label class="trade-label">Nome</label>
          <input type="text" class="trade-input" id="pay-f-nome" placeholder="ex: IPVA">
        </div>
        <div class="trade-form-group">
          <label class="trade-label">Valor (R$)</label>
          <input type="number" class="trade-input" id="pay-f-valor" step="0.01" min="0">
        </div>
        <div class="trade-form-group">
          <label class="trade-label">Frequência</label>
          <select class="trade-input" id="pay-f-freq" data-action="freq-change">
            <option value="anual">Anual</option>
            <option value="mensal">Mensal</option>
            <option value="personalizado">Personalizada (dias)</option>
          </select>
        </div>
        <div class="trade-form-group" id="pay-custom-wrap" style="display:none">
          <label class="trade-label">A cada quantos dias</label>
          <input type="number" class="trade-input" id="pay-f-custom" min="1" step="1">
        </div>
        <div class="trade-form-group">
          <label class="trade-label">Próximo vencimento</label>
          <input type="date" class="trade-input" id="pay-f-data">
        </div>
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
    else if (btn.dataset.action === 'add') addPayment();
    else if (btn.dataset.action === 'pay') markPaid(Number(btn.dataset.id));
    else if (btn.dataset.action === 'delete') deletePayment(Number(btn.dataset.id));
  });
  el.addEventListener('change', e => {
    if (e.target.id === 'pay-f-freq') {
      document.getElementById('pay-custom-wrap').style.display = e.target.value === 'personalizado' ? '' : 'none';
    }
  });
  document.getElementById('pay-f-data').value = todayStr();
  renderPayments();
}
