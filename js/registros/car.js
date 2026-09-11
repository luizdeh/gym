import { loadCar, saveCar } from '../core/storage.js';
import { daysBetween, todayStr, fmtDate } from '../core/dates.js';
import { fmtBRL } from '../core/format.js';
import { createLedger } from '../core/ledger.js';

function summary(records) {
  if (records.length === 0) {
    return [
      { label: 'Última manutenção', value: '—' },
      { label: 'Km na última', value: '—' },
      { label: 'Total gasto', value: '—' },
    ];
  }
  const last = records[records.length - 1];
  const daysSince = daysBetween(last.date, todayStr());
  const total = records.reduce((s, r) => s + (r.custo || 0), 0);
  return [
    { label: 'Última manutenção', value: daysSince === 0 ? 'Hoje' : `${daysSince}d atrás` },
    { label: 'Km na última', value: last.km != null ? last.km.toLocaleString('pt-BR') + ' km' : '—' },
    { label: 'Total gasto', value: fmtBRL(total) },
  ];
}

function rowHtml(r, prev) {
  const daysGap = prev ? daysBetween(prev.date, r.date) : null;
  const kmGap = (prev && r.km != null && prev.km != null) ? r.km - prev.km : null;
  const sub = [
    fmtDate(r.date),
    r.km != null ? r.km.toLocaleString('pt-BR') + ' km' : null,
    daysGap != null ? daysGap + 'd desde a anterior' : null,
    kmGap != null ? '+' + kmGap.toLocaleString('pt-BR') + ' km' : null,
  ].filter(Boolean).join(' · ');
  return `
    <div class="ledger-row">
      <div class="ledger-row-main">
        <div class="ledger-row-title">${r.servico || 'Manutenção'}</div>
        <div class="ledger-row-sub">${sub}</div>
      </div>
      <div class="ledger-row-val">${fmtBRL(r.custo || 0)}</div>
      <button class="trade-row-edit" data-action="edit" data-id="${r.id}" title="Editar"><i class="ti ti-pencil"></i></button>
      <button class="trade-row-del" data-action="delete" data-id="${r.id}" title="Remover"><i class="ti ti-trash"></i></button>
    </div>`;
}

export const carLedger = createLedger({
  key: 'car',
  load: loadCar,
  save: saveCar,
  fields: [
    { id: 'servico', label: 'Serviço realizado', type: 'text', required: true, placeholder: 'ex: Troca de óleo' },
    { id: 'km', label: 'Odômetro (km)', type: 'number', step: '1', min: '0' },
    { id: 'custo', label: 'Custo (R$)', type: 'number', step: '0.01', min: '0', required: true },
  ],
  summary,
  rowHtml,
  emptyText: 'Nenhuma manutenção registrada.',
});
