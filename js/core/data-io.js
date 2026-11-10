import {
  loadData, saveData, loadTrades, saveTrades,
  loadMeds, saveMeds, loadCar, saveCar, loadTherapy, saveTherapy, loadPayments, savePayments,
  loadPaymentTags, savePaymentTags, loadExercises, saveExercises, loadWorkoutDays, saveWorkoutDays,
  loadWorkoutPlans, saveWorkoutPlans, loadEquipamentos, saveEquipamentos,
} from './storage.js';
import { todayStr } from './dates.js';
import { showToast } from './toast.js';
import { renderCards } from '../dashboard/today.js';
import { renderRegistros } from '../registros/registros.js';
import { renderPayments, renderTagsPanel, renderFilterPanel } from '../registros/payments.js';
import { renderWorkouts } from '../workouts/workouts.js';

function mergeById(existing, incoming) {
  const map = new Map(existing.map(r => [r.id, r]));
  incoming.forEach(r => map.set(r.id, r));
  return [...map.values()];
}

// Merges field by field within each day, so a partial day (the phone
// app exports only the gym fields) never wipes the rest of that day.
function mergeByDate(existing, incoming) {
  const out = { ...existing };
  Object.entries(incoming).forEach(([d, entry]) => { out[d] = { ...(existing[d] || {}), ...entry }; });
  return out;
}

export function exportJSON() {
  const bundle = {
    wellness: loadData(), trading: loadTrades(),
    meds: loadMeds(), car: loadCar(), therapy: loadTherapy(), payments: loadPayments(),
    paymentTags: loadPaymentTags(), exercises: loadExercises(), workoutDays: loadWorkoutDays(),
    workoutPlans: loadWorkoutPlans(), equipamentos: loadEquipamentos(),
  };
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
      const isBundle = raw.wellness || raw.trading || raw.meds || raw.car || raw.therapy || raw.payments || raw.paymentTags || raw.exercises || raw.workoutDays || raw.workoutPlans || raw.equipamentos;
      if (isBundle) {
        if (raw.wellness)    saveData(mergeByDate(loadData(), raw.wellness));
        if (raw.trading)     saveTrades(Object.assign({}, loadTrades(), raw.trading));
        if (raw.meds)        saveMeds(mergeById(loadMeds(), raw.meds));
        if (raw.car)         saveCar(mergeById(loadCar(), raw.car));
        if (raw.therapy)     saveTherapy(mergeById(loadTherapy(), raw.therapy));
        if (raw.payments)    savePayments(mergeById(loadPayments(), raw.payments));
        if (raw.paymentTags) savePaymentTags(mergeById(loadPaymentTags(), raw.paymentTags));
        if (raw.exercises)   saveExercises(mergeById(loadExercises(), raw.exercises));
        if (raw.workoutDays) saveWorkoutDays(mergeById(loadWorkoutDays(), raw.workoutDays));
        if (raw.workoutPlans) saveWorkoutPlans(mergeById(loadWorkoutPlans(), raw.workoutPlans));
        if (raw.equipamentos) saveEquipamentos(mergeById(loadEquipamentos(), raw.equipamentos));
      } else {
        // Legacy: assume it's wellness data
        saveData(Object.assign({}, loadData(), raw));
      }
      renderCards(); renderRegistros(); renderPayments(); renderTagsPanel(); renderFilterPanel(); renderWorkouts();
      showToast('Importado com sucesso!');
    } catch(err) { showToast('Erro: arquivo inválido.', true); }
  };
  reader.readAsText(file); e.target.value = '';
}
