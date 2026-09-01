import { loadData } from '../core/storage.js';
import { todayStr, offsetDate, WEEKDAYS_SHORT } from '../core/dates.js';

export function getMondayOfWeek(dateStr) {
  const d = new Date(dateStr+'T12:00:00');
  const day = d.getDay(); // 0=Sun
  const diff = (day === 0) ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0,10);
}

export function renderActivities() {
  const data  = loadData();
  const today = todayStr();
  const monday = getMondayOfWeek(today);
  const weekDates = [];
  for (let i=0;i<7;i++) weekDates.push(offsetDate(monday, i));

  // Summary this week
  let swimWeek = 0, gymWeek = 0;
  weekDates.forEach(d => {
    if (data[d]?.natacao) swimWeek++;
    if (data[d]?.academia) gymWeek++;
  });

  document.getElementById('swim-week-count').textContent = swimWeek;
  document.getElementById('gym-week-count').textContent  = gymWeek;

  const gymSub = gymWeek >= 4 ? '✓ Meta atingida (4x)' : gymWeek >= 3 ? '✓ Meta atingida (3x)' : `meta: 3–4 vezes/semana`;
  document.getElementById('gym-week-sub').textContent = gymSub;

  document.getElementById('swim-bar').style.width = Math.min(100, (swimWeek/2)*100) + '%';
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
    WEEKDAYS_SHORT.forEach(d => {
      const el = document.createElement('div');
      el.className = 'week-day-lbl'; el.textContent = d;
      hdr.appendChild(el);
    });
    container.appendChild(hdr);

    const grid = document.createElement('div');
    grid.className = 'act-week-grid';

    wDates.forEach(d => {
      const cell = document.createElement('div');
      cell.className = 'week-cell';
      const past = d <= today;
      const swim = !!data[d]?.natacao;
      const gym  = !!data[d]?.academia;
      const dayOfWeek = new Date(d+'T12:00:00').getDay(); // 0=Sun,1=Mon
      const swimExpected = dayOfWeek===1 || dayOfWeek===3; // Mon or Wed

      if (swim && gym)       { cell.classList.add('done-both'); cell.textContent = '✓'; }
      else if (swim)         { cell.classList.add('done-swim'); cell.textContent = '🏊'; }
      else if (gym)          { cell.classList.add('done-gym');  cell.textContent = '🏋️'; }
      else if (past && swimExpected && d < today) { cell.classList.add('expected-miss'); cell.textContent = '!'; }
      else                   { cell.classList.add('empty'); cell.textContent = '·'; }

      grid.appendChild(cell);
    });

    container.appendChild(grid);
  }
}
