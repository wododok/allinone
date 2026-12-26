const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const date = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const weekStart = d => add(d, -((d.getDay() + 6) % 7)); // 월요일 시작
const DOW = '일월화수목금토';
const EN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const INKS = ['#1E1E1E','#ffffff','#8d8d8d','#c2708f','#5573a8','#6f8f5f'];
const COLORS = ['#cbb8ce','#f4eca8','#cdf0a8','#9db1da','#f29bd2','#cddadb','#dfd9c6'];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const won = n => Number(n).toLocaleString('ko-KR') + '원';
const TONES = ['#1E1E1E','#a9a59b','#cbb8ce','#9db1da','#cdf0a8','#f4eca8','#f29bd2','#cddadb'];
function catDefaults() { return [{id:'cat_general', name:'일반', tone:0}, {id:'cat_todo', name:'할 일', tone:1}, {id:'cat_routine', name:'루틴', tone:2}]; }
const fresh = () => ({diary:{}, plans:[], todos:{}, todoCats:catDefaults(), habits:[], expenses:[], highlight:{}, stickers:[], decos:{}, appleEvents:[], scale:1, dim:50, fontName:'', ui:{habitView:'month'}});

let S = fresh(), tab = 'home', cursor = new Date(), openDay = null, deco = false, sel = null, shownDay = '';
let todoFilter = 'all', todoAddCat = null, todoCalOpen = false, archOpen = false, memoDraft = null;
const urls = {};
const save = () => DB.set('state', S).catch(() => alert('저장하지 못했어요. 저장 공간을 확인해 주세요.'));

/* ---------- 조각 ---------- */
const title = (t, r = '') => `<div class="title"><span>${t}</span>${r}</div>`;
const head = (t, r = '', link = '', scrollTo = '') => link
  ? `<button class="head tap" data-a="tab" data-v="${link}"${scrollTo ? ` data-s="${scrollTo}"` : ''}><h2>${t}</h2><span class="meta">${r}<i class="chev" aria-hidden="true">›</i></span></button>`
  : `<div class="head"><h2>${t}</h2><span class="meta">${r}</span></div>`;
const arrows = () => `<div class="arrows"><button data-a="move" data-v="-1" aria-label="이전">‹</button><button data-a="today" aria-label="오늘">•</button><button data-a="move" data-v="1" aria-label="다음">›</button></div>`;
const topbar = (t, sub = '', withArrows = true, withDeco = false) => `<div class="topbar"><button class="goback" data-a="back" aria-label="뒤로">‹</button><div class="tb"><h2>${t}</h2>${sub ? `<small>${sub}</small>` : ''}${withArrows ? arrows() : ''}${withDeco ? `<button class="tdeco decoToggle${deco ? ' on' : ''}" data-a="deco" aria-label="다꾸">다꾸</button>` : ''}</div></div>`;

const plansOn = k => S.plans.filter(p => p.start <= k && k <= p.end);
function calendar(start, weeks, month, max = 3) {
  let h = '<div class="dow">' + ['MON','TUE','WED','THU','FRI','SAT','SUN'].map(d => `<span>${d}</span>`).join('') + '</div>';
  for (let w = 0; w < weeks; w++) {
    const days = Array.from({length:7}, (_, i) => add(start, w * 7 + i)), keys = days.map(key);
    h += '<div class="week"><div class="days">' + days.map((d, i) => {
      const k = keys[i], has = S.diary[k] || (S.todos[k] || []).length;
      return `<button class="day${k === key(new Date()) ? ' today' : ''}${month != null && d.getMonth() !== month ? ' out' : ''}" data-a="day" data-v="${k}" aria-label="${long(d)}"><b>${pad(d.getDate())}</b>${has ? '<i class="dot"></i>' : ''}${appleOn(k).length ? '<i class="adot" aria-label="애플 캘린더 일정"></i>' : ''}</button>`;
    }).join('') + '</div><div class="tapes">';
    // 겹치는 일정은 아래 줄로. 최대 3줄까지 보여 줌
    const lanes = [], hidden = Array(7).fill(0);
    for (const p of S.plans.filter(p => p.start <= keys[6] && p.end >= keys[0]).sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end))) {
      const a = p.start < keys[0] ? 0 : keys.indexOf(p.start), b = p.end > keys[6] ? 6 : keys.indexOf(p.end);
      let n = lanes.findIndex(end => end < a);
      if (n < 0) n = lanes.length;
      if (n >= max) { for (let i = a; i <= b; i++) hidden[i]++; continue; }
      lanes[n] = b;
      h += `<button class="tape" data-a="plan" data-v="${esc(p.id)}" style="grid-column:${a + 1}/${b + 2};grid-row:${n + 1};background:${COLORS[p.color] || COLORS[0]}">${esc(p.title)}</button>`;
    }
    h += hidden.map((n, i) => n ? `<span class="more" style="grid-column:${i + 1};grid-row:${max + 1}">+${n}</span>` : '').join('');
    h += '</div></div>';
  }
  return h;
}
const planRows = list => list.map(p => `<div class="row pad"><span class="bar" style="background:${COLORS[p.color] || COLORS[0]}"></span><span class="grow">${esc(p.title)}<small>${range(p)}${p.memo ? ' · ' + esc(p.memo) : ''}</small></span><button class="x" data-a="planDel" data-v="${esc(p.id)}" aria-label="일정 삭제">×</button></div>`).join('');
const range = p => `${date(p.start).getMonth() + 1}/${date(p.start).getDate()}${p.end > p.start ? ` – ${date(p.end).getMonth() + 1}/${date(p.end).getDate()}` : ''}`;
const planForm = (k, p) => {
  const color = p ? p.color : S.plans.length % COLORS.length;
  return `<form class="plan" data-f="plan"><input type="hidden" name="id" value="${p ? esc(p.id) : ''}"><input name="t" placeholder="+ 일정" value="${esc(p?.title)}" required autocomplete="off"><textarea name="memo" rows="2" placeholder="메모">${esc(p?.memo)}</textarea><input type="date" name="start" value="${p ? esc(p.start) : k}" required aria-label="시작일"><input type="date" name="end" value="${p ? esc(p.end) : k}" required aria-label="종료일"><span class="swatches">${COLORS.map((c, i) => `<input type="radio" name="color" value="${i}" style="background:${c}" aria-label="색 ${i + 1}"${i === color ? ' checked' : ''}>`).join('')}</span><button class="ok">${p ? '저장' : '추가'}</button></form>`;
};

const todos = k => (S.todos[k] || []).map(t =>
  `<div class="row"><button class="check${t.done ? ' on' : ''}" data-a="todo" data-d="${k}" data-v="${esc(t.id)}" aria-label="완료">${t.done ? '✓' : ''}</button><span class="grow${t.done ? ' done' : ''}">${esc(t.t)}</span><button class="x" data-a="todoDel" data-d="${k}" data-v="${esc(t.id)}" aria-label="삭제">×</button></div>`).join('')
  + `<form class="add" data-f="todo" data-d="${k}"><input name="t" placeholder="+ 할 일" enterkeyhint="done" autocomplete="off"></form>`;

