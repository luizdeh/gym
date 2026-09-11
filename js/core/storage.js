const STORE_KEY    = 'wellness_v1';
const TRADE_KEY     = 'trading_v1';
const MEDS_KEY       = 'meds_v1';
const CAR_KEY        = 'car_v1';
const THERAPY_KEY    = 'therapy_v1';
const PAYMENTS_KEY   = 'payments_v1';
const PAYMENT_TAGS_KEY = 'payment_tags_v1';

export function loadData()      { try { return JSON.parse(localStorage.getItem(STORE_KEY))    || {}; } catch(e) { return {}; } }
export function saveData(d)     { localStorage.setItem(STORE_KEY, JSON.stringify(d)); }
export function loadTrades()    { try { return JSON.parse(localStorage.getItem(TRADE_KEY))    || {}; } catch(e) { return {}; } }
export function saveTrades(d)   { localStorage.setItem(TRADE_KEY, JSON.stringify(d)); }
export function loadMeds()      { try { return JSON.parse(localStorage.getItem(MEDS_KEY))      || []; } catch(e) { return []; } }
export function saveMeds(d)     { localStorage.setItem(MEDS_KEY, JSON.stringify(d)); }
export function loadCar()       { try { return JSON.parse(localStorage.getItem(CAR_KEY))       || []; } catch(e) { return []; } }
export function saveCar(d)      { localStorage.setItem(CAR_KEY, JSON.stringify(d)); }
export function loadTherapy()   { try { return JSON.parse(localStorage.getItem(THERAPY_KEY))   || []; } catch(e) { return []; } }
export function saveTherapy(d)  { localStorage.setItem(THERAPY_KEY, JSON.stringify(d)); }
export function loadPayments()  { try { return JSON.parse(localStorage.getItem(PAYMENTS_KEY))  || []; } catch(e) { return []; } }
export function savePayments(d) { localStorage.setItem(PAYMENTS_KEY, JSON.stringify(d)); }
export function loadPaymentTags()  { try { return JSON.parse(localStorage.getItem(PAYMENT_TAGS_KEY)) || []; } catch(e) { return []; } }
export function savePaymentTags(d) { localStorage.setItem(PAYMENT_TAGS_KEY, JSON.stringify(d)); }
