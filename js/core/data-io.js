import { loadData, saveData, loadTrades, saveTrades } from './storage.js';
import { todayStr } from './dates.js';
import { showToast } from './toast.js';
import { renderCards } from '../dashboard/today.js';

export function exportJSON() {
  const bundle = { wellness: loadData(), trading: loadTrades() };
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = 'dashboard_' + todayStr() + '.json'; a.click();
  URL.revokeObjectURL(url); showToast('Exportado!');
}

export function importJSON(e) {
  const file = e.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const raw = JSON.parse(ev.target.result);
      // Support both old format (flat wellness) and new bundle format
      if (raw.wellness || raw.trading) {
        if (raw.wellness) saveData(Object.assign({}, loadData(), raw.wellness));
        if (raw.trading)  saveTrades(Object.assign({}, loadTrades(), raw.trading));
      } else {
        // Legacy: assume it's wellness data
        saveData(Object.assign({}, loadData(), raw));
      }
      renderCards(); showToast('Importado com sucesso!');
    } catch(err) { showToast('Erro: arquivo inválido.', true); }
  };
  reader.readAsText(file); e.target.value = '';
}
