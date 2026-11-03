import { loadData } from '../core/storage.js';
import { todayStr, offsetDate, fmtISO, WEEKDAYS_SHORT } from '../core/dates.js';

const MONTHS_PT = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
// wDates/month grids start on Monday, so headers must too (WEEKDAYS_SHORT is Sunday-first).
const MONDAY_FIRST_LABELS = [1,2,3,4,5,6,0].map(i => WEEKDAYS_SHORT[i]);

// Pool days (Date.getDay(): Mon=1, Wed=3). A holiday on one of these
// removes it from that week's expected swim sessions.
const SWIM_WEEKDAYS = [1, 3];

let logOpen = false;
let logMonth = null; // 'YYYY-MM'

export function getMondayOfWeek(dateStr) {
  const d = new Date(dateStr+'T12:00:00');
  const day = d.getDay(); // 0=Sun
  const diff = (day === 0) ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return fmtISO(d);
}

function expectedSwimSessions(data, weekDates) {
  return weekDates.filter(d =>
    SWIM_WEEKDAYS.includes(new Date(d+'T12:00:00').getDay()) && !data[d]?.feriado
  ).length;
}

function cellClass(entry) {
  return entry?.feriado ? 'week-cell holiday' : 'week-cell';
}

function weekdayHeaderHtml() {
  return MONDAY_FIRST_LABELS.map(d => `<div class="week-day-lbl">${d}</div>`).join('');
}

function cellMarksHtml(entry) {
  if (!entry) return '';
  const marks = [];
  if (entry.natacao)  marks.push('<span class="week-dot week-dot-swim" title="Natação"></span>');
  if (entry.academia) marks.push(`<span class="week-gym-label" title="Academia">${entry.academiaTreino || '•'}</span>`);
  if (entry.tenis)    marks.push('<span class="week-dot week-dot-tenis" title="Tênis de mesa"></span>');
  return marks.length ? `<div class="week-cell-dots">${marks.join('')}</div>` : '';
}

export function renderActivities() {
  const data  = loadData();
  const today = todayStr();
  const monday = getMondayOfWeek(today);
  const weekDates = [];
  for (let i=0;i<7;i++) weekDates.push(offsetDate(monday, i));

  // Summary this week
  let swimWeek = 0, gymWeek = 0, tenisWeek = 0;
  weekDates.forEach(d => {
    if (data[d]?.natacao) swimWeek++;
    if (data[d]?.academia) gymWeek++;
    if (data[d]?.tenis) tenisWeek++;
  });

  const swimExpected = expectedSwimSessions(data, weekDates);
  document.getElementById('swim-week-count').textContent  = swimWeek;
  document.getElementById('swim-week-sub').textContent =
    `de ${swimExpected} ${swimExpected === 1 ? 'sessão esperada' : 'sessões esperadas'} (seg/qua)`;
  document.getElementById('gym-week-count').textContent   = gymWeek;
  document.getElementById('tenis-week-count').textContent = tenisWeek;

  const gymSub = gymWeek >= 4 ? '✓ Meta atingida (4x)' : gymWeek >= 3 ? '✓ Meta atingida (3x)' : `meta: 3–4 vezes/semana`;
  document.getElementById('gym-week-sub').textContent = gymSub;

  const swimPct = swimExpected > 0 ? (swimWeek/swimExpected)*100 : (swimWeek > 0 ? 100 : 0);
  document.getElementById('swim-bar').style.width = Math.min(100, swimPct) + '%';
  document.getElementById('gym-bar').style.width  = Math.min(100, (gymWeek/4)*100) + '%';

  // Last 4 weeks calendar
  const container = document.getElementById('act-weeks-container');
  container.innerHTML = '';

  for (let w=3; w>=0; w--) {
    const wMonday = getMondayOfWeek(offsetDate(today, -w*7));
    const wDates  = [];
    for (let i=0;i<7;i++) wDates.push(offsetDate(wMonday,i));

    const wNum = document.createElement('div');
    wNum.style.cssText = 'font-size:11px;color:var(--text-muted);margin-bottom:4px;margin-top:'+(w<3?'12px':'0');
    const wLabel = w===0 ? 'Esta semana' : w===1 ? 'Semana passada' : `Há ${w} semanas`;
    wNum.textContent = wLabel;
    container.appendChild(wNum);

    const hdr = document.createElement('div');
    hdr.className = 'act-week-header';
    hdr.innerHTML = weekdayHeaderHtml();
    container.appendChild(hdr);

    const grid = document.createElement('div');
    grid.className = 'act-week-grid';

    wDates.forEach(d => {
      const cell = document.createElement('div');
      cell.className = cellClass(data[d]);
      cell.innerHTML = cellMarksHtml(data[d]);
      grid.appendChild(cell);
    });

    container.appendChild(grid);
  }

  if (logOpen) renderActLog();
}