/* ---------- 해빗 엔진 ---------- */
const EMOJI_FALLBACK = ['🌿','💧','🏃','📖','🧘','☕','✍️','🌙'];
const EMOJI_PALETTE = ['💧','🏃','📖','🧘','💊','🥗','🛏️','✍️','☕','🎧','🌿','🧹','🧴','🚶','💪','🎨','🧠','☀️','🌙','🍎','🚭','💰','📝','🪥','🧺','🐾','🎹','🛒','🙏','📵'];
function guessEmoji(name, i = 0) {
  const n = String(name || '');
  if (/물|마시|수분|음수/.test(n)) return '💧';
  if (/운동|러닝|달리|걷|산책|조깅/.test(n)) return '🏃';
  if (/책|독서|읽/.test(n)) return '📖';
  if (/명상|요가|마음|호흡/.test(n)) return '🧘';
  if (/약|영양제|비타민/.test(n)) return '💊';
  if (/식단|샐러드|야채|채소|과일|건강/.test(n)) return '🥗';
  if (/잠|수면|자기|취침/.test(n)) return '🛏️';
  if (/일기|글|쓰기|메모|기록/.test(n)) return '✍️';
  if (/커피|차|티/.test(n)) return '☕';
  if (/음악|듣기|노래/.test(n)) return '🎧';
  if (/청소|정리|빨래|설거지/.test(n)) return '🧹';
  return EMOJI_FALLBACK[Math.abs(i) % EMOJI_FALLBACK.length];
}
const emojiOf = (h, i) => h.emoji || guessEmoji(h.name, i ?? S.habits.indexOf(h));
const freqOf = h => h.freq || {t:'daily'};
const scheduled = (h, d) => { const f = freqOf(h); return f.t === 'days' ? (f.days || []).includes(d.getDay()) : true; };
const hViewMode = () => (S.ui && S.ui.habitView === 'week' ? 'week' : 'month');
function habitMonth(h, y, m) {
  const days = new Date(y, m + 1, 0).getDate();
  const f = freqOf(h);
  let done = 0, target = 0;
  const weeks = new Set();
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad(m + 1)}-${pad(d)}`, dt = new Date(y, m, d);
    if ((((h.marks || {})[k]) || 0) === 1) done++;
    if (f.t === 'days') { if ((f.days || []).includes(dt.getDay())) target++; }
    else if (f.t === 'week') weeks.add(key(weekStart(dt)));
    else target++;
  }
  if (f.t === 'week') target = Math.max(1, (+f.n || 1) * Math.max(1, weeks.size));
  return {done, target, pct: target ? Math.min(100, Math.round(done / target * 100)) : 0};
}
function streakInfo(h) {
  const f = freqOf(h), startK = h.start || key(new Date());
  const today = new Date(), tK = key(today);
  const marked = k => (((h.marks || {})[k]) || 0) === 1;
  if (f.t === 'week') {
    const n = Math.max(1, +f.n || 1);
    const wc = ws => { let c = 0; for (let i = 0; i < 7; i++) if (marked(key(add(ws, i)))) c++; return c; };
    let ws = weekStart(today), cur = 0;
    if (wc(ws) >= n) { cur = 1; } ws = add(ws, -7);
    for (let g = 0; g < 600 && key(add(ws, 6)) >= startK && wc(ws) >= n; g++) { cur++; ws = add(ws, -7); }
    let best = 0, run = 0;
    for (let w = weekStart(date(startK)), end = weekStart(today); w <= end; w = add(w, 7)) { if (wc(w) >= n) { run++; if (run > best) best = run; } else run = 0; }
    return {cur, best: Math.max(best, cur), unit:'주'};
  }
  const due = d => scheduled(h, d);
  let d = new Date(today.getFullYear(), today.getMonth(), today.getDate()), cur = 0;
  if (due(d) && marked(tK)) cur++;
  d = add(d, -1);
  for (let g = 0; g < 2000 && key(d) >= startK; g++) {
    if (!due(d)) { d = add(d, -1); continue; }
    if (marked(key(d))) { cur++; d = add(d, -1); } else break;
  }
  let best = 0, run = 0;
  for (let x = date(startK); x <= today; x = add(x, 1)) {
    if (!due(x)) continue;
    if (marked(key(x))) { run++; if (run > best) best = run; } else run = 0;
  }
  return {cur, best: Math.max(best, cur), unit:'일'};
}
function habitWeekStat(h, ws) {
  const today = new Date(), tK = key(today), f = freqOf(h), startK = h.start || '';
  let done = 0, target = 0;
  for (let i = 0; i < 7; i++) {
    const d = add(ws, i), k = key(d);
    if (k > tK) break;
    if (k < startK) continue;
    if (f.t === 'days' && !(f.days || []).includes(d.getDay())) continue;
    target++;
    if ((((h.marks || {})[k]) || 0) === 1) done++;
  }
  if (f.t === 'week') target = Math.max(1, Math.min(Math.max(1, +f.n || 1), target));
  return {done, target};
}
const hfreqText = h => {
  const f = freqOf(h);
  if (f.t === 'week') return `주 ${f.n || 3}회`;
  if (f.t === 'days') return `매주 ${(f.days || []).slice().sort((a, b) => ((a || 7) - (b || 7))).map(d => DOW[d]).join('·')}`;
  return '매일';
};
function hCellParts(h, d, tK, startK) {
  const k = key(d), mk = (h.marks || {})[k] || 0, note = (h.notes || {})[k];
  const isFuture = k > tK, isToday = k === tK;
  const off = !scheduled(h, d);
  const cls = ['hcell'];
  if (isFuture) cls.push('future');
  if (isToday) cls.push('today');
  if (mk === 1) cls.push('on'); else if (mk === 2) cls.push('part'); else if (mk === 3) cls.push('skip');
  else if (!isFuture && off) cls.push('off');
  const hasNote = !!(note && (note.memo || note.val != null));
  if (hasNote) cls.push('hasnote');
  let body = '';
  if (mk === 1 || mk === 2) body = `<span class="he">${esc(emojiOf(h))}</span>`;
  else if (mk === 3) body = '<span class="hx">×</span>';
  else if (!isFuture && !off) body = '<i class="hd0"></i>';
  const attrs = isFuture ? '' : ` data-h="${esc(h.id)}" data-d="${k}" data-lp="1"`;
  const nd = hasNote ? '<i class="hndot"></i>' : '';
  const aria = `${d.getMonth() + 1}월 ${d.getDate()}일 ${h.name} ${mk === 1 ? '달성' : '미달성'}`;
  return {k, cls, body, attrs, nd, aria};
}
function hCellMonth(h, d, tK, startK) {
  const p = hCellParts(h, d, tK, startK);
  return `<button class="${p.cls.join(' ')}"${p.attrs} aria-label="${esc(p.aria)}"><i class="hn">${d.getDate()}</i>${p.body}${p.nd}</button>`;
}
function hCellWeek(h, d, tK, startK) {
  const p = hCellParts(h, d, tK, startK);
  return `<button class="${p.cls.join(' ')} wk"${p.attrs} aria-label="${esc(p.aria)}"><i class="hwkd">${DOW[d.getDay()]}</i><i class="hn">${d.getDate()}</i>${p.body}${p.nd}</button>`;
}
function hMonthGrid(h, y, m) {
  const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7, tK = key(new Date()), startK = h.start || '';
  let out = `<span class="hdowrow">${['월','화','수','목','금','토','일'].map(w => `<span class="hdow">${w}</span>`).join('')}</span>`;
  for (let i = 0; i < lead; i++) out += '<span class="hcell blank"></span>';
  for (let d = 1; d <= days; d++) out += hCellMonth(h, new Date(y, m, d), tK, startK);
  const trail = (7 - (lead + days) % 7) % 7;
  for (let i = 0; i < trail; i++) out += '<span class="hcell blank"></span>';
  return `<div class="hgrid">${out}</div>`;
}
function hWeekGrid(h, anchor) {
  const ws = weekStart(anchor), tK = key(new Date()), startK = h.start || '';
  let out = '';
  for (let i = 0; i < 7; i++) out += hCellWeek(h, add(ws, i), tK, startK);
  return `<div class="hgrid wk">${out}</div>`;
}
function habitsSmall(k) {
  const now = new Date();
  return S.habits.filter(h => !h.archived).map(h => {
    const s = habitMonth(h, now.getFullYear(), now.getMonth()), st = streakInfo(h), on = (((h.marks || {})[k]) || 0) === 1;
    return `<div class="hrow"><span class="hemo">${esc(emojiOf(h))}</span><span class="grow">${esc(h.name)}<small>🔥 ${st.cur}${st.unit} · ${s.pct}%</small></span><button class="hdot${on ? ' on' : ''}" data-a="hToggle" data-d="${k}" data-v="${esc(h.id)}" aria-label="${esc(h.name)} 체크">✓</button></div>`;
  }).join('') + `<form class="add" data-f="habit"><input name="t" placeholder="+ 습관" enterkeyhint="done" autocomplete="off"></form>`;
}
function habitCard(h, y, m, wv, anchor) {
  const s = habitMonth(h, y, m), st = streakInfo(h), unit = esc(h.unit || '');
  const noteList = Object.entries(h.notes || {}).filter(([, v]) => v && (v.memo || v.val != null)).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 2);
  return `<article class="hcard${s.pct >= 100 ? ' full' : ''}">
    <div class="hct">
      <span class="hcu">${esc(emojiOf(h))}</span>
      <div class="hctt"><b>${esc(h.name)}</b><small>${hfreqText(h)}${h.target ? ` · 목표 ${h.target}${unit}` : ''}</small></div>
      <button class="hcmore" data-a="hMenu" data-v="${esc(h.id)}" aria-label="목표 설정">⋯</button>
    </div>
    <div class="hcb">
      <span class="hb fire">🔥 ${st.cur}${st.unit}</span>
      <span class="hb">${m + 1}월 <b>${s.done}</b>/${s.target} <em>(${s.pct}%)</em></span>
      ${st.best > st.cur ? `<span class="hb">최고 ${st.best}${st.unit}</span>` : ''}
    </div>
    <div class="mbar"><i style="width:${s.pct}%"></i></div>
    ${wv === 'week' ? hWeekGrid(h, anchor) : hMonthGrid(h, y, m)}
    ${noteList.length ? `<div class="hlog">${noteList.map(([k, v]) => `<span><b>${Number(k.slice(5, 7))}.${k.slice(8, 10)}</b>${v.val != null ? `${esc(String(v.val))}${unit}` : ''}${v.val != null && v.memo ? ' · ' : ''}${v.memo ? esc(v.memo) : ''}</span>`).join('')}</div>` : ''}
  </article>`;
}

/* ---------- 투두(투두메이트 스타일) 헬퍼 ---------- */
// 주간 스트립과 월간 캘린더는 하나의 그리드다. 접으면 선택한 날짜가 속한 주(월~일) 한 줄만 남고,
// 펼치면 같은 줄이 제자리에서 그 달 전체(4~6주)로 자란다. (tcw 행을 0fr↔1fr로 전환)
const TCAL_DOW = ['월','화','수','목','금','토','일'];
const tCalRowsTpl = (weeks, selRow, open) => Array.from({length: weeks}, (_, w) => (open || w === selRow) ? '1fr' : '0fr').join(' ');
function tCalendar() {
  const y = cursor.getFullYear(), m = cursor.getMonth();
  const first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
  const start = weekStart(first), weeks = Math.ceil(((first.getDay() + 6) % 7 + last.getDate()) / 7);
  const tk = key(new Date()), sel = key(cursor), sws = key(weekStart(cursor));
  let selRow = 0;
  for (let w = 0; w < weeks; w++) if (key(add(start, w * 7)) === sws) selRow = w;
  let rows = '';
  for (let w = 0; w < weeks; w++) {
    let cells = '';
    for (let i = 0; i < 7; i++) {
      const d = add(start, w * 7 + i), k = key(d), inM = d.getMonth() === m;
      const list = S.todos[k] || [], rem = list.filter(t => !t.done).length;
      cells += `<button class="tcday${inM ? '' : ' out'}${k === sel ? ' sel' : ''}${inM && k === tk ? ' today' : ''}" data-a="tDate" data-v="${k}" aria-label="${long(d)}"><b>${d.getDate()}${list.length ? `<i class="${rem ? 'tleft' : 'tdone'}" aria-hidden="true">${rem || '✓'}</i>` : ''}</b></button>`;
    }
    const fold = !todoCalOpen && w !== selRow;
    rows += `<div class="tcw${w === selRow ? ' cur' : ''}"${fold ? ' style="opacity:0" inert aria-hidden="true"' : ''}><div class="tcdays">${cells}</div></div>`;
  }
  return `<div class="tcal${todoCalOpen ? ' open' : ''}">
    <div class="tcdow">${TCAL_DOW.map(w => `<span>${w}</span>`).join('')}</div>
    <div class="tcweeks" data-rows="${weeks}" data-sel="${selRow}" style="grid-template-rows:${tCalRowsTpl(weeks, selRow, todoCalOpen)}">${rows}</div>
  </div>`;
}
const catOf = t => (t.cat && S.todoCats.some(c => c.id === t.cat)) ? t.cat : S.todoCats[0].id;
function todoRow(t, k) {
  return `<div class="trow${t.done ? ' done' : ''}"><button class="tcheck${t.done ? ' on' : ''}" data-a="tToggle" data-d="${k}" data-v="${esc(t.id)}" aria-label="완료">✓</button><span class="tgrow">${esc(t.t)}</span><button class="tmore" data-a="tMenu" data-d="${k}" data-v="${esc(t.id)}" aria-label="더보기">⋯</button></div>`;
}
function todoCatHtml(c, k) {
  const items = (S.todos[k] || []).filter(t => catOf(t) === c.id);
  const shown = todoFilter === 'left' ? items.filter(t => !t.done) : items;
  const done = items.filter(t => t.done).length;
  const open = todoAddCat === c.id;
  return `<section class="tcat">
    <div class="tcat-head"><i class="cdot" style="background:${TONES[c.tone] || TONES[0]}"></i><b>${esc(c.name)}</b><small>${done}/${items.length}</small>
      <button class="tcat-more" data-a="tCatMenu" data-v="${esc(c.id)}" aria-label="${esc(c.name)} 설정">⋯</button>
      <button class="tcat-plus" data-a="tCatOpen" data-v="${esc(c.id)}" aria-label="${esc(c.name)}에 추가">＋</button></div>
    ${open ? `<form class="tadd" data-f="todoAdd" data-c="${esc(c.id)}" data-d="${k}"><input name="t" id="taddInput" placeholder="${esc(c.name)}에 할 일 추가" autocomplete="off" enterkeyhint="done"><button class="tadd-go" type="submit">추가</button><button class="tadd-x" type="button" data-a="tCatOpen" data-v="${esc(c.id)}" aria-label="닫기">×</button></form>` : ''}
    ${shown.map(t => todoRow(t, k)).join('')}
    ${!items.length && !open && todoFilter === 'all' ? '<div class="tempty-row">＋ 로 할 일을 추가해 보세요</div>' : ''}
  </section>`;
}

/* ---------- 애플 캘린더(Supabase) 헬퍼 ---------- */
const ICAL = '<svg class="ical" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3.5" width="12" height="10" rx="2"/><path d="M2 6.8h12M5.5 1.8v2.6M10.5 1.8v2.6"/></svg>';
function appleOn(k) {
  const a = date(k).getTime(), b = a + 864e5, list = S.appleEvents || [];
  return list.filter(e => {
    const s = new Date(e.start_at).getTime(); if (isNaN(s)) return false;
    let en = e.end_at ? new Date(e.end_at).getTime() : NaN;
    if (isNaN(en) || en <= s) en = e.all_day ? s + 864e5 : s + 1;
    return s < b && en > a;
  }).sort((x, y) => (Number(!!y.all_day) - Number(!!x.all_day)) || String(x.start_at).localeCompare(String(y.start_at)));
}
function fmtApple(e) {
  const s = new Date(e.start_at);
  if (e.all_day) return '종일';
  const t = d => `${d.getHours() < 12 ? '오전' : '오후'} ${((d.getHours() + 11) % 12) + 1}:${pad(d.getMinutes())}`;
  const en = e.end_at ? new Date(e.end_at) : null;
  return en && en.getTime() > s.getTime() ? `${t(s)} – ${t(en)}` : t(s);
}
function appleBlock(k, inSheet) {
  const list = appleOn(k); if (!list.length) return '';
  return `<div class="applebox${inSheet ? ' insheet' : ''}"><div class="appleh">${ICAL}<span>애플 캘린더</span></div>${list.map(e => `<div class="arow">${ICAL}<span class="agrow">${esc(e.title)}${e.calendar_name ? `<small>${esc(e.calendar_name)}</small>` : ''}</span><span class="atime">${esc(fmtApple(e))}</span></div>`).join('')}</div>`;
}
const SB_LS = 'dot-supabase';
function sbCfg() { try { return JSON.parse(localStorage.getItem(SB_LS) || '{}') || {}; } catch { return {}; } }
function sbSaveCfg(c) { try { localStorage.setItem(SB_LS, JSON.stringify(c)); } catch {} }
// 붙여넣은 주소가 .../rest/v1/ 나 끝 슬래시여도 Base URL만 남김
const sbBase = u => String(u || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '').replace(/\/+$/, '');
// 구형 JWT(eyJ…) anon key일 때만 Authorization을 붙임. 신형 sb_publishable_… 는 apikey 헤더만.
const sbHeaders = key => { const h = { apikey: key, Accept: 'application/json' }; if (/^eyJ/.test(key)) h.Authorization = `Bearer ${key}`; return h; };
function sbCollect(form) {
  const c = sbCfg();
  c.url = sbBase(((form.querySelector('[name=url]') || {}).value || '').trim());
  c.key = ((form.querySelector('[name=key]') || {}).value || '').trim();
  c.token = ((form.querySelector('[name=token]') || {}).value || '').trim();
  sbSaveCfg(c); return c;
}
const fmtWhen = iso => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}.${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function appleSettings() {
  const c = sbCfg();
  const st = c.lastStatus === 'ok' ? '성공' : c.lastStatus === 'error' ? '실패' : c.lastStatus === 'loading' ? '불러오는 중…' : '';
  const info = c.lastAt ? `마지막 동기화 ${fmtWhen(c.lastAt)} · <b>${st}</b>${c.lastMsg ? ` · ${esc(c.lastMsg)}` : ''}` : '아직 동기화한 적이 없어요.';
  return `<form class="sbset" data-f="sbSave">
    <label><span>Project URL</span><input name="url" inputmode="url" autocomplete="off" placeholder="https://xxxx.supabase.co" value="${esc(c.url || '')}"></label>
    <label><span>Publishable Key <small>또는 anon key</small></span><input name="key" autocomplete="off" placeholder="sb_publishable_… 또는 eyJ…" value="${esc(c.key || '')}"></label>
    <label><span>동기화 토큰 <small>선택 · sync_key</small></span><input name="token" autocomplete="off" placeholder="예: yujeong" value="${esc(c.token || '')}"></label>
    <div class="sbrow"><button type="submit" class="sb-save">저장</button><button type="button" class="sb-sync" data-a="sbSync">지금 불러오기</button></div>
    <p class="sbinfo">${info}</p>
    <p class="sbtip">아이폰 단축어가 매일 Supabase의 calendar_events 표로 일정을 보내면 여기서 불러와 캘린더에 은은하게 표시해요. 입력한 값은 이 기기에만 저장돼요.</p>
  </form>`;
}
async function appleSync() {
  const c = sbCfg();
  const base = sbBase(c.url), key = (c.key || '').trim(), tok = (c.token || '').trim();
  if (!/^https?:\/\//.test(base) || !key) { c.lastStatus = 'error'; c.lastMsg = 'URL과 Key를 입력해 주세요'; sbSaveCfg(c); refresh(); toast('Project URL과 Key를 먼저 입력해 주세요'); return; }
  c.lastStatus = 'loading'; c.lastMsg = ''; sbSaveCfg(c); refresh();
  try {
    let q = `${base}/rest/v1/calendar_events?select=*&order=start_at.asc`;
    if (tok) q += `&sync_key=eq.${encodeURIComponent(tok)}`;
    const r = await fetch(q, { headers: sbHeaders(key) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const rows = await r.json();
    if (!Array.isArray(rows)) throw new Error('응답 형식이 올바르지 않아요');
    S.appleEvents = rows.filter(e => e && e.start_at).map(e => ({ id: String(e.id ?? uid()), title: String(e.title ?? ''), start_at: String(e.start_at), end_at: e.end_at ? String(e.end_at) : null, all_day: !!e.all_day, calendar_name: e.calendar_name ? String(e.calendar_name) : '', sync_key: e.sync_key ? String(e.sync_key) : '', updated_at: e.updated_at ? String(e.updated_at) : null }));
    await save();
    c.lastAt = new Date().toISOString(); c.lastStatus = 'ok'; c.lastMsg = `${S.appleEvents.length}개 일정`;
    sbSaveCfg(c); refresh(); toast(`애플 캘린더 ${S.appleEvents.length}개 일정을 불러왔어요`);
  } catch (err) {
    c.lastAt = new Date().toISOString(); c.lastStatus = 'error'; c.lastMsg = String((err && err.message) || '불러오지 못했어요');
    sbSaveCfg(c); refresh(); toast('애플 캘린더를 불러오지 못했어요');
  }
}
let toastT = 0;
function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1800);
}

function expensesOn(k) {
  const d = date(k), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return S.expenses.filter(e => {
    if (k < e.day || (e.end && k > e.end)) return false;
    const s = date(e.day);
    if (e.every === '매주') return s.getDay() === d.getDay();
    if (e.every === '매월') return d.getDate() === Math.min(s.getDate(), last);
    return k === e.day;
  });
}
const sum = list => list.reduce((a, e) => a + e.amt, 0);
const expenseList = k => expensesOn(k).map(e => `<button class="row" data-a="expense" data-d="${k}" data-v="${esc(e.id)}"><span class="grow">${e.every ? `<span class="badge">${esc(e.every)}</span>` : ''}</span><span class="money">${won(e.amt)}<small>${esc(e.memo)}</small></span></button>`).join('');
const expenseForm = k => `<form class="expense" data-f="expense" data-d="${k}"><input class="amt" name="amt" inputmode="numeric" placeholder="금액" required autocomplete="off"><input class="memo" name="memo" placeholder="한 줄 메모" autocomplete="off"><select name="every"><option value="">반복 없음</option><option>매주</option><option>매월</option></select><button>추가</button></form>`;

const diaryBox = k => `<textarea class="diary" data-i="diary" data-d="${k}" placeholder="오늘은…">${esc(S.diary[k])}</textarea>`;
const long = d => `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;

