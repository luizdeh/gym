const STORE_KEY = 'wellness_v1';
const TRADE_KEY = 'trading_v1';

export function loadData()    { try { return JSON.parse(localStorage.getItem(STORE_KEY))  || {}; } catch(e) { return {}; } }
export function saveData(d)   { localStorage.setItem(STORE_KEY, JSON.stringify(d)); }
export function loadTrades()  { try { return JSON.parse(localStorage.getItem(TRADE_KEY)) || {}; } catch(e) { return {}; } }
export function saveTrades(d) { localStorage.setItem(TRADE_KEY, JSON.stringify(d)); }
