import { loadData } from '../core/storage.js';
import { getDates, todayStr, fmtISO } from '../core/dates.js';

const MONTHS_PT = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const METRICS = [
  { key:'sono',      label:'Sono',      color:'#2a78d6', unit:'h'   },
  { key:'humor',     label:'Humor',     color:'#1baf7a', unit:'/10' },
  { key:'ansiedade', label:'Ansiedade', color:'#e34948', unit:'/10' },
];

let chart1 = null;
let wellnessViewMode = 'semana';   // 'semana' | 'mes' | 'tudo' | 'month'
let wellnessMonth = null;          // 'YYYY-MM' when mode === 'month'
let focusedMetric = null;          // metric key shown alone, or null for all

const hasValue = v => v != null && v !== '';
const dayHasData = e => e && METRICS.some(m => hasValue(e[m.key]));

export function toggleWellnessMetric(key) {
  focusedMetric = focusedMetric === key ? null : key;
  renderWellnessChart();
}

// Every day from the first logged sono/humor/ansiedade entry through today.
function allDates(data) {
  const first = Object.keys(data).filter(d => dayHasData(data[d])).sort()[0];
  const today = todayStr();
  if (!first || first > today) return getDates(7);
  const out = [];
  for (let d = new Date(first + 'T12:00:00'); fmtISO(d) <= today; d.setDate(d.getDate() + 1)) out.push(fmtISO(d));
  return out;
}

export function setWellnessView(mode, el) {
  wellnessViewMode = mode;
  document.querySelectorAll('#page-graficos .tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  renderWellnessChart();
}

export function setWellnessMonth(ym) {
  if (!ym) return;
  wellnessViewMode = 'month';
  wellnessMonth = ym;
  document.querySelectorAll('#page-graficos .tab').forEach(t => t.classList.remove('active'));
  document.getElementById('wellness-month').classList.add('active');
  renderWellnessChart();
}

// Every month from the earliest logged one up to the current month; months with no
// sono/humor/ansiedade values are listed but disabled.
function monthOptions(data) {
  const withData = new Set(Object.keys(data).filter(d => dayHasData(data[d])).map(d => d.slice(0, 7)));
  const current = todayStr().slice(0, 7);
  const first = [...withData].sort()[0] || current;
  const out = [];
  let [y, m] = first.split('-').map(Number);
  for (;;) {
    const ym = y + '-' + String(m).padStart(2, '0');
    if (ym > current) break;
    out.push({ ym, label: MONTHS_PT[m - 1] + ' ' + y, enabled: withData.has(ym) });
    if (++m > 12) { m = 1; y++; }
  }
  return out.reverse();
}

function renderMonthSelect(data) {
  const sel = document.getElementById('wellness-month');
  const opts = monthOptions(data);
  const isMonth = wellnessViewMode === 'month';
  sel.innerHTML = `<option value="" disabled ${isMonth ? '' : 'selected'}>Mês…</option>` +
    opts.map(o => `<option value="${o.ym}" ${o.enabled ? '' : 'disabled'} ${isMonth && o.ym === wellnessMonth ? 'selected' : ''}>${o.label}${o.enabled ? '' : ' — sem dados'}</option>`).join('');
  sel.disabled = !opts.some(o => o.enabled);
}

function monthDates(ym) {
  const [y, m] = ym.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const out = [];
  for (let d = 1; d <= days; d++) out.push(ym + '-' + String(d).padStart(2, '0'));
  return out;
}

function renderAverages(dates, data) {
  const el = document.getElementById('wellness-avgs');
  el.classList.toggle('has-focus', !!focusedMetric);
  el.innerHTML = METRICS.map(m => {
    const vals = dates.map(d => data[d]?.[m.key]).filter(hasValue).map(Number).filter(v => !isNaN(v));
    const avg = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1).replace('.', ',') : '—';
    return `<div class="act-summary-card${focusedMetric === m.key ? ' focused' : ''}" role="button" tabindex="0"
      title="${focusedMetric === m.key ? 'Mostrar todos' : 'Mostrar só ' + m.label}"
      onclick="toggleWellnessMetric('${m.key}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleWellnessMetric('${m.key}')}">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;font-size:13px;font-weight:500;color:var(--text-primary)">
        <span class="leg-dot" style="background:${m.color};margin:0"></span>${m.label}
      </div>
      <div class="act-summary-num">${avg}<span style="font-size:14px;color:var(--text-muted);margin-left:2px">${vals.length ? m.unit : ''}</span></div>
      <div class="act-summary-sub">média · ${vals.length} ${vals.length === 1 ? 'dia' : 'dias'}</div>
    </div>`;
  }).join('');
}

