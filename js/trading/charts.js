import { loadTrades } from '../core/storage.js';
import { getDates, todayStr, offsetDate } from '../core/dates.js';
import { fmtMoney } from './trading.js';

let chartTrDaily = null, chartTrCumul = null;
let tradingViewMode = 'semana';

export function setTradingView(mode, el) {
  tradingViewMode = mode;
  document.querySelectorAll('#page-trading-charts .tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  renderTradingCharts();
}

export function renderTradingCharts() {
  const allTrades = loadTrades();
  let days;

  if (tradingViewMode === 'semana') days = getDates(7);
  else if (tradingViewMode === 'mes') days = getDates(30);
  else {
    const allDays = Object.keys(allTrades).sort();
    if (allDays.length === 0) days = getDates(7);
    else {
      const start = allDays[0];
      const end   = todayStr();
      days = [];
      let cur = start;
      while (cur <= end) { days.push(cur); cur = offsetDate(cur, 1); }
    }
  }

  const labels  = days.map(d => { const [,m,day]=d.split('-'); return day+'/'+m; });
  const dailyRs = days.map(d => (allTrades[d]||[]).reduce((s,t)=>s+t.rs,0));
  const cumulRs = dailyRs.reduce((acc,v,i) => { acc.push((acc[i-1]||0)+v); return acc; }, []);

  const allOps = days.flatMap(d => allTrades[d]||[]);
  const totalRs   = allOps.reduce((s,t)=>s+t.rs,0);
  const wins      = allOps.filter(t=>t.pts>0).length;
  const winRate   = allOps.length ? Math.round(wins/allOps.length*100) : 0;

  const kpiRs = document.getElementById('kpi-total-rs');
  kpiRs.textContent = fmtMoney(totalRs);
  kpiRs.className   = 'tr-kpi-val ' + (totalRs>=0?'pos':'neg');

  document.getElementById('kpi-ops').textContent      = allOps.length;
  document.getElementById('kpi-win-rate').textContent = winRate + '%';

  // Daily chart
  if (chartTrDaily) chartTrDaily.destroy();
  chartTrDaily = new Chart(document.getElementById('chart-tr-daily').getContext('2d'), {
    type: 'bar',
    data: { labels, datasets: [{
      label: 'Resultado R$',
      data: dailyRs,
      backgroundColor: dailyRs.map(v => v >= 0 ? 'rgba(15,110,86,0.7)' : 'rgba(192,57,43,0.7)'),
      borderRadius: 4
    }]},
    options: {
      responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{display:false}, tooltip:{ callbacks:{ label:ctx=>fmtMoney(ctx.raw) } } },
      scales:{
        y:{ticks:{font:{size:11},color:'#888780',callback:v=>'R$ '+v},grid:{color:'rgba(136,135,128,0.15)'}},
        x:{ticks:{font:{size:11},color:'#888780',autoSkip:days.length>14,maxRotation:0},grid:{display:false}}
      }
    }
  });

  // Cumulative chart
  if (chartTrCumul) chartTrCumul.destroy();
  chartTrCumul = new Chart(document.getElementById('chart-tr-cumul').getContext('2d'), {
    type: 'line',
    data: { labels, datasets: [{
      label: 'Acumulado R$',
      data: cumulRs,
      borderColor: '#2a78d6',
      backgroundColor: 'rgba(42,120,214,0.07)',
      pointBackgroundColor: '#2a78d6',
      tension: 0.3, fill: true
    }]},
    options: {
      responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{display:false}, tooltip:{ callbacks:{ label:ctx=>fmtMoney(ctx.raw) } } },
      scales:{
        y:{ticks:{font:{size:11},color:'#888780',callback:v=>'R$ '+v},grid:{color:'rgba(136,135,128,0.15)'}},
        x:{ticks:{font:{size:11},color:'#888780',autoSkip:days.length>14,maxRotation:0},grid:{display:false}}
      }
    }
  });
}