/* ---------- 화면 ---------- */
const views = {
  home() {
    const now = new Date(), k = key(now), list = S.todos[k] || [];
    const hl = S.habits.filter(h => !h.archived), due = hl.filter(h => scheduled(h, now)).length, hdone = hl.filter(h => (((h.marks || {})[k]) || 0) === 1).length;
    return `<section class="sec compact">${head(`${EN[now.getMonth()]}' ${now.getFullYear()}`, '2 weeks', 'month')}${calendar(weekStart(now), 2)}</section>
    <section class="blank"></section>
    <div class="cols"><section class="sec">${head('to do', `<b>${list.filter(t => t.done).length}</b> / ${list.length}`, 'todo')}${todos(k)}</section><section class="sec">${head('habit', hl.length ? `<b>${hdone}</b> / ${due}` : '', 'habit')}${habitsSmall(k)}</section></div>
    <section class="sec">${head('diary', long(now), 'diary')}${diaryBox(k)}</section>
    <section class="sec">${head('money', `<b>${won(sum(expensesOn(k)))}</b>`, 'money')}${expenseList(k)}${expenseForm(k)}</section>`;
  },
  diary() {
    const y = cursor.getFullYear(), m = cursor.getMonth(), today = key(new Date());
    let h = topbar(`${EN[m]}' ${y}`) + '<div class="stack">';
    for (let n = new Date(y, m + 1, 0).getDate(); n > 0; n--) {
      const d = new Date(y, m, n), k = key(d), t = S.diary[k];
      if (k > today) continue;
      const dateBtn = `<button class="date" data-a="dayPage" data-v="${k}" aria-label="${long(d)} 하루 일기 열기"><b>${n}</b><small>${DOW[d.getDay()]}</small></button>`;
      if (openDay === k) h += `<div class="entry open">${dateBtn}<div class="grow">${diaryBox(k)}<button class="muted" data-a="open" data-v="">접기</button></div></div>`;
      else if (t) h += `<div class="entry">${dateBtn}<button class="text" data-a="open" data-v="${k}"><span>${esc(t)}</span></button></div>`;
      else h += `<div class="entry empty"><button class="stamp" data-a="dayPage" data-v="${k}" aria-label="${long(d)} 하루 일기 열기">${pad(m + 1)}.${pad(n)} <small>${DOW[d.getDay()]}</small></button><button class="write" data-a="open" data-v="${k}" aria-label="${long(d)} 일기 쓰기"></button></div>`;
    }
    return h + '</div>';
  },
  day() {
    const d = cursor, k = key(d);
    return topbar(`${pad(d.getMonth() + 1)}.${pad(d.getDate())}`, `${DOW[d.getDay()]}요일 · ${d.getFullYear()}`) + appleBlock(k, false) + `<section class="sec daypage"><textarea class="diary full" data-i="diary" data-d="${k}" placeholder="오늘은…" aria-label="${long(d)} 일기">${esc(S.diary[k])}</textarea></section>`;
  },
  month() {
    const y = cursor.getFullYear(), m = cursor.getMonth(), first = new Date(y, m, 1);
    const weeks = Math.ceil(((first.getDay() + 6) % 7 + new Date(y, m + 1, 0).getDate()) / 7);
    const cnt = Object.keys(S.diary).filter(k => k.startsWith(`${y}-${pad(m + 1)}-`) && S.diary[k]).length;
    return topbar(`${EN[m]}' ${y}`, cnt ? `${cnt}일 기록` : '') + `<section class="sec full">${calendar(weekStart(first), weeks, m, weeks > 5 ? 3 : 4)}</section>`;
  },
  todo() {
    const k = key(cursor), d = cursor, y = d.getFullYear(), m = d.getMonth();
    const list = S.todos[k] || [], doneN = list.filter(t => t.done).length, pct = list.length ? Math.round(doneN / list.length * 100) : 0;
    return topbar('to do', `${m + 1}월 ${d.getDate()}일`, false, true)
      + `<section class="tstrip">
          <div class="tbar"><b>${y}년 ${m + 1}월</b><div class="tbar-r"><button data-a="tNav" data-v="-1" aria-label="${todoCalOpen ? '이전 달' : '이전 주'}">‹</button><button class="ttoday" data-a="tToday">오늘</button><button data-a="tNav" data-v="1" aria-label="${todoCalOpen ? '다음 달' : '다음 주'}">›</button></div></div>
          ${tCalendar()}
          <button class="tcalbtn" data-a="tCal" aria-expanded="${todoCalOpen}">${todoCalOpen ? '월간 캘린더 접기 ▴' : '월간 캘린더 펼치기 ▾'}</button>
        </section>
        <section class="tprog">
          <div class="tprog-t"><b>${doneN} / ${list.length} 완료</b><span>${m + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})</span></div>
          <div class="mbar"><i style="width:${pct}%"></i></div>
          <div class="tfilter"><button class="${todoFilter === 'all' ? 'on' : ''}" data-a="tFilter" data-v="all">전체 ${list.length}</button><button class="${todoFilter === 'left' ? 'on' : ''}" data-a="tFilter" data-v="left">미완료 ${list.length - doneN}</button></div>
        </section>
        <div class="tcats">${S.todoCats.map(c => todoCatHtml(c, k)).join('')}</div>
        <button class="tcatAdd" data-a="tCatAdd">＋ 새 카테고리</button>`;
  },
  habit() {
    const d = cursor, y = d.getFullYear(), m = d.getMonth(), today = new Date(), tK = key(today);
    const list = S.habits.filter(h => !h.archived), arch = S.habits.filter(h => h.archived);
    const wv = hViewMode(), ws = weekStart(cursor);
    let td = 0, tt = 0, todayDone = 0, todayDue = 0;
    for (const h of list) {
      const s = wv === 'week' ? habitWeekStat(h, ws) : habitMonth(h, y, m);
      td += s.done; tt += s.target;
      if (scheduled(h, today)) { todayDue++; if ((((h.marks || {})[tK]) || 0) === 1) todayDone++; }
    }
    const overall = tt ? Math.min(100, Math.round(td / tt * 100)) : 0;
    const dueToday = list.filter(h => scheduled(h, today));
    const sub = wv === 'week' ? `${ws.getMonth() + 1}.${ws.getDate()}–${add(ws, 6).getMonth() + 1}.${add(ws, 6).getDate()}` : `${y}년 ${m + 1}월`;
    return topbar('habit', sub, true, true)
      + `<section class="hstat">
          <div class="hstat-l"><b>${overall}<em>%</em></b><small>${wv === 'week' ? '주간 달성률' : `${m + 1}월 달성률`}</small></div>
          <div class="hstat-r"><span>목표 <b>${list.length}</b>개</span><span>오늘 <b>${todayDone}</b>/${todayDue}</span></div>
          <div class="hviewsw"><button class="${wv === 'month' ? 'on' : ''}" data-a="hView" data-v="month">월간</button><button class="${wv === 'week' ? 'on' : ''}" data-a="hView" data-v="week">주간</button></div>
        </section>
        <div class="mbar hstatbar"><i style="width:${overall}%"></i></div>
        ${list.length ? `<div class="todaybar"><span class="tl">오늘</span><div class="chips">${dueToday.map(h => { const on = (((h.marks || {})[tK]) || 0) === 1; return `<button class="hchip${on ? ' on' : ''}" data-lp="1" data-h="${esc(h.id)}" data-d="${tK}"><span>${esc(emojiOf(h))}</span>${esc(h.name)}</button>`; }).join('') || '<span class="tempty">오늘 예정된 목표가 없어요</span>'}</div></div>` : ''}
        <section class="hcards">
          ${list.map(h => habitCard(h, y, m, wv, cursor)).join('')}
          ${list.length ? '' : '<div class="hempty">아직 목표가 없어요.<br>아래에서 첫 목표를 추가해 보세요 🌱</div>'}
          <button class="hadd" data-a="hNew">＋ 새 목표 추가</button>
          ${arch.length ? `<button class="harch" data-a="hArchToggle">보관된 목표 ${arch.length}개 ${archOpen ? '숨기기' : '보기'}</button>` + (archOpen ? arch.map(h => `<div class="hrow arch"><span class="hemo">${esc(emojiOf(h))}</span><span class="grow">${esc(h.name)}</span><button class="hact" data-a="hUnarchive" data-v="${esc(h.id)}">복원</button><button class="hact" data-a="hDel" data-v="${esc(h.id)}">삭제</button></div>`).join('') : '') : ''}
        </section>`;
  },
  money() {
    const k = key(cursor), y = cursor.getFullYear(), m = cursor.getMonth();
    let total = 0;
    for (let n = 1; n <= new Date(y, m + 1, 0).getDate(); n++) total += sum(expensesOn(key(new Date(y, m, n))));
    return topbar(`${EN[m]} ${cursor.getDate()}`) + `<section class="sec">${head('money', `${m + 1}월 <b>${won(total)}</b>`)}<div class="row"><span class="grow">${long(cursor)}</span><span class="money">${won(sum(expensesOn(k)))}</span></div>${expenseList(k)}${expenseForm(k)}</section>`;
  }
};