export function renderWellnessChart() {
  const data = loadData();
  renderMonthSelect(data);
  const dates = wellnessViewMode === 'month' && wellnessMonth ? monthDates(wellnessMonth)
    : wellnessViewMode === 'tudo' ? allDates(data)
    : getDates(wellnessViewMode === 'semana' ? 7 : 30);
  const n = dates.length;
  renderAverages(dates, data);

  // Scale the x-axis and markers to the size of the range so long spans stay readable.
  const multiYear = dates[0].slice(0, 4) !== dates[n - 1].slice(0, 4);
  const labels = dates.map(d => { const [y,m,day]=d.split('-'); return day+'/'+m+(multiYear ? '/'+y.slice(2) : ''); });
  const pointRadius = n > 120 ? 0 : n > 45 ? 1.5 : 3;
  const maxTicks = n > 31 ? 10 : undefined;
  if (chart1) chart1.destroy();
  chart1 = new Chart(document.getElementById('chart1').getContext('2d'), {
    type: 'line',
    data: { labels, datasets: [
      { label:'Sono',      data:dates.map(d=>data[d]?.sono??null),      borderColor:'#2a78d6', backgroundColor:'rgba(42,120,214,0.07)', pointBackgroundColor:'#2a78d6', tension:0.3, fill:true, spanGaps:false, borderDash:[],    pointStyle:'circle'   },
      { label:'Humor',     data:dates.map(d=>data[d]?.humor??null),     borderColor:'#1baf7a', backgroundColor:'rgba(27,175,122,0.06)', pointBackgroundColor:'#1baf7a', tension:0.3, fill:true, spanGaps:false, borderDash:[5,3],  pointStyle:'triangle' },
      { label:'Ansiedade', data:dates.map(d=>data[d]?.ansiedade??null), borderColor:'#e34948', backgroundColor:'rgba(227,73,72,0.06)',  pointBackgroundColor:'#e34948', tension:0.3, fill:true, spanGaps:false, borderDash:[2,2],  pointStyle:'rect'     }
    ].map((ds, i) => ({ ...ds, hidden: !!focusedMetric && METRICS[i].key !== focusedMetric, pointRadius, pointHoverRadius: Math.max(pointRadius, 3) + 1, tension: n > 120 ? 0.15 : 0.3 }))},
    options: {
      responsive:true, maintainAspectRatio:false,
      interaction:{ mode:'index', intersect:false },
      plugins:{ legend:{display:false}, tooltip:{ callbacks:{ label:ctx=>{ const v=ctx.raw; if(v==null) return ctx.dataset.label+': sem dado'; return ctx.dataset.label+': '+v+(ctx.dataset.label==='Sono'?'h':'/10'); } } } },
      scales:{
        y:{min:0,max:12,ticks:{stepSize:2,font:{size:11},color:'#888780'},grid:{color:'rgba(136,135,128,0.15)'}},
        x:{ticks:{font:{size:11},color:'#888780',autoSkip:n>14,maxTicksLimit:maxTicks,maxRotation:0},grid:{display:false}}
      }
    }
  });
}
