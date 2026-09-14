import { renderCards } from '../dashboard/today.js';
import { renderWellnessChart } from '../dashboard/charts.js';
import { renderActivities } from '../activities/activities.js';
import { renderTradingDay } from '../trading/trading.js';
import { renderTradingCharts } from '../trading/charts.js';
import { renderRegistros } from '../registros/registros.js';
import { renderPayments } from '../registros/payments.js';
import { renderWorkouts } from '../workouts/workouts.js';

export function showPage(id, el) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + id).classList.add('active');
  (el || document.querySelector(`.nav-item[data-page="${id}"]`))?.classList.add('active');
  if (id === 'hoje')            renderCards();
  if (id === 'graficos')        renderWellnessChart();
  if (id === 'atividades')      renderActivities();
  if (id === 'trading')         renderTradingDay();
  if (id === 'trading-charts')  renderTradingCharts();
  if (id === 'registros')       renderRegistros();
  if (id === 'pagamentos')      renderPayments();
  if (id === 'treinos')         renderWorkouts();
}

// Jumps from a Hoje-page due reminder straight to its card in Pagamentos.
export function goToPayment(id) {
  showPage('pagamentos');
  const card = document.getElementById('pay-card-' + id);
  if (!card) return;
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card.classList.add('pay-card-flash');
  setTimeout(() => card.classList.remove('pay-card-flash'), 1500);
}