/* ---------- 다꾸 스코프 (홈/먼슬리/하루일기/일기목록/투두/해빗/가계부) ---------- */
function scopeKey() {
  if (tab === 'month') return `month:${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}`;
  if (tab === 'day') return `diary:${key(cursor)}`;
  if (tab === 'diary') return 'diary-list';
  if (tab === 'todo') return 'todo';
  if (tab === 'habit') return 'habit';
  if (tab === 'money') return 'money';
  return 'home';
}
const curList = () => tab === 'home' ? S.stickers : (S.decos[scopeKey()] || []);
const curListW = () => tab === 'home' ? S.stickers : (S.decos[scopeKey()] ||= []);
const allStickers = () => [...S.stickers, ...Object.values(S.decos || {}).flat()];

function render() {
  hidePop();
  const v = $('#view');
  v.style.transition = ''; v.style.transform = ''; v.style.opacity = '';
  document.body.classList.toggle('month', tab === 'month');
  $('#decoBtn').hidden = tab === 'todo' || tab === 'habit';
  shownDay = key(new Date());
  v.innerHTML = views[tab]();
  drawStickers();
}

/* ---------- 시트 ---------- */
let sheet = null;
function showSheet(fn) { sheet = fn; $('#panel').innerHTML = fn(); $('#sheet').hidden = false; }
function closeSheet() { sheet = null; $('#sheet').hidden = true; $('#panel').innerHTML = ''; }
function refresh() { render(); if (sheet) $('#panel').innerHTML = sheet(); }

const daySheet = k => () => `${title(long(date(k)), '<button data-a="close">닫기</button>')}${appleBlock(k, true)}${planRows(plansOn(k))}${planForm(k)}${title('to do')}<div class="sheetpad">${todos(k)}</div>${title('diary')}<div class="sheetpad">${diaryBox(k)}</div>`;
const quickSheet = () => { const k = key(new Date()); return `${title('일정', '<button data-a="close">닫기</button>')}${planForm(k)}${title('to do')}<div class="sheetpad">${todos(k)}</div>${title('habit')}<div class="sheetpad"><form class="add" data-f="habit"><input name="t" placeholder="+ 새 습관" autocomplete="off"></form></div>${title('money')}<div class="sheetpad">${expenseForm(k)}</div>`; };
const settingsSheet = () => `${title('설정', '<button data-a="close">닫기</button>')}
  ${title('글꼴', `<span class="badge">${esc(S.fontName || '기본')}</span>`)}
  <div class="row pad">가나다라 마바사 오늘의 일기 123</div>
  <button class="wide" data-a="pickFont">TTF · OTF 파일 올리기</button>
  <button class="wide" data-a="noFont">기본 글꼴로</button>
  <div class="row pad"><span>글자 크기</span><span class="grow" id="pct">${Math.round(S.scale * 100)}%</span></div>
  <div class="row pad"><input type="range" min="60" max="120" step="5" value="${Math.round(S.scale * 100)}" data-i="scale" aria-label="글자 크기"></div>
  ${title('배경 사진')}<button class="wide" data-a="pickBg">사진 올리기</button><button class="wide" data-a="noBg">배경 지우기</button>
  <div class="row pad"><span>사진 위 흰색 덮개</span><span class="grow" id="dimPct">${S.dim}%</span></div>
  <div class="row pad"><input type="range" min="0" max="90" step="5" value="${S.dim}" data-i="dim" aria-label="흰색 덮개 진하기"></div>
  ${title('백업')}<button class="wide" data-a="export">백업 파일 내보내기</button><button class="wide" data-a="import">백업 불러오기</button>
  ${title('애플 캘린더 자동 동기화', '<span class="badge">Supabase</span>')}${appleSettings()}`;

/* ---------- 글꼴 ---------- */
let face = null;
async function applyFont() {
  document.documentElement.style.fontSize = 13.5 * S.scale + 'px';
  if (face) { document.fonts.delete(face); face = null; }
  document.body.style.removeProperty('--user');
  const blob = await DB.get('font');
  if (!blob) return true;
  try {
    face = await new FontFace('user-font', await blob.arrayBuffer()).load();
    document.fonts.add(face);
    document.body.style.setProperty('--user', 'user-font');
    return true;
  } catch { return false; }
}

/* ---------- 배경 ---------- */
let bgUrl = null;
async function applyBg() {
  if (bgUrl) URL.revokeObjectURL(bgUrl);
  const blob = await DB.get('bg');
  bgUrl = blob ? URL.createObjectURL(blob) : null;
  paintBg();
}
function paintBg() {
  const veil = `rgba(248,247,243,${S.dim / 100})`;
  $('#app').style.backgroundImage = bgUrl ? `linear-gradient(${veil},${veil}),url("${bgUrl}")` : '';
}
async function shrink(file, max, type) {
  const img = new Image(), src = URL.createObjectURL(file);
  img.src = src;
  try {
    await img.decode();
    const r = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    let out = await toBlob(c, type);
    if (out.type !== type && type === 'image/webp') out = await toBlob(c, 'image/png'); // 아이폰 Safari는 WebP 저장이 안 될 수 있음
    return {blob:out, width:c.width};
  } catch { return null; }
  finally { URL.revokeObjectURL(src); }
}

