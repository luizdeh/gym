import { showPage } from './core/router.js';
import { exportJSON, importJSON } from './core/data-io.js';

import {
  renderCards, changeDate, toggleActivity, updVal,
  openEdit, closeEdit, saveEntry, initNotesAutosave
} from './dashboard/today.js';
import { setWellnessView } from './dashboard/charts.js';

import {
  updateTradeCalc, saveTrade, deleteTrade, clearTradeForm, changeTradingDate
} from './trading/trading.js';
import { setTradingView } from './trading/charts.js';

// Bridge for the inline onclick="" / oninput="" attributes still used in index.html
Object.assign(window, {
  showPage, exportJSON, importJSON,
  changeDate, toggleActivity, updVal, openEdit, closeEdit, saveEntry,
  setWellnessView,
  updateTradeCalc, saveTrade, deleteTrade, clearTradeForm, changeTradingDate,
  setTradingView,
});

initNotesAutosave();
renderCards();
updateTradeCalc();
