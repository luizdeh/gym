import { loadTherapy, saveTherapy } from '../core/storage.js';
import { daysBetween, todayStr, fmtDate } from '../core/dates.js';
import { fmtBRL } from '../core/format.js';
import { createLedger } from '../core/ledger.js';

function summary(records) {
  if (records.length === 0) {
    return [
      { label: 'Sessões este mês', value: '0' },
      { label: 'Última sessão', value: '—' },
    ];
  }
  const monthPrefix = todayStr().slice(0, 7);
  const thisMonth = records.filter(r => r.date.startsWith(monthPrefix));
  const totalMonth = thisMonth.reduce((s, r) => s + (r.custo || 0), 0);
  const last = records[records.length - 1];
  const daysSince = daysBetween(last.date, todayStr());
  return [
    { label: 'Sessões este mês', value: String(thisMonth.length) },
    { label: 'Gasto este mês', value: fmtBRL(totalMonth) },
    { label: 'Última sessão', value: daysSince === 0 ? 'Hoje' : `${daysSince}d atrás` },
  ];
}

function rowHtml(r) {
  return `
    <div class="ledger-row">
      <div class="ledger-row-main">
        <div class="ledger-row-title">Sessão de terapia</div>
        <div class="ledger-row-sub">${fmtDate(r.date)}${r.notas ? ' · ' + r.notas : ''}</div>
      </div>
      <div class="ledger-row-val">${r.custo ? fmtBRL(r.custo) : '—'}</div>
      <button class="trade-row-edit" data-action="edit" data-id="${r.id}" title="Editar"><i class="ti ti-pencil"></i></button>
      <button class="trade-row-del" data-action="delete" data-id="${r.id}" title="Remover"><i class="ti ti-trash"></i></button>
    </div>`;
}

export const therapyLedger = createLedger({
  key: 'therapy',
  load: loadTherapy,
  save: saveTherapy,
  fields: [
    { id: 'custo', label: 'Custo (R$)', type: 'number', step: '0.01', min: '0' },
    { id: 'notas', label: 'Notas', type: 'textarea', placeholder: 'Opcional', full: true },
  ],
  summary,
  rowHtml,
  emptyText: 'Nenhuma sessão registrada.',
});
