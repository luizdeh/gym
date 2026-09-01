import { loadTrades, saveTrades } from '../core/storage.js';
import { todayStr, offsetDate, fmtDate, weekdayOf } from '../core/dates.js';
import { showToast } from '../core/toast.js';

export let tradingDate = todayStr();

export const POINT_VALUE = { WDO: 10, WIN: 0.20 };

export function fmtMoney(v) {
  return (v >= 0 ? '+' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2});
}

export function fmtPts(v) {
  return (v >= 0 ? '+' : '') + v.toFixed(1).replace('.',',');
}

export function calcDuration(hIn, hOut) {
  if (!hIn || !hOut) return null;
  const partsIn  = hIn.split(':').map(Number);
  const partsOut = hOut.split(':').map(Number);
  const totalSecsIn  = partsIn[0]*3600  + partsIn[1]*60  + (partsIn[2]  || 0);
  const totalSecsOut = partsOut[0]*3600 + partsOut[1]*60 + (partsOut[2] || 0);
  const diff = totalSecsOut - totalSecsIn;
  if (diff <= 0) return null;
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  if (h > 0) return s ? `${h}h ${m}min ${s}s` : `${h}h ${m}min`;
  if (m > 0) return s ? `${m}min ${s}s` : `${m}min`;
  return `${s}s`;
}

export function calcPoints(ativo, lado, entrada, saida) {
  if (isNaN(entrada) || isNaN(saida)) return null;
  const raw = saida - entrada;
  return lado === 'C' ? raw : -raw;
}

export function updateTradeCalc() {
  const ativo     = document.getElementById('t-ativo').value;
  const lado      = document.getElementById('t-lado').value;
  const entrada   = parseFloat(document.getElementById('t-entrada').value);
  const saida     = parseFloat(document.getElementById('t-saida').value);
  const contratos = parseInt(document.getElementById('t-contratos').value) || 1;
  const hIn       = document.getElementById('t-h-entrada').value;
  const hOut      = document.getElementById('t-h-saida').value;

  const pts = calcPoints(ativo, lado, entrada, saida);
  const dur = calcDuration(hIn, hOut);

  const elPts = document.getElementById('calc-pts');
  const elRs  = document.getElementById('calc-rs');
  const elDur = document.getElementById('calc-dur');

  if (pts !== null) {
    const ptsTotal = pts * contratos;
    const rs = ptsTotal * POINT_VALUE[ativo];
    elPts.textContent = fmtPts(ptsTotal);
    elPts.className   = 'trade-calc-val ' + (ptsTotal >= 0 ? 'pos' : 'neg');
    elRs.textContent  = fmtMoney(rs);
    elRs.className    = 'trade-calc-val ' + (rs >= 0 ? 'pos' : 'neg');
  } else {
    elPts.textContent = '—'; elPts.className = 'trade-calc-val';
    elRs.textContent  = '—'; elRs.className  = 'trade-calc-val';
  }
  elDur.textContent = dur || '—';
}

export function saveTrade() {
  const ativo     = document.getElementById('t-ativo').value;
  const lado      = document.getElementById('t-lado').value;
  const entrada   = parseFloat(document.getElementById('t-entrada').value);
  const saida     = parseFloat(document.getElementById('t-saida').value);
  const contratos = parseInt(document.getElementById('t-contratos').value) || 1;
  const hIn       = document.getElementById('t-h-entrada').value;
  const hOut      = document.getElementById('t-h-saida').value;
  const ansiedade = parseInt(document.getElementById('t-ansiedade').value)||5;
  const descricao = document.getElementById('t-descricao').value.trim();

  if (isNaN(entrada) || isNaN(saida) || !hIn || !hOut) {
    showToast('Preencha todos os campos.', true); return;
  }

  const pts = calcPoints(ativo, lado, entrada, saida);
  if (pts === null) { showToast('Verifique entrada/saída.', true); return; }

  const dur = calcDuration(hIn, hOut);

  const trades = loadTrades();
  if (!trades[tradingDate]) trades[tradingDate] = [];
  const ptsTotal = pts * contratos;
  const rsTotal  = ptsTotal * POINT_VALUE[ativo];
  trades[tradingDate].push({ id: Date.now(), ativo, lado, entrada, saida, contratos, hIn, hOut, pts: ptsTotal, rs: rsTotal, dur, ansiedade, descricao });
  saveTrades(trades);
  clearTradeForm();
  renderTradingDay();
  showToast('Operação registrada!');
  document.getElementById('t-ansiedade').value=5;document.getElementById('t-ansiedade-val').textContent='5/10';document.getElementById('t-descricao').value='';
}