/* ---------- 일정 메모지 ---------- */
function hidePop() { $('#pop').hidden = true; }
function showPop(p, anchor) {
  const pop = $('#pop');
  pop.innerHTML = `<i style="background:${COLORS[p.color] || COLORS[0]}"></i><b>${esc(p.title)}</b><small>${range(p)}</small>${p.memo ? `<p>${esc(p.memo)}</p>` : ''}<div><button data-a="planEdit" data-v="${esc(p.id)}">수정</button><button data-a="planDel" data-v="${esc(p.id)}">삭제</button></div>`;
  pop.hidden = false;
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.min(innerWidth - w - 12, Math.max(12, r.left + r.width / 2 - w / 2)) + 'px';
  pop.style.top = (r.bottom + h + 12 > innerHeight ? r.top - h - 8 : r.bottom + 8) + 'px';
}
document.addEventListener('click', e => {
  if ($('#pop').hidden || e.target.closest('#pop, .tape')) return;
  hidePop(); e.stopPropagation(); e.preventDefault();
}, true);
$('#main').addEventListener('scroll', hidePop);

/* ---------- 글자 스티커 ---------- */
const textSheet = id => () => {
  const s = curList().find(x => x.id === id);
  return `${title('글자', '<button data-a="close">닫기</button>')}<form class="plan" data-f="text"><input type="hidden" name="id" value="${esc(id)}"><textarea name="t" rows="3" placeholder="붙일 글자를 써 주세요">${esc(s?.text)}</textarea><button class="ok">${s ? '저장' : '붙이기'}</button></form>`;
};

/* ---------- 해빗·투두 시트 ---------- */
function habFormSheet(id) {
  const h = id ? S.habits.find(x => x.id === id) : null;
  const f = h ? freqOf(h) : {t:'daily'};
  const days = f.t === 'days' ? (f.days || []) : [];
  const em = h ? emojiOf(h) : EMOJI_FALLBACK[S.habits.length % EMOJI_FALLBACK.length];
  const wd = [1,2,3,4,5,6,0];
  return `${title(h ? '목표 수정' : '새 목표', '<button data-a="close">닫기</button>')}
  <form class="hform" data-f="habitSave">
    <input type="hidden" name="id" value="${h ? esc(h.id) : ''}">
    <div class="hfrow hfemoji">
      <input name="emoji" class="hfemo" value="${esc(em)}" maxlength="4" aria-label="이모지" autocomplete="off">
      <div class="epal">${EMOJI_PALETTE.map(e => `<button type="button" class="ep${e === em ? ' sel' : ''}" data-a="pickEmoji" data-v="${e}">${e}</button>`).join('')}</div>
    </div>
    <input name="name" class="hfin" placeholder="목표 이름 (예: 물 마시기)" value="${h ? esc(h.name) : ''}" required autocomplete="off">
    <div class="hfrow"><span class="hfl">빈도</span>
      <select name="ftype" class="hfsel"><option value="daily"${f.t === 'daily' ? ' selected' : ''}>매일</option><option value="week"${f.t === 'week' ? ' selected' : ''}>주 N회</option><option value="days"${f.t === 'days' ? ' selected' : ''}>요일 지정</option></select>
      <span class="hff${f.t === 'week' ? '' : ' hide'}" data-for="week">주 <input name="fn" type="number" min="1" max="7" inputmode="numeric" value="${f.n || 3}" class="hfn" aria-label="주 횟수"> 회</span>
    </div>
    <div class="hff hfdays${f.t === 'days' ? '' : ' hide'}" data-for="days">${wd.map(d => `<label class="hday"><input type="checkbox" name="days" value="${d}"${days.includes(d) ? ' checked' : ''}><span>${DOW[d]}</span></label>`).join('')}</div>
    <div class="hfrow"><span class="hfl">목표 수치</span><input name="target" type="number" inputmode="numeric" min="1" placeholder="8" value="${h && h.target != null ? h.target : ''}" class="hft" aria-label="목표 수치"><input name="unit" placeholder="단위 (컵·분·쪽)" value="${esc(h?.unit || '')}" class="hfu" aria-label="단위"></div>
    <input name="hint" class="hfin" placeholder="메모 안내 (예: 오늘 몇 잔 마셨나요?)" value="${esc(h?.hint || '')}" autocomplete="off">
    <button class="hfok" type="submit">${h ? '저장' : '추가'}</button>
  </form>`;
}
function habMenuSheet(id) {
  const h = S.habits.find(x => x.id === id); if (!h) return '';
  const act = S.habits.filter(x => !x.archived), j = act.indexOf(h);
  const st = streakInfo(h);
  return `${title(`${esc(emojiOf(h))} ${esc(h.name)}`, '<button data-a="close">닫기</button>')}
  <p class="hmenu-info">${hfreqText(h)}${h.target ? ` · 목표 ${h.target}${esc(h.unit || '')}` : ''}<br>현재 🔥 ${st.cur}${st.unit} · 최고 🔥 ${st.best}${st.unit}</p>
  <div class="menu">
    <button data-a="hEdit" data-v="${esc(id)}">수정</button>
    ${h.archived ? '' : `<button data-a="hUp" data-v="${esc(id)}"${j <= 0 ? ' disabled' : ''}>위로 옮기기</button><button data-a="hDown" data-v="${esc(id)}"${j < 0 || j >= act.length - 1 ? ' disabled' : ''}>아래로 옮기기</button><button data-a="hArchive" data-v="${esc(id)}">보관하기</button>`}
    <button class="danger" data-a="hDel" data-v="${esc(id)}">삭제</button>
  </div>`;
}
function hmemoSheet() {
  if (!memoDraft) return '';
  const h = S.habits.find(x => x.id === memoDraft.id); if (!h) return '';
  const k = memoDraft.k, d = date(k), n = (h.notes || {})[k] || {};
  const hasTarget = h.target != null && h.target !== '';
  const done = (((h.marks || {})[k]) || 0) === 1;
  return `${title(`${d.getMonth() + 1}.${pad(d.getDate())} (${DOW[d.getDay()]}) · ${esc(emojiOf(h))} ${esc(h.name)}`, '<button data-a="close">닫기</button>')}
  <form class="hmf" data-f="hmemo" data-h="${esc(h.id)}" data-d="${k}">
    ${hasTarget ? `<div class="hmstep"><span class="hml">오늘 한 양</span><div class="hms"><button type="button" data-a="hStep" data-v="-1" aria-label="줄이기">−</button><b><span id="hmVal">${memoDraft.val}</span><small>${esc(h.unit || '')}</small></b><button type="button" data-a="hStep" data-v="1" aria-label="늘리기">＋</button></div><button type="button" class="hmgoal" data-a="hStep" data-v="goal">목표 ${h.target}${esc(h.unit || '')} 채우기</button><input type="hidden" name="val" id="hmValInput" value="${memoDraft.val}"></div>` : '<input type="hidden" name="val" id="hmValInput" value="">'}
    <input class="hmemo" name="memo" placeholder="${esc(h.hint || '짧은 메모 (예: 5컵, 30분 러닝)')}" value="${esc(n.memo || '')}" autocomplete="off" enterkeyhint="done">
    <div class="hmbtns"><button class="ok" type="submit">${done ? '저장' : '기록하고 달성'}</button>${n.memo || n.val != null ? `<button type="button" class="del" data-a="hNoteDel" data-h="${esc(h.id)}" data-d="${k}">기록 지우기</button>` : ''}</div>
    <p class="hmtip">짧게 눌러 완료 · 꾹 눌러 수치와 메모 기록</p>
  </form>`;
}
function todoMenuSheet(k, id) {
  const t = (S.todos[k] || []).find(x => x.id === id); if (!t) return '';
  const d = date(k), nd = add(d, 1), curCat = catOf(t);
  return `${title('할 일', '<button data-a="close">닫기</button>')}
  <div class="tmenu">
    <div class="tmenu-title">${esc(t.t)}</div>
    <div class="menu">
      ${t.done ? '' : `<button data-a="tPostpone" data-d="${k}" data-v="${esc(id)}">내일로 미루기 (${nd.getMonth() + 1}.${nd.getDate()})</button>`}
      <button data-a="tEditShow" data-d="${k}" data-v="${esc(id)}">내용 수정</button>
      <button class="danger" data-a="tDel" data-d="${k}" data-v="${esc(id)}">삭제</button>
    </div>
    <form class="tmove" data-f="todoMove" data-d="${k}" data-v="${esc(id)}"><span>날짜 이동</span><input type="date" name="date" value="${k}" aria-label="옮길 날짜"><button type="submit">옮기기</button></form>
    <div class="tcatpick"><span class="tl2">분류</span>${S.todoCats.map(c => `<button type="button" class="${c.id === curCat ? 'on' : ''}" data-a="tCatMove" data-d="${k}" data-v="${esc(id)}" data-c="${esc(c.id)}"><i style="background:${TONES[c.tone] || TONES[0]}"></i>${esc(c.name)}</button>`).join('')}</div>
  </div>`;
}
function todoEditSheet(k, id) {
  const t = (S.todos[k] || []).find(x => x.id === id); if (!t) return '';
  return `${title('내용 수정', '<button data-a="close">닫기</button>')}
  <form class="tedit" data-f="todoEdit" data-d="${k}" data-v="${esc(id)}"><input name="t" value="${esc(t.t)}" required autocomplete="off" aria-label="할 일 내용"><button type="submit">저장</button></form>`;
}
function catFormSheet(id) {
  const c = id ? S.todoCats.find(x => x.id === id) : null;
  const tone = c ? c.tone : (S.todoCats.length % TONES.length);
  return `${title(c ? '카테고리 설정' : '새 카테고리', '<button data-a="close">닫기</button>')}
  <form class="catform" data-f="catSave">
    <input type="hidden" name="id" value="${c ? esc(c.id) : ''}">
    <input class="cfin" name="name" placeholder="카테고리 이름 (예: 루틴)" value="${c ? esc(c.name) : ''}" required autocomplete="off">
    <div class="tones">${TONES.map((col, i) => `<label><input type="radio" name="tone" value="${i}"${i === tone ? ' checked' : ''}><i style="background:${col}"></i></label>`).join('')}</div>
    <button class="hfok" type="submit">${c ? '저장' : '추가'}</button>
    ${c ? `<button type="button" class="catdel" data-a="catDel" data-v="${esc(c.id)}">이 카테고리 삭제</button>` : ''}
  </form>`;
}

