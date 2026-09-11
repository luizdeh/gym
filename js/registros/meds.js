import { loadMeds, saveMeds } from '../core/storage.js';
import { daysBetween, todayStr, fmtDate } from '../core/dates.js';
import { fmtBRL } from '../core/format.js';
import { createLedger } from '../core/ledger.js';

function summary(records) {
  if (records.length === 0) {
    return [
      { label: 'Preço médio', value: '—' },
      { label: 'Dias entre compras', value: '—' },
      { label: 'Última compra', value: '—' },
    ];
  }
  const avgPrice = records.reduce((s, r) => s + (r.preco || 0) + (r.manipulacao || 0), 0) / records.length;
  const gaps = [];
  for (let i = 1; i < records.length; i++) gaps.push(daysBetween(records[i - 1].date, records[i].date));
  const avgGap = gaps.length ? Math.round(gaps.reduce((s, v) => s + v, 0) / gaps.length) : null;
  const last = records[records.length - 1];
  const daysSince = daysBetween(last.date, todayStr());
  return [
    { label: 'Preço médio', value: fmtBRL(avgPrice) },
    { label: 'Dias entre compras', value: avgGap != null ? avgGap + 'd' : '—' },
    { label: 'Última compra', value: daysSince === 0 ? 'Hoje' : `${daysSince}d atrás` },
  ];
}

function rowHtml(r, prev) {
  const total = (r.preco || 0) + (r.manipulacao || 0);
  const perPill = r.quantidade ? total / r.quantidade : null;
  const gap = prev ? daysBetween(prev.date, r.date) : null;
  const sub = [
    fmtDate(r.date),
    r.quantidade ? r.quantidade + ' comprimidos' : null,
    perPill != null ? fmtBRL(perPill) + '/un' : null,
    r.manipulacao ? 'manipulação ' + fmtBRL(r.manipulacao) : null,
    r.dataInicio ? 'início do uso ' + fmtDate(r.dataInicio) : null,
    gap != null ? gap + 'd desde a compra anterior' : null,
  ].filter(Boolean).join(' · ');
  return `
    <div class="ledger-row">
      <div class="ledger-row-main">
        <div class="ledger-row-title">${r.nome || 'Medicação'} ${r.dosagem ? `<span class="ledger-row-tag">${r.dosagem}</span>` : ''}</div>
        <div class="ledger-row-sub">${sub}</div>
      </div>
      <div class="ledger-row-val">${fmtBRL(total)}</div>
      <button class="trade-row-edit" data-action="edit" data-id="${r.id}" title="Editar"><i class="ti ti-pencil"></i></button>
      <button class="trade-row-del" data-action="delete" data-id="${r.id}" title="Remover"><i class="ti ti-trash"></i></button>
    </div>`;
}

export const medsLedger = createLedger({
  key: 'meds',
  load: loadMeds,
  save: saveMeds,
  fields: [
    { id: 'nome', label: 'Nome', type: 'text', required: true, placeholder: 'ex: Venvanse 50mg' },
    { id: 'dosagem', label: 'Dosagem', type: 'text', placeholder: 'ex: 50mg' },
    { id: 'quantidade', label: 'Comprimidos na caixa', type: 'number', step: '1', min: '1' },
    { id: 'preco', label: 'Preço pago (R$)', type: 'number', step: '0.01', min: '0', required: true },
    { id: 'manipulacao', label: 'Custo de manipulação (R$)', type: 'number', step: '0.01', min: '0', placeholder: 'ex: transformar em doses menores' },
    { id: 'dataInicio', label: 'Início de uso deste lote', type: 'date' },
  ],
  summary,
  rowHtml,
  emptyText: 'Nenhuma compra registrada.',
});
