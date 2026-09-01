export const WEEKDAYS_PT = ['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
export const WEEKDAYS_SHORT = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

export function todayStr()   { return fmtISO(new Date()); }
export function fmtISO(d)    { return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
export function fmtDate(s)   { const [y,m,d]=s.split('-'); return `${d}/${m}/${y}`; }
export function weekdayOf(s) { return WEEKDAYS_PT[new Date(s+'T12:00:00').getDay()]; }
export function weekdayShortOf(s) { return WEEKDAYS_SHORT[new Date(s+'T12:00:00').getDay()]; }

export function offsetDate(s, n) {
  const d = new Date(s+'T12:00:00');
  d.setDate(d.getDate()+n);
  return fmtISO(d);
}

export function getDates(n, base) {
  base = base || todayStr();
  const out = [];
  for (let i=n-1;i>=0;i--) out.push(offsetDate(base,-i));
  return out;
}

export function daysBetween(a, b) {
  const da = new Date(a+'T12:00:00');
  const db = new Date(b+'T12:00:00');
  return Math.round((db - da) / 86400000);
}