/* ---------- 스티커 ---------- */
async function drawStickers() {
  const box = $('#stickers'), scope = scopeKey(), list = curList();
  for (const s of list) if (s.text == null && !urls[s.id]) { const b = await DB.get('img:' + s.id); if (b) urls[s.id] = URL.createObjectURL(b); }
  if (scope !== scopeKey()) return;
  box.innerHTML = list.map(s => `<div class="sticker${s.text != null ? ' word' : ''}${sel === s.id ? ' sel' : ''}" data-s="${esc(s.id)}">${s.text != null ? esc(s.text) : `<img src="${urls[s.id] || ''}" alt="스티커" draggable="false">`}</div>`).join('');
  list.forEach(place);
}
function place(s) {
  const el = [...document.querySelectorAll('.sticker')].find(e => e.dataset.s === s.id);
  if (!el) return;
  const W = $('#page').clientWidth;
  Object.assign(el.style, s.text != null ? {fontSize: s.w * W + 'px', color: INKS[s.ink || 0]} : {width: s.w * W + 'px'}, {left: s.x * W + 'px', top: s.y + 'px', transform: `translate(-50%,-50%) rotate(${s.r}rad)`});
}
const toBlob = (c, type) => new Promise(ok => c.toBlob(ok, type, .85));
async function addSticker(file) {
  const img = await shrink(file, 700, 'image/webp');
  if (!img) return alert('이미지를 읽지 못했어요.');
  const id = uid(), m = $('#main'), W = $('#page').clientWidth;
  await DB.set('img:' + id, img.blob);
  curListW().push({id, x:.5, y:m.scrollTop + m.clientHeight / 2, w:Math.min(.4, img.width / W), r:0});
  sel = id; save(); decoBar(); drawStickers();
}
async function paste() {
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find(t => t.startsWith('image/'));
      if (type) return addSticker(await item.getType(type));
    }
    alert('복사한 이미지가 없어요.');
  } catch { alert('붙여넣기를 할 수 없어요. 뜨는 "붙여넣기"를 눌렀는지 확인하거나, 파일에서 가져와 주세요.'); }
}
function decoBar() {
  $('#decoBar').hidden = !deco;
  const word = curList().find(s => s.id === sel)?.text != null;
  $('#decoBar').innerHTML = `<button data-a="paste">붙여넣기</button><button data-a="file">사진</button><button data-a="newText">글자</button>${word ? '<button data-a="editText">글 수정</button><button data-a="ink">글자색</button>' : ''}${sel ? '<button data-a="front">앞으로</button><button data-a="backward">뒤로</button><button data-a="stickerDel">삭제</button>' : ''}<button data-a="deco">완료</button>`;
}
function setDeco(on) {
  deco = on; sel = null;
  document.body.classList.toggle('deco', on);
  $('#decoBtn').classList.toggle('on', on);
  document.querySelectorAll('.decoToggle').forEach(b => b.classList.toggle('on', on));
  if (on) document.activeElement?.blur();
  decoBar(); render();
}
// 한 손가락: 스티커 이동(빈 곳은 스크롤), 두 손가락: 선택한 스티커 확대·회전
const fingers = new Map();
let gesture = null;
function begin() {
  const p = [...fingers.values()], s = curList().find(x => x.id === sel);
  if (p.length >= 2 && s) gesture = {type:'pinch', s, d:Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) || 1, a:Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x), w:s.w, r:s.r};
  else if (p.length === 1 && p[0].id && s) gesture = {type:'drag', s, px:p[0].x, py:p[0].y, x:s.x, y:s.y, scroll:$('#main').scrollTop};
  else if (p.length === 1) gesture = {type:'scroll', py:p[0].y, scroll:$('#main').scrollTop};
  else gesture = null;
}
$('#page').addEventListener('pointerdown', e => {
  if (!deco) return;
  e.preventDefault();
  const id = e.target.closest('.sticker')?.dataset.s;
  if (!fingers.size) { sel = id || null; decoBar(); document.querySelectorAll('.sticker').forEach(el => el.classList.toggle('sel', el.dataset.s === sel)); }
  fingers.set(e.pointerId, {x:e.clientX, y:e.clientY, id});
  begin();
});
addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId);
  if (!f || !gesture) return;
  f.x = e.clientX; f.y = e.clientY;
  const p = [...fingers.values()], g = gesture, W = $('#page').clientWidth;
  if (g.type === 'scroll') $('#main').scrollTop = g.scroll - (p[0].y - g.py);
  else if (g.type === 'drag') {
    g.s.x = Math.min(1, Math.max(0, g.x + (p[0].x - g.px) / W));
    g.s.y = Math.max(0, Math.min($('#page').offsetHeight, g.y + p[0].y - g.py));
    place(g.s);
  } else if (p.length >= 2) {
    const word = g.s.text != null;
    g.s.w = Math.min(word ? .4 : 2, Math.max(word ? .02 : .06, g.w * Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) / g.d));
    g.s.r = g.r + Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x) - g.a;
    place(g.s);
  }
});
const end = e => { if (!fingers.delete(e.pointerId)) return; if (gesture && gesture.type !== 'scroll') save(); begin(); };
addEventListener('pointerup', end);
addEventListener('pointercancel', end);
document.addEventListener('gesturestart', e => e.preventDefault());

/* ---------- 먼슬리 스와이프 ---------- */
let sw = null, slideTimer = 0;
const canSwipe = () => tab === 'month' && !deco && $('#sheet').hidden;
function resetView() {
  const v = $('#view');
  v.style.transition = 'transform .18s ease-out, opacity .18s ease-out';
  v.style.transform = ''; v.style.opacity = '';
  setTimeout(() => { v.style.transition = ''; }, 220);
}
function slideMonth(dir) {
  if (!canSwipe()) return;
  const v = $('#view'), W = $('#page').clientWidth;
  v.style.transition = 'transform .15s ease-in, opacity .15s ease-in';
  v.style.transform = `translateX(${-dir * W}px)`;
  v.style.opacity = '0';
  clearTimeout(slideTimer);
  slideTimer = setTimeout(() => {
    slideTimer = 0;
    actions.move(dir);
    v.style.transition = 'none';
    v.style.transform = `translateX(${dir * W * .7}px)`;
    v.style.opacity = '0';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      v.style.transition = 'transform .2s ease-out, opacity .2s ease-out';
      v.style.transform = '';
      v.style.opacity = '';
      setTimeout(() => { v.style.transition = ''; }, 240);
    }));
  }, 150);
}
$('#page').addEventListener('touchstart', e => {
  if (!canSwipe() || e.touches.length !== 1) { sw = null; return; }
  const t = e.touches[0];
  sw = {x:t.clientX, y:t.clientY, dx:0, axis:null};
}, {passive:true});
$('#page').addEventListener('touchmove', e => {
  if (!sw || e.touches.length !== 1) return;
  const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
  if (!sw.axis) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    sw.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
    if (sw.axis === 'x') { hidePop(); $('#view').style.transition = 'none'; }
  }
  if (sw.axis !== 'x') return;
  sw.dx = dx;
  const W = $('#page').clientWidth, x = Math.max(-W, Math.min(W, dx));
  $('#view').style.transform = `translateX(${x * .6}px)`;
  $('#view').style.opacity = String(Math.max(.6, 1 - Math.abs(x) / W * .45));
}, {passive:true});
$('#page').addEventListener('touchend', () => {
  const s = sw; sw = null;
  if (!s || s.axis !== 'x') return;
  const W = $('#page').clientWidth;
  if (canSwipe() && Math.abs(s.dx) > Math.min(64, W * .16)) slideMonth(s.dx < 0 ? 1 : -1);
  else resetView();
}, {passive:true});
$('#page').addEventListener('touchcancel', () => { if (sw?.axis === 'x') resetView(); sw = null; }, {passive:true});

/* ---------- 해빗 길게 누르기(메모·수치) ---------- */
const LP_MS = 480;
let lp = null, lpFiredAt = 0;
function toggleHabit(id, k) {
  const h = S.habits.find(x => x.id === id); if (!h) return;
  h.marks ||= {};
  h.marks[k] = h.marks[k] === 1 ? 0 : 1;
  if (h.marks[k] === 1 && (!h.start || k < h.start)) h.start = k; // 과거 날짜를 채우면 시작일을 그 날로 되돌림
  save(); render();
  const cell = [...document.querySelectorAll('.hcell')].find(c => c.dataset.h === id && c.dataset.d === k);
  if (cell) cell.classList.add('pop');
}
function openMemo(id, k) {
  const h = S.habits.find(x => x.id === id); if (!h) return;
  const n = (h.notes || {})[k];
  memoDraft = { id, k, val: n && n.val != null ? n.val : 0 };
  showSheet(hmemoSheet);
}
$('#page').addEventListener('pointerdown', e => {
  if (deco) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const el = e.target.closest('.hcell[data-h], .hchip[data-h]');
  if (!el || el.classList.contains('future') || el.classList.contains('pre')) return;
  lp = { id: el.dataset.h, k: el.dataset.d, x: e.clientX, y: e.clientY, pid: e.pointerId, fired: false,
    t: setTimeout(() => { if (!lp) return; lp.fired = true; lpFiredAt = Date.now(); const l = lp; lp = null; openMemo(l.id, l.k); }, LP_MS) };
});
addEventListener('pointermove', e => {
  if (!lp || e.pointerId !== lp.pid) return;
  if (Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 9) { clearTimeout(lp.t); lp = null; }
}, {passive: true});
addEventListener('pointerup', e => {
  if (!lp || e.pointerId !== lp.pid) return;
  const l = lp; lp = null; clearTimeout(l.t);
  if (l.fired) return;
  if (Math.hypot(e.clientX - l.x, e.clientY - l.y) <= 9) toggleHabit(l.id, l.k);
});
addEventListener('pointercancel', () => { if (lp) { clearTimeout(lp.t); lp = null; } });
document.addEventListener('contextmenu', e => {
  const el = e.target.closest('.hcell[data-h], .hchip[data-h]');
  if (!el) return;
  e.preventDefault();
  if (lp) { clearTimeout(lp.t); lp = null; }
  if (Date.now() - lpFiredAt < 600) return;
  lpFiredAt = Date.now();
  openMemo(el.dataset.h, el.dataset.d);
});
document.addEventListener('click', e => {
  if (Date.now() - lpFiredAt < 600) { e.stopImmediatePropagation(); e.preventDefault(); }
}, true);
// 키보드/스크린리더 활성화(click detail 0)도 짧게 누르기로 처리
document.addEventListener('click', e => {
  if (e.detail !== 0) return;
  const el = e.target.closest && e.target.closest('.hcell[data-h], .hchip[data-h]');
  if (el && !deco) toggleHabit(el.dataset.h, el.dataset.d);
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el && el.name === 'ftype') {
    const form = el.closest('form');
    if (form) form.querySelectorAll('.hff[data-for]').forEach(n => n.classList.toggle('hide', n.dataset.for !== el.value));
  }
});

