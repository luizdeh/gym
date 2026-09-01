import { renderCards } from '../dashboard/today.js';
import { renderWellnessChart } from '../dashboard/charts.js';
import { renderActivities } from '../activities/activities.js';
import { renderTradingDay } from '../trading/trading.js';
import { renderTradingCharts } from '../trading/charts.js';
import { renderRegistros } from '../registros/registros.js';

export function showPage(id, el) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + id).classList.add('active');
  el.classList.add('active');
  if (id === 'hoje')            renderCards();
  if (id === 'graficos')        renderWellnessChart();
  if (id === 'atividades')      renderActivities();
  if (id === 'trading')         renderTradingDay();
  if (id === 'trading-charts')  renderTradingCharts();
  if (id === 'registros')       renderRegistros();
}
