import { loadData } from '../core/storage.js';
import { getDates } from '../core/dates.js';

let chart1 = null;
let wellnessViewMode = 'semana';

export function setWellnessView(mode, el) {
  wellnessViewMode = mode;
  document.querySelectorAll('#page-graficos .tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  renderWellnessChart();
}

export function renderWellnessChart() {
  const n = wellnessViewMode==='semana' ? 7 : 30;
  const dates  = getDates(n);
  const data   = loadData();
  const labels = dates.map(d => { const [,m,day]=d.split('-'); return day+'/'+m; });
  if (chart1) chart1.destroy();
  chart1 = new Chart(document.getElementById('chart1').getContext('2d'), {
    type: 'line',
    data: { labels, datasets: [
      { label:'Sono',      data:dates.map(d=>data[d]?.sono??null),      borderColor:'#2a78d6', backgroundColor:'rgba(42,120,214,0.07)', pointBackgroundColor:'#2a78d6', tension:0.3, fill:true, spanGaps:false, borderDash:[],    pointStyle:'circle'   },
      { label:'Humor',     data:dates.map(d=>data[d]?.humor??null),     borderColor:'#1baf7a', backgroundColor:'rgba(27,175,122,0.06)', pointBackgroundColor:'#1baf7a', tension:0.3, fill:true, spanGaps:false, borderDash:[5,3],  pointStyle:'triangle' },
      { label:'Ansiedade', data:dates.map(d=>data[d]?.ansiedade??null), borderColor:'#e34948', backgroundColor:'rgba(227,73,72,0.06)',  pointBackgroundColor:'#e34948', tension:0.3, fill:true, spanGaps:false, borderDash:[2,2],  pointStyle:'rect'     }
    ]},
    options: {
      responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{display:false}, tooltip:{ callbacks:{ label:ctx=>{ const v=ctx.raw; if(v==null) return ctx.dataset.label+': sem dado'; return ctx.dataset.label+': '+v+(ctx.dataset.label==='Sono'?'h':'/10'); } } } },
      scales:{
        y:{min:0,max:12,ticks:{stepSize:2,font:{size:11},color:'#888780'},grid:{color:'rgba(136,135,128,0.15)'}},
        x:{ticks:{font:{size:11},color:'#888780',autoSkip:n>14,maxRotation:0},grid:{display:false}}
      }
    }
  });
}