/* ---------- 백업 ---------- */
const toData = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
async function exportBackup() {
  const files = {};
  for (const k of [...new Set([...allStickers().map(s => 'img:' + s.id), 'font', 'bg'])]) { const b = await DB.get(k); if (b) files[k] = await toData(b); }
  const file = new File([JSON.stringify({app:'dot-diary', state:S, files})], `diary-${key(new Date())}.json`, {type:'application/json'});
  if (navigator.canShare?.({files:[file]})) return navigator.share({files:[file]}).catch(() => {});
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
}
async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'dot-diary') throw 0;
    if (!confirm('지금 내용을 백업 파일 내용으로 덮어쓸까요?')) return;
    const blobs = [];
    for (const [k, v] of Object.entries(data.files)) {
      if (!String(v).startsWith('data:')) throw 0;
      blobs.push([k, await (await fetch(v)).blob()]);
    }
    await DB.del('font'); await DB.del('bg');
    for (const [k, b] of blobs) await DB.set(k, b);
    S = migrate(data.state);
    await save(); await applyFont(); await applyBg(); closeSheet(); render();
  } catch { alert('백업 파일을 읽지 못했어요.'); }
}

function migrate(data) {
  const next = {...fresh(), ...data};
  next.decos = next.decos || {};
  next.stickers = next.stickers || [];
  next.appleEvents = Array.isArray(next.appleEvents) ? next.appleEvents : [];
  next.ui = next.ui || {};
  if (!Array.isArray(next.todoCats) || !next.todoCats.length) next.todoCats = catDefaults();
  next.todoCats.forEach((c, i) => {
    if (!c.id) c.id = uid();
    if (!c.name) c.name = `분류 ${i + 1}`;
    c.tone = Number.isFinite(+c.tone) ? Math.min(TONES.length - 1, Math.max(0, +c.tone)) : i % TONES.length;
  });
  next.habits = Array.isArray(next.habits) ? next.habits : [];
  next.habits.forEach((h, i) => {
    h.marks = h.marks || {};
    h.notes = h.notes || {};
    if (!h.emoji) h.emoji = guessEmoji(h.name, i);
    if (!h.freq) h.freq = {t:'daily'};
    if (!h.start) h.start = key(new Date());
    if (h.archived == null) h.archived = false;
    if (h.target == null) h.target = null;
    if (h.unit == null) h.unit = '';
    if (h.hint == null) h.hint = '';
  });
  for (const [k, t] of Object.entries(next.events || {})) next.plans.push({id:uid(), title:t, start:k, end:k, color:0});
  delete next.events;
  for (const [k, t] of Object.entries(next.highlight || {})) if (date(k).getDay() === 0) { next.highlight[key(add(date(k), 1))] ||= t; delete next.highlight[k]; }
  const wk = key(weekStart(new Date()));
  if (next.highlight[wk]) {
    next.stickers.push({id:uid(), text:next.highlight[wk], x:.5, y:280, w:.045, r:0, ink:0});
    delete next.highlight[wk];
  }
  return next;
}

