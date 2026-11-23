import { showPage, goToPayment } from './core/router.js';
import { exportJSON, importJSON } from './core/data-io.js';
import { mountPayments, toggleNewPayment, mountTagsPanel, toggleTagsPanel, mountFilterPanel, toggleFilterPanel } from './registros/payments.js';

import {
  renderCards, changeDate, toggleActivity, toggleHoliday, toggleGym, editGymPick, updVal,
  openEdit, closeEdit, saveEntry, initNotesAutosave, initGymPicker,
  toggleWorkoutLog, initWorkoutLog, exportLastWorkout, toggleTherapy
} from './dashboard/today.js';
import { setWellnessView, setWellnessMonth, toggleWellnessMetric } from './dashboard/charts.js';

import {
  updateTradeCalc, saveTrade, deleteTrade, clearTradeForm, changeTradingDate
} from './trading/trading.js';
import { setTradingView } from './trading/charts.js';

import { initRegistros, setRegistrosTab } from './registros/registros.js';
import { initWorkouts } from './workouts/workouts.js';
import { initActLog } from './activities/activities.js';

// Bridge for the inline onclick="" / oninput="" attributes still used in index.html
Object.assign(window, {
  showPage, goToPayment, toggleNewPayment, toggleTagsPanel, toggleFilterPanel, exportJSON, importJSON,
  changeDate, toggleActivity, toggleTherapy, toggleHoliday, toggleGym, editGymPick, toggleWorkoutLog, exportLastWorkout, updVal, openEdit, closeEdit, saveEntry,
  setWellnessView, setWellnessMonth, toggleWellnessMetric,
  updateTradeCalc, saveTrade, deleteTrade, clearTradeForm, changeTradingDate,
  setTradingView,
  setRegistrosTab,
});

initRegistros();
mountPayments('pagamentos-content');
mountTagsPanel('tags-panel');
mountFilterPanel('filter-panel');
initWorkouts();
initGymPicker();
initWorkoutLog();
initActLog();
initNotesAutosave();
renderCards();
updateTradeCalc();
