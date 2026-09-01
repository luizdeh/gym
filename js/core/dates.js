export const WEEKDAYS_PT = ['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
export const WEEKDAYS_SHORT = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

export function todayStr()   { return new Date().toISOString().slice(0,10); }
export function fmtDate(s)   { const [y,m,d]=s.split('-'); return `${d}/${m}/${y}`; }
export function weekdayOf(s) { return WEEKDAYS_PT[new Date(s+'T12:00:00').getDay()]; }
export function weekdayShortOf(s) { return WEEKDAYS_SHORT[new Date(s+'T12:00:00').getDay()]; }

export function offsetDate(s, n) {
  const d = new Date(s+'T12:00:00');
  d.setDate(d.getDate()+n);
  return d.toISOString().slice(0,10);
}

export function getDates(n, base) {
  base = base || todayStr();
  const out = [];
  for (let i=n-1;i>=0;i--) out.push(offsetDate(base,-i));
  return out;
}