/* ---------- 입력 ---------- */
const actions = {
  tab(v, el) {
    if (deco) setDeco(false);
    tab = v; cursor = new Date(); openDay = null; todoAddCat = null; memoDraft = null; render();
    const m = $('#main'); m.scrollTop = 0;
    const s = el?.dataset.s;
    if (s) requestAnimationFrame(() => document.getElementById(s)?.scrollIntoView({block:'start', behavior:'smooth'}));
  },
  back() {
    if (deco) setDeco(false);
    if (tab === 'day') { cursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1); tab = 'diary'; }
    else tab = 'home';
    openDay = null; render(); $('#main').scrollTop = 0;
  },
  dayPage(v) {
    if (deco) setDeco(false);
    cursor = date(v); openDay = null; tab = 'day'; render(); $('#main').scrollTop = 0;
  },
  move(v) {
    if (slideTimer) { clearTimeout(slideTimer); slideTimer = 0; }
    if (tab === 'habit') {
      cursor = hViewMode() === 'week' ? add(cursor, 7 * +v) : new Date(cursor.getFullYear(), cursor.getMonth() + +v, 1);
      render(); return;
    }
    if (tab === 'month' || tab === 'diary') cursor = new Date(cursor.getFullYear(), cursor.getMonth() + +v, 1);
    else cursor = add(cursor, +v);
    openDay = null; render();
  },
  today() { cursor = new Date(); openDay = null; render(); },
  plan(v, el) { showPop(S.plans.find(p => p.id === v), el); },
  planEdit(v) { hidePop(); showSheet(() => { const p = S.plans.find(x => x.id === v); return `${title('일정 수정', '<button data-a="close">닫기</button>')}${p ? planForm(p.start, p) : ''}`; }); },
  planDel(v) { S.plans = S.plans.filter(p => p.id !== v); save(); hidePop(); refresh(); },
  newText() { showSheet(textSheet(uid())); },
  editText() { showSheet(textSheet(sel)); },
  ink() { const s = curList().find(x => x.id === sel); if (!s) return; s.ink = ((s.ink || 0) + 1) % INKS.length; save(); place(s); },
  pickBg() { $('#fBg').click(); },
  async noBg() { await DB.del('bg'); await applyBg(); },
  open(v) { openDay = v || null; render(); if (openDay) document.querySelector('.entry.open')?.scrollIntoView({block:'nearest'}); },
  day(v) { showSheet(daySheet(v)); },
  quick() { if (deco) setDeco(false); showSheet(quickSheet); },
  settings() { if (deco) setDeco(false); showSheet(settingsSheet); },
  close() { closeSheet(); render(); },
  todo(v, el) { const t = S.todos[el.dataset.d].find(x => x.id === v); t.done = !t.done; save(); refresh(); },
  todoDel(v, el) { S.todos[el.dataset.d] = S.todos[el.dataset.d].filter(x => x.id !== v); save(); refresh(); },
  /* 해빗 */
  hToggle(v, el) { const h = S.habits.find(x => x.id === v); if (!h) return; const k = el.dataset.d; h.marks ||= {}; h.marks[k] = h.marks[k] === 1 ? 0 : 1; save(); refresh(); },
  hView(v) { S.ui ||= {}; S.ui.habitView = v === 'week' ? 'week' : 'month'; save(); render(); },
  hNew() { showSheet(() => habFormSheet('')); },
  hMenu(v) { showSheet(() => habMenuSheet(v)); },
  hEdit(v) { showSheet(() => habFormSheet(v)); },
  pickEmoji(v, el) {
    const form = el.closest('form'); if (!form) return;
    const inp = form.querySelector('[name=emoji]'); if (inp) inp.value = v;
    form.querySelectorAll('.epal .ep').forEach(b => b.classList.toggle('sel', b === el));
  },
  hUp(v) { hMoveOrder(v, -1); },
  hDown(v) { hMoveOrder(v, 1); },
  hArchive(v) { const h = S.habits.find(x => x.id === v); if (!h) return; h.archived = true; save(); closeSheet(); render(); toast('보관했어요'); },
  hUnarchive(v) { const h = S.habits.find(x => x.id === v); if (!h) return; h.archived = false; save(); render(); toast('복원했어요'); },
  hDel(v) { const h = S.habits.find(x => x.id === v); if (!h) return; if (confirm(`'${h.name}' 목표와 기록을 모두 삭제할까요?`)) { S.habits = S.habits.filter(x => x.id !== v); save(); closeSheet(); render(); toast('삭제했어요'); } },
  hArchToggle() { archOpen = !archOpen; render(); },
  hStep(v) {
    if (!memoDraft) return;
    const h = S.habits.find(x => x.id === memoDraft.id); if (!h) return;
    const t = Math.max(1, +h.target || 1);
    memoDraft.val = v === 'goal' ? t : Math.max(0, (memoDraft.val || 0) + (+v));
    const s = $('#hmVal'), i = $('#hmValInput');
    if (s) s.textContent = memoDraft.val;
    if (i) i.value = memoDraft.val;
  },
  hNoteDel(v, el) {
    const h = S.habits.find(x => x.id === el.dataset.h); if (!h) return;
    if (h.notes) delete h.notes[el.dataset.d];
    save(); memoDraft = null; closeSheet(); render(); toast('기록을 지웠어요');
  },
  /* 투두 */
  tDate(v) { cursor = date(v); todoAddCat = null; render(); },
  tWeek(v) { cursor = add(cursor, 7 * +v); render(); },
  tMonth(v) { cursor = new Date(cursor.getFullYear(), cursor.getMonth() + +v, 1); render(); },
  tNav(v) { todoCalOpen ? actions.tMonth(v) : actions.tWeek(v); },
  tToday() { cursor = new Date(); render(); },
  // 펼침/접힘은 화면을 다시 그리지 않고 그리드 행만 바꿔 제자리에서 이어지게 한다.
  tCal() {
    todoCalOpen = !todoCalOpen;
    const w = document.querySelector('.tcweeks');
    if (!w || !w.children || !w.children.length) { render(); return; }
    const rows = [...w.children], sel = +w.dataset.sel || 0;
    w.style.gridTemplateRows = Array.from({length: rows.length}, (_, i) => (todoCalOpen || i === sel) ? '1fr' : '0fr').join(' ');
    rows.forEach((row, i) => {
      const fold = !todoCalOpen && i !== sel;
      row.style.opacity = fold ? '0' : '1';
      row.toggleAttribute('inert', fold);
      if (fold) row.setAttribute('aria-hidden', 'true'); else row.removeAttribute('aria-hidden');
    });
    const cal = w.closest ? w.closest('.tcal') : null;
    if (cal) cal.classList.toggle('open', todoCalOpen);
    const btn = document.querySelector('.tcalbtn');
    if (btn) { btn.textContent = todoCalOpen ? '월간 캘린더 접기 ▴' : '월간 캘린더 펼치기 ▾'; btn.setAttribute('aria-expanded', String(todoCalOpen)); }
    document.querySelectorAll('.tbar-r [data-a="tNav"]').forEach(b => b.setAttribute('aria-label', (+b.dataset.v < 0 ? '이전 ' : '다음 ') + (todoCalOpen ? '달' : '주')));
  },
  tFilter(v) { todoFilter = v === 'left' ? 'left' : 'all'; render(); },
  tCatOpen(v) { todoAddCat = todoAddCat === v ? null : v; render(); if (todoAddCat) setTimeout(() => { const i = $('#taddInput'); if (i) i.focus(); }, 40); },
  tCatAdd() { showSheet(() => catFormSheet(null)); },
  tCatMenu(v) { showSheet(() => catFormSheet(v)); },
  catDel(v) {
    if (S.todoCats.length <= 1) return toast('카테고리는 하나 이상 있어야 해요');
    const c = S.todoCats.find(x => x.id === v); if (!c) return;
    const n = Object.values(S.todos).flat().filter(t => catOf(t) === v).length;
    if (!confirm(`'${c.name}' 카테고리를 삭제하면 안에 있는 할 일 ${n}개도 함께 삭제돼요.`)) return;
    for (const k of Object.keys(S.todos)) S.todos[k] = S.todos[k].filter(t => catOf(t) !== v);
    S.todoCats = S.todoCats.filter(x => x.id !== v);
    save(); closeSheet(); render(); toast('카테고리를 삭제했어요');
  },
  tToggle(v, el) { const k = el.dataset.d, t = (S.todos[k] || []).find(x => x.id === v); if (!t) return; t.done = !t.done; save(); render(); },
  tMenu(v, el) { const k = el.dataset.d; showSheet(() => todoMenuSheet(k, v)); },
  tEditShow(v, el) { const k = el.dataset.d; showSheet(() => todoEditSheet(k, v)); },
  tPostpone(v, el) {
    const k = el.dataset.d, arr = S.todos[k] || [], t = arr.find(x => x.id === v); if (!t) return;
    const nk = key(add(date(k), 1));
    S.todos[k] = arr.filter(x => x.id !== v);
    (S.todos[nk] ||= []).push({ ...t, done: false });
    save(); closeSheet(); render(); toast(`${Number(nk.slice(5, 7))}.${Number(nk.slice(8, 10))}로 미뤘어요`);
  },
  tCatMove(v, el) {
    const k = el.dataset.d, cid = el.dataset.c, t = (S.todos[k] || []).find(x => x.id === v); if (!t) return;
    t.cat = cid; save(); closeSheet(); render();
    const c = S.todoCats.find(x => x.id === cid); toast(`${c ? c.name : ''}(으)로 옮겼어요`);
  },
  tDel(v, el) {
    const k = el.dataset.d; S.todos[k] = (S.todos[k] || []).filter(x => x.id !== v);
    save(); closeSheet(); render(); toast('삭제했어요');
  },
  /* 애플 캘린더(Supabase) */
  async sbSync() {
    const form = document.querySelector('.sbset');
    if (form) sbCollect(form);
    await appleSync();
  },
  expense(v, el) {
    const k = el.dataset.d, e = S.expenses.find(x => x.id === v);
    showSheet(() => `${title(`${won(e.amt)} ${esc(e.memo)}`, '<button data-a="close">닫기</button>')}${e.every ? `<button class="wide" data-a="stop" data-d="${k}" data-v="${esc(v)}">이 날부터 반복 중단</button>` : ''}<button class="wide" data-a="expenseDel" data-v="${esc(v)}">${e.every ? '반복 전체 삭제' : '삭제'}</button>`);
  },
  stop(v, el) { S.expenses.find(x => x.id === v).end = key(add(date(el.dataset.d), -1)); save(); closeSheet(); render(); },
  expenseDel(v) { S.expenses = S.expenses.filter(x => x.id !== v); save(); closeSheet(); render(); },
  deco() { closeSheet(); setDeco(!deco); },
  paste, file() { $('#fImg').click(); },
  async stickerDel() {
    const id = sel; if (!id) return;
    const rest = curList().filter(s => s.id !== id);
    if (tab === 'home') S.stickers = rest; else S.decos[scopeKey()] = rest;
    await DB.del('img:' + id);
    if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; }
    sel = null; save(); decoBar(); drawStickers();
  },
  front() { order(1); }, backward() { order(-1); },
  pickFont() { $('#fFont').click(); },
  async noFont() { await DB.del('font'); S.fontName = ''; save(); await applyFont(); refresh(); },
  export: exportBackup,
  import() { $('#fBackup').click(); }
};
function order(dir) {
  const list = tab === 'home' ? S.stickers : S.decos[scopeKey()];
  if (!list) return;
  const i = list.findIndex(s => s.id === sel), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  save(); drawStickers();
}
function hMoveOrder(id, dir) {
  const h = S.habits.find(x => x.id === id); if (!h) return;
  const act = S.habits.filter(x => !x.archived), i = act.indexOf(h), j = i + dir;
  if (i < 0 || j < 0 || j >= act.length) return;
  const a = S.habits.indexOf(act[i]), b = S.habits.indexOf(act[j]);
  [S.habits[a], S.habits[b]] = [S.habits[b], S.habits[a]];
  save(); closeSheet(); render();
}
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el) actions[el.dataset.a](el.dataset.v, el); });
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, k = f.dataset.d, v = Object.fromEntries(new FormData(f));
  if (f.dataset.f === 'todo' && (v.t || '').trim()) (S.todos[k] ||= []).push({id:uid(), t:v.t.trim(), done:false, cat:S.todoCats[0].id});
  if (f.dataset.f === 'habit' && (v.t || '').trim()) {
    const name = v.t.trim();
    S.habits.push({id:uid(), name, emoji:guessEmoji(name, S.habits.length), start:key(new Date()), marks:{}, notes:{}, freq:{t:'daily'}, target:null, unit:'', hint:'', archived:false});
  }
  if (f.dataset.f === 'plan') {
    if (!v.t.trim()) return;
    const [start, end] = [v.start, v.end].sort();
    const next = {title:v.t.trim(), memo:v.memo.trim(), start, end, color:Number(v.color)};
    const old = S.plans.find(p => p.id === v.id);
    if (old) { Object.assign(old, next); save(); closeSheet(); render(); return; }
    S.plans.push({id:uid(), ...next});
  }
  if (f.dataset.f === 'text') {
    const old = curList().find(x => x.id === v.id), m = $('#main');
    if (!v.t.trim()) return;
    if (old) old.text = v.t.trim();
    else curListW().push({id:v.id, text:v.t.trim(), x:.5, y:m.scrollTop + m.clientHeight / 2, w:.045, r:0, ink:0});
    sel = v.id; save(); closeSheet(); decoBar(); drawStickers(); return;
  }
  if (f.dataset.f === 'expense') {
    const amt = Number(v.amt.replace(/[^0-9]/g, ''));
    if (!amt) return;
    S.expenses.push({id:uid(), day:k, amt, memo:v.memo.trim(), every:v.every});
  }
  if (f.dataset.f === 'habitSave') {
    const name = (v.name || '').trim(); if (!name) return;
    const old = v.id ? S.habits.find(x => x.id === v.id) : null;
    const emoji = (v.emoji || '').trim() || guessEmoji(name, old ? S.habits.indexOf(old) : S.habits.length);
    let freq = {t:'daily'};
    if (v.ftype === 'week') freq = {t:'week', n:Math.min(7, Math.max(1, Number(v.fn) || 3))};
    if (v.ftype === 'days') {
      const ds = [...new Set([...f.querySelectorAll('[name=days]:checked')].map(x => +x.value))].sort((a, b) => ((a || 7) - (b || 7)));
      freq = ds.length ? {t:'days', days:ds} : {t:'daily'};
    }
    const target = Number(String(v.target || '').replace(/[^0-9]/g, '')) || null;
    const unit = (v.unit || '').trim(), hint = (v.hint || '').trim();
    if (old) Object.assign(old, {name, emoji, freq, target, unit, hint});
    else S.habits.push({id:uid(), name, emoji, start:key(new Date()), marks:{}, notes:{}, freq, target, unit, hint, archived:false});
    save(); closeSheet(); render(); toast(old ? '수정했어요' : '새 목표를 추가했어요'); return;
  }
  if (f.dataset.f === 'hmemo') {
    const h = S.habits.find(x => x.id === f.dataset.h); if (!h) return;
    const dk = f.dataset.d, memo = (v.memo || '').trim(), val = Number(v.val) || 0;
    h.notes ||= {}; h.marks ||= {};
    if (memo || val > 0) { h.notes[dk] = {memo, val: val > 0 ? val : null}; h.marks[dk] = 1; if (!h.start || dk < h.start) h.start = dk; }
    else delete h.notes[dk];
    save(); memoDraft = null; closeSheet(); render();
    if (memo || val > 0) toast('기록했어요');
    return;
  }
  if (f.dataset.f === 'todoAdd') {
    const txt = (v.t || '').trim(); if (!txt) return;
    (S.todos[k] ||= []).push({id:uid(), t:txt, done:false, cat:f.dataset.c});
    save(); render(); const inp = $('#taddInput'); if (inp) { inp.value = ''; inp.focus(); }
    return;
  }
  if (f.dataset.f === 'todoEdit') {
    const t = (S.todos[k] || []).find(x => x.id === f.dataset.v); if (!t) return;
    const txt = (v.t || '').trim(); if (!txt) return;
    t.t = txt; save(); closeSheet(); render(); return;
  }
  if (f.dataset.f === 'todoMove') {
    const arr = S.todos[k] || [], t = arr.find(x => x.id === f.dataset.v); if (!t) return;
    const nk = v.date; if (!nk || nk === k) { closeSheet(); return; }
    S.todos[k] = arr.filter(x => x.id !== t.id);
    (S.todos[nk] ||= []).push({ ...t, done:false });
    save(); closeSheet(); render(); toast(`${Number(nk.slice(5, 7))}.${Number(nk.slice(8, 10))}로 옮겼어요`); return;
  }
  if (f.dataset.f === 'catSave') {
    const name = (v.name || '').trim(); if (!name) return;
    const tone = Math.min(TONES.length - 1, Math.max(0, Number(v.tone) || 0));
    const old = v.id ? S.todoCats.find(c => c.id === v.id) : null;
    if (old) { old.name = name; old.tone = tone; } else S.todoCats.push({id:uid(), name, tone});
    save(); closeSheet(); render(); toast(old ? '카테고리를 수정했어요' : '카테고리를 추가했어요'); return;
  }
  if (f.dataset.f === 'sbSave') { sbCollect(f); refresh(); toast('저장했어요'); return; }
  save(); refresh();
});
document.addEventListener('input', e => {
  const el = e.target, type = el.dataset.i;
  if (!type) return;
  if (type === 'dim') { S.dim = +el.value; paintBg(); $('#dimPct').textContent = el.value + '%'; }
  else if (type === 'scale') { S.scale = el.value / 100; document.documentElement.style.fontSize = 13.5 * S.scale + 'px'; $('#pct').textContent = el.value + '%'; }
  else if (el.value) S[type][el.dataset.d] = el.value;
  else delete S[type][el.dataset.d];
  save();
});
$('#fImg').onchange = e => { const f = e.target.files[0]; if (f) addSticker(f); e.target.value = ''; };
$('#fBg').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const img = await shrink(f, 1600, 'image/jpeg');
  if (!img) return alert('사진을 읽지 못했어요.');
  await DB.set('bg', img.blob);
  await applyBg();
};
$('#fBackup').onchange = e => { const f = e.target.files[0]; if (f) importBackup(f); e.target.value = ''; };
$('#fFont').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const old = await DB.get('font');
  await DB.set('font', f);
  if (await applyFont()) { S.fontName = f.name; save(); }
  else { if (old) await DB.set('font', old); else await DB.del('font'); await applyFont(); alert('글꼴 파일을 읽지 못했어요.'); }
  refresh();
};
addEventListener('resize', () => curList().forEach(place));
document.addEventListener('visibilitychange', () => { if (!document.hidden && shownDay !== key(new Date())) { cursor = new Date(); closeSheet(); render(); } });

(async () => {
  try { S = migrate(await DB.get('state')); }
  catch { $('#view').textContent = '저장소를 열지 못했어요. 앱을 완전히 닫았다가 다시 열어 주세요.'; return; }
  await applyFont(); await applyBg(); render();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