// ═══ FULL MONTH LOG (collapsible) ═══

function earliestActivityMonth(data) {
  const months = Object.keys(data)
    .filter(d => data[d]?.natacao || data[d]?.academia || data[d]?.tenis)
    .map(d => d.slice(0,7))
    .sort();
  return months.length ? months[0] : todayStr().slice(0,7);
}

function addMonths(key, n) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function monthGridDates(key) {
  const [y, m] = key.split('-').map(Number);
  const firstWeekday = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Mon=0..Sun=6
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(`${y}-${String(m).padStart(2,'0')}-${String(day).padStart(2,'0')}`);
  return cells;
}

function renderActLog() {
  const data = loadData();
  if (logMonth === null) logMonth = todayStr().slice(0, 7);
  const minMonth = earliestActivityMonth(data);
  const currentMonth = todayStr().slice(0, 7);

  const [y, m] = logMonth.split('-').map(Number);
  document.getElementById('act-log-month-label').textContent = `${MONTHS_PT[m-1]} ${y}`;
  document.getElementById('act-log-prev').disabled = logMonth <= minMonth;
  document.getElementById('act-log-next').disabled = logMonth >= currentMonth;

  document.getElementById('act-log-weekday-header').innerHTML = weekdayHeaderHtml();

  const grid = document.getElementById('act-log-grid');
  grid.innerHTML = monthGridDates(logMonth).map(d => {
    if (!d) return `<div class="week-cell" style="visibility:hidden"></div>`;
    return `<div class="${cellClass(data[d])}">${cellMarksHtml(data[d])}</div>`;
  }).join('');

  let swim = 0, gym = 0, tenis = 0;
  Object.keys(data).forEach(d => {
    if (!d.startsWith(logMonth)) return;
    if (data[d].natacao)  swim++;
    if (data[d].academia) gym++;
    if (data[d].tenis)    tenis++;
  });
  document.getElementById('act-log-totals').innerHTML = `
    <div class="act-log-total"><i class="ti ti-swimming" style="color:#2a78d6"></i><span>${swim}</span></div>
    <div class="act-log-total"><i class="ti ti-barbell" style="color:#8b5cf6"></i><span>${gym}</span></div>
    <div class="act-log-total"><i class="ti ti-ping-pong" style="color:#e07b20"></i><span>${tenis}</span></div>`;
}

export function initActLog() {
  const toggle = document.getElementById('act-log-toggle');
  const body   = document.getElementById('act-log-body');
  const prev   = document.getElementById('act-log-prev');
  const next   = document.getElementById('act-log-next');
  if (!toggle) return;

  toggle.addEventListener('click', () => {
    logOpen = !logOpen;
    body.style.display = logOpen ? '' : 'none';
    toggle.classList.toggle('open', logOpen);
    if (logOpen) renderActLog();
  });
  prev.addEventListener('click', () => { logMonth = addMonths(logMonth || todayStr().slice(0,7), -1); renderActLog(); });
  next.addEventListener('click', () => { logMonth = addMonths(logMonth || todayStr().slice(0,7), 1); renderActLog(); });
}
