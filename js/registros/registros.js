import { medsLedger } from './meds.js';
import { carLedger } from './car.js';
import { therapyLedger } from './therapy.js';
import { mountPayments, renderPayments } from './payments.js';

export function initRegistros() {
  medsLedger.mount('reg-meds');
  carLedger.mount('reg-car');
  therapyLedger.mount('reg-therapy');
  mountPayments('reg-payments');
}

export function renderRegistros() {
  medsLedger.render();
  carLedger.render();
  therapyLedger.render();
  renderPayments();
}

export function setRegistrosTab(id, el) {
  document.querySelectorAll('#page-registros .tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('#page-registros .reg-tab-content').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('reg-' + id).classList.add('active');
}