export function deleteTrade(id) {
  if (!confirm('Remover esta operação?')) return;
  const trades = loadTrades();
  if (!trades[tradingDate]) return;
  trades[tradingDate] = trades[tradingDate].filter(t => t.id !== id);
  saveTrades(trades); renderTradingDay();
  showToast('Operação removida.');
}

export function clearTradeForm() {
  ['t-entrada','t-saida','t-h-entrada','t-h-saida'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('t-contratos').value = 1;
  document.getElementById('t-ativo').value = 'WDO';
  document.getElementById('t-lado').value  = 'C';
  updateTradeCalc();
}

export function changeTradingDate(n) {
  const next = offsetDate(tradingDate, n);
  if (next > todayStr()) return;
  tradingDate = next; renderTradingDay();
}

export function renderTradingDay() {
  const isToday = tradingDate === todayStr();
  document.getElementById('trading-date-label').textContent  = isToday ? 'Hoje — ' + fmtDate(tradingDate) : fmtDate(tradingDate);
  document.getElementById('trading-date-weekday').textContent = weekdayOf(tradingDate);
  document.getElementById('trading-btn-next').disabled = tradingDate >= todayStr();

  const trades = (loadTrades()[tradingDate] || []).sort((a,b) => a.hIn.localeCompare(b.hIn));

  // Summary
  const ptsWDOmap = trades.filter(t => t.ativo === 'WDO').map(t => t.pts);
  const totalPtsWDO = ptsWDOmap.reduce((s,t) => s + t, 0);

  const ptsWINmap = trades.filter(t => t.ativo === 'WIN').map(t => t.pts);
  const totalPtsWIN = ptsWINmap.reduce((s,t) => s + t, 0);

  const totalRsWDO = totalPtsWDO * POINT_VALUE['WDO'];
  const totalRsWIN = totalPtsWIN * POINT_VALUE['WIN'];

  document.getElementById('tds-opsWDO').textContent = trades.filter(t => t.ativo === 'WDO').length;
  document.getElementById('tds-opsWIN').textContent = trades.filter(t => t.ativo === 'WIN').length;

  const elPtsWDO = document.getElementById('tds-ptsWDO');
  elPtsWDO.textContent = fmtPts(totalPtsWDO);
  elPtsWDO.className   = 'tds-val ' + (totalPtsWDO >= 0 ? 'pos' : 'neg');

  const elPtsWIN = document.getElementById('tds-ptsWIN');
  elPtsWIN.textContent = fmtPts(totalPtsWIN);
  elPtsWIN.className   = 'tds-val ' + (totalPtsWIN >= 0 ? 'pos' : 'neg');

  const elRsWDO = document.getElementById('tds-rsWDO');
  elRsWDO.textContent = fmtMoney(totalRsWDO);
  elRsWDO.className   = 'tds-val ' + (totalRsWDO >= 0 ? 'pos' : 'neg');

  const elRsWIN = document.getElementById('tds-rsWIN');
  elRsWIN.textContent = fmtMoney(totalRsWIN);
  elRsWIN.className   = 'tds-val ' + (totalRsWIN >= 0 ? 'pos' : 'neg');

  // List
  const list = document.getElementById('trade-list');
  list.innerHTML = '';
  if (trades.length === 0) {
    list.innerHTML = '<div style="font-size:13px;color:var(--text-muted);text-align:center;padding:1rem 0">Nenhuma operação registrada</div>';
    return;
  }

  trades.forEach(t => {
    const row = document.createElement('div');
    row.className = 'trade-row';
    row.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:8px">
        <span class="trade-row-badge badge-${t.ativo.toLowerCase()}">${t.ativo}</span>
        <span class="trade-row-badge badge-${t.lado.toLowerCase()}">${t.lado==='C'?'Comprado':'Vendido'}</span>
      </div>
      <div class="trade-row-info">
        <span class="trade-row-time"><i class="ti ti-clock" style="font-size:11px"></i> ${t.hIn} → ${t.hOut}${t.dur ? ' <span style="color:var(--text-muted)">('+t.dur+')</span>' : ''}</span>
        <span class="trade-row-contracts">${t.contratos} contrato${t.contratos>1?'s':''} · entrada ${t.entrada} · saída ${t.saida}</span>
        <span class="trade-row-ansiedade">Nível de ansiedade: ${t.ansiedade}</span>
        <span class="trade-row-descricao">${t.descricao}</span>
      </div>
      <div style="text-align:right">
        <div class="trade-row-pts ${t.pts>=0?'pos':'neg'}">${fmtPts(t.pts)} pts</div>
        <div class="trade-row-money">${fmtMoney(t.rs)}</div>
      </div>
      <button class="trade-row-del" onclick="deleteTrade(${t.id})" title="Remover"><i class="ti ti-trash"></i></button>
    `;
    list.appendChild(row);
  });
}
