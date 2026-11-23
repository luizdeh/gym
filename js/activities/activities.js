import { loadData } from '../core/storage.js';
import { todayStr, offsetDate, fmtISO, WEEKDAYS_SHORT } from '../core/dates.js';
import { ACTIVITY_START, activityStarted, therapyDates } from './defs.js';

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

function cellMarksHtml(entry, therapy) {
  entry = entry || {};
  const marks = [];
  if (entry.natacao)  marks.push('<span class="week-dot week-dot-swim" title="Natação"></span>');
  if (entry.academia) marks.push(`<span class="week-gym-label" title="Academia">${entry.academiaTreino || '•'}</span>`);
  if (entry.tenis)    marks.push('<span class="week-dot week-dot-tenis" title="Tênis de mesa"></span>');
  if (entry.volei)    marks.push('<span class="week-dot week-dot-volei" title="Vôlei"></span>');
  if (entry.ensaio)   marks.push('<span class="week-dot week-dot-ensaio" title="Ensaio"></span>');
  if (therapy)        marks.push('<span class="week-dot week-dot-terapia" title="Terapia"></span>');
  return marks.length ? `<div class="week-cell-dots">${marks.join('')}</div>` : '';
}

// 1 session expected per week, from the week Terapia tracking started.
function expectedTherapySessions(weekDates) {
  return activityStarted('terapia', weekDates[weekDates.length - 1]) ? 1 : 0;
}

export function renderActivities() {
  const data  = loadData();
  const today = todayStr();
  const monday = getMondayOfWeek(today);
  const weekDates = [];
  for (let i=0;i<7;i++) weekDates.push(offsetDate(monday, i));

  // Summary this week
  const therapy = therapyDates();
  let swimWeek = 0, gymWeek = 0, tenisWeek = 0, voleiWeek = 0, ensaioWeek = 0, terapiaWeek = 0;
  weekDates.forEach(d => {
    if (data[d]?.natacao) swimWeek++;
    if (data[d]?.academia) gymWeek++;
    if (data[d]?.tenis) tenisWeek++;
    if (data[d]?.volei) voleiWeek++;
    if (data[d]?.ensaio) ensaioWeek++;
    if (therapy.has(d)) terapiaWeek++;
  });
  document.getElementById('volei-week-count').textContent  = voleiWeek;
  document.getElementById('ensaio-week-count').textContent = ensaioWeek;
  document.getElementById('terapia-week-count').textContent = terapiaWeek;
  const terapiaExpected = expectedTherapySessions(weekDates);
  document.getElementById('terapia-week-sub').textContent = terapiaExpected
    ? (terapiaWeek >= terapiaExpected ? '✓ Meta atingida (1x)' : 'de 1 sessão esperada')
    : 'sessões esta semana';
  document.getElementById('terapia-bar').style.width =
    (terapiaExpected ? Math.min(100, (terapiaWeek / terapiaExpected) * 100) : 0) + '%';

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
      cell.innerHTML = cellMarksHtml(data[d], therapy.has(d));
      grid.appendChild(cell);
    });

    container.appendChild(grid);
  }

  if (logOpen) renderActLog();
}

// ═══ FULL MONTH LOG (collapsible) ═══

function earliestActivityMonth(data) {
  const months = Object.keys(data)
    .filter(d => ['natacao','academia','tenis','volei','ensaio'].some(k => data[d]?.[k]))
    .concat([...therapyDates()])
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

  const therapy = therapyDates();
  const grid = document.getElementById('act-log-grid');
  grid.innerHTML = monthGridDates(logMonth).map(d => {
    if (!d) return `<div class="week-cell" style="visibility:hidden"></div>`;
    return `<div class="${cellClass(data[d])}">${cellMarksHtml(data[d], therapy.has(d))}</div>`;
  }).join('');

  const count = k => Object.keys(data).filter(d => d.startsWith(logMonth) && data[d][k]).length;
  const totals = [
    { key:'natacao',  icon:'ti-swimming',        color:'#2a78d6', n: count('natacao') },
    { key:'academia', icon:'ti-barbell',         color:'#8b5cf6', n: count('academia') },
    { key:'tenis',    icon:'ti-ping-pong',       color:'#e07b20', n: count('tenis') },
    { key:'volei',    icon:'ti-ball-volleyball', color:'#e5b822', n: count('volei') },
    { key:'ensaio',   icon:'ti-music',           color:'#e0559b', n: count('ensaio') },
    { key:'terapia',  icon:'ti-armchair',        color:'#14b8a6', n: [...therapy].filter(d => d.startsWith(logMonth)).length },
  ];
  // Hide activities that hadn't started yet by the end of this month.
  const monthEnd = logMonth + '-31';
  document.getElementById('act-log-totals').innerHTML = totals
    .filter(t => !ACTIVITY_START[t.key] || ACTIVITY_START[t.key] <= monthEnd)
    .map(t => `<div class="act-log-total"><i class="ti ${t.icon}" style="color:${t.color}"></i><span>${t.n}</span></div>`).join('');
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
