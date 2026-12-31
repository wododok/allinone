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
const fresh = () => ({diary:{}, diaryDg:{}, plans:[], todos:{}, todoCats:catDefaults(), todoCollapsed:{}, habits:[], expenses:[], qeSeen:[], highlight:{}, stickers:[], decos:{}, appleEvents:[], calColors:{}, scale:1, dim:50, bgMode:'card', bgBlur:8, bgAlpha:78, fontName:'', theme:'flat', ui:{habitView:'month'}, projects:[]});

let S = fresh(), tab = 'home', cursor = new Date(), openDay = null, deco = false, sel = null, shownDay = '';
let todoFilter = 'all', todoAddCat = null, todoCalOpen = false, archOpen = false, tArchOpen = false, memoDraft = null, photoTarget = null;
let projFilter = 'all', projDoneOpen = true, projStepOpen = null, projLogOpen = null, projQuickAdd = true;
/* v44: 하위 할 일 삭제 펼침 · 할 일 제목 인라인 편집(더블탭·더블클릭) 상태 */
let subOpen = null, tEdit = null, tTapT = 0, tTapSig = '';
const TODO_TAP_DELAY = 250;
/* v50: 홈 to do 카드 할 일 두 번 탭/더블클릭 → 홈에서 바로 인라인 편집 */
let homeTapAt = 0, homeTapSig = '';
const HOME_TAP_DELAY = 320;
function cancelHomeTap() { homeTapAt = 0; homeTapSig = ''; }
const urls = {};
// 저장할 때마다 오늘의 할 일 스냅샷(위젯용)이 달라졌는지 보고, 달라졌을 때만 잠시 뒤 조용히 올린다(v37)
// v43: 클라우드 텍스트 자동 백업(app_backup)도 저장할 때마다 5초 디바운스로 예약한다(내용이 그대로면 안 올림)
const save = () => { scheduleTodoPush(); scheduleCloudBackup(); return DB.set('state', S).catch(() => alert('저장하지 못했어요. 저장 공간을 확인해 주세요.')); };

/* ---------- 조각 ---------- */
const title = (t, r = '') => `<div class="title"><span>${t}</span>${r}</div>`;
const head = (t, r = '', link = '', scrollTo = '') => link
  ? `<button class="head tap" data-a="tab" data-v="${link}"${scrollTo ? ` data-s="${scrollTo}"` : ''}><h2>${t}</h2><span class="meta">${r}<i class="chev" aria-hidden="true">›</i></span></button>`
  : `<div class="head"><h2>${t}</h2><span class="meta">${r}</span></div>`;
const arrows = () => `<div class="arrows"><button data-a="move" data-v="-1" aria-label="이전">‹</button><button data-a="today" aria-label="오늘">•</button><button data-a="move" data-v="1" aria-label="다음">›</button></div>`;
/* 상단바(세부 페이지): 다꾸 버튼은 모든 페이지 공통으로 맨 위 머리글(#decoBtn)에 있으므로 여기서는 따로 두지 않는다 */
const topbar = (t, sub = '', withArrows = true) => `<div class="topbar"><button class="goback" data-a="back" aria-label="뒤로">‹</button><div class="tb"><h2>${t}</h2>${sub ? `<small>${sub}</small>` : ''}${withArrows ? arrows() : ''}</div></div>`;

const plansOn = k => S.plans.filter(p => p.start <= k && k <= p.end);
const PLAN_STYLES = [['tape', '테이프'], ['arrow', '화살표']];
const PLAN_EDGE = ['#9a7fa3', '#b09a45', '#6f9a55', '#5673a8', '#b5638f', '#6f9296', '#a0937a'];
const planStyleOf = p => (p && p.style === 'arrow' ? 'arrow' : 'tape');
const hexRgba = (hex, a) => { const n = parseInt(String(hex).replace('#', ''), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
function calSegs(wKeys) {
  const a = wKeys[0], b = wKeys[6], segs = [];
  const push = s => {
    const ca = Math.max(0, calDayDiff(s.start, a)), cb = Math.min(6, calDayDiff(s.end, a));
    if (ca > 6 || cb < 0 || ca > cb) return;
    segs.push({ ...s, ca, cb, contL: s.start < wKeys[ca], contR: s.end > wKeys[cb] });
  };
  for (const p of S.plans) {
    if (p.end < a || p.start > b) continue;
    const ci = Math.max(0, Math.min(COLORS.length - 1, +p.color || 0));
    push({ kind: 'plan', id: p.id, title: p.title, start: p.start, end: p.end, multi: p.start !== p.end, style: planStyleOf(p), color: COLORS[ci], edge: PLAN_EDGE[ci] || PLAN_EDGE[0] });
  }
  const names = appleCalNames();
  for (const e of S.appleEvents || []) {
    if (isHolidayCal(e.calendar_name)) continue; // 공휴일은 띠/칩 대신 날짜 옆 빨간 글씨로만 표시
    const sp = appleSpan(e); if (!sp || sp.ek < a || sp.sk > b) continue;
    const c = appleCalColor(e.calendar_name, names);
    push({ kind: 'apple', id: e.id, title: e.title, start: sp.sk, end: sp.ek, multi: sp.sk !== sp.ek, allDay: sp.allDay, cal: e.calendar_name || '', style: 'tape', color: c, edge: c });
  }
  segs.sort((x, y) => (Number(y.multi) - Number(x.multi)) || ((y.cb - y.ca) - (x.cb - x.ca)) || (x.ca - y.ca) || String(x.title).localeCompare(String(y.title)));
  return segs;
}
function calEvHtml(s) {
  const cls = ['ev', s.kind, s.style, s.multi ? 'multi' : 'single', s.contL ? 'cl' : 'sl', s.contR ? 'cr' : 'sr'].join(' ');
  const attrs = s.kind === 'plan' ? `data-a="plan" data-v="${esc(s.id)}"` : `data-a="ev" data-v="${esc(s.id)}"`;
  const title = esc(s.title || '');
  const bg = s.kind === 'apple' ? (s.multi ? hexRgba(s.color, .86) : hexRgba(s.color, .30)) : (s.style === 'tape' ? hexRgba(s.color, .88) : 'transparent');
  const st = `--ev:${s.color};--ev-edge:${s.edge};--ev-bg:${bg}`;
  const label = s.kind === 'plan' ? `${title} · ${s.start === s.end ? '' : range(s) + ' '}일정` : `${title}${s.cal ? ' · ' + esc(s.cal) : ''} (애플 캘린더)`;
  if (s.kind === 'plan' && s.style === 'arrow') return `<button class="${cls}" ${attrs} style="${st}" title="${label}" aria-label="${label}"><i class="ar-l" aria-hidden="true">←</i><i class="ar-line" aria-hidden="true"></i><b>${title}</b><i class="ar-line" aria-hidden="true"></i><i class="ar-r" aria-hidden="true">→</i></button>`;
  return `<button class="${cls}" ${attrs} style="${st}" title="${label}" aria-label="${label}"><span>${title}</span></button>`;
}
/* 공휴일(애플 캘린더 이름에 공휴일/Holiday 포함): 날짜 숫자 옆에 작은 빨간 글씨로만 표시 */
function holidayOn(k) {
  return (S.appleEvents || []).filter(e => isHolidayCal(e.calendar_name)).filter(e => { const sp = appleSpan(e); return !!sp && sp.sk <= k && k <= sp.ek; });
}
const holidayTag = k => { const h = holidayOn(k)[0]; return h ? `<span class="hday">${esc(h.title)}</span>` : ''; };
function calendar(start, weeks, month, max = 3) {
  let h = '<div class="dow">' + ['MON','TUE','WED','THU','FRI','SAT','SUN'].map(d => `<span>${d}</span>`).join('') + '</div>';
  for (let w = 0; w < weeks; w++) {
    const days = Array.from({length:7}, (_, i) => add(start, w * 7 + i)), keys = days.map(key);
    h += '<div class="week"><div class="days">' + days.map((d, i) => {
      const k = keys[i], has = S.diary[k] || (S.todos[k] || []).length, hol = holidayOn(k)[0];
      return `<button class="day${k === key(new Date()) ? ' today' : ''}${month != null && d.getMonth() !== month ? ' out' : ''}${hol ? ' has-hol' : ''}" data-a="day" data-v="${k}" aria-label="${long(d)}"><b>${pad(d.getDate())}</b>${hol ? `<span class="hday">${esc(hol.title)}</span>` : ''}${has ? '<i class="dot"></i>' : ''}</button>`;
    }).join('') + '</div>';
    // 주간 이벤트 레인: 여러 날 일정·당일 일정 모두 위에서부터 차례로 쌓고, 넘치면 +N
    const segs = calSegs(keys), lanes = [], hidden = Array(7).fill(0);
    let ev = '';
    for (const s of segs) {
      let n = 0; while (n < lanes.length && lanes[n] >= s.ca) n++;
      if (n >= max) { for (let i = s.ca; i <= s.cb; i++) hidden[i]++; continue; }
      lanes[n] = s.cb;
      ev += `<div class="evwrap" style="grid-column:${s.ca + 1}/${s.cb + 2};grid-row:${n + 1}">${calEvHtml(s)}</div>`;
    }
    h += `<div class="evlanes">${ev}${hidden.map((n, i) => n ? `<span class="more" style="grid-column:${i + 1};grid-row:${max + 1}">+${n}</span>` : '').join('')}</div></div>`;
  }
  return h;
}
/* v44: 일정 행 옆 × 삭제 버튼 제거 — 행을 누르면 일정 팝오버(수정·삭제)가 열린다 */
const planRows = list => list.map(p => `<button type="button" class="row pad" data-a="plan" data-v="${esc(p.id)}" aria-label="${esc(p.title)} 일정 메뉴"><span class="bar" style="background:${COLORS[p.color] || COLORS[0]}"></span><span class="grow">${esc(p.title)}<small>${range(p)}${p.memo ? ' · ' + esc(p.memo) : ''}</small></span></button>`).join('');
const range = p => `${date(p.start).getMonth() + 1}/${date(p.start).getDate()}${p.end > p.start ? ` – ${date(p.end).getMonth() + 1}/${date(p.end).getDate()}` : ''}`;
const planForm = (k, p) => {
  const color = p ? p.color : S.plans.length % COLORS.length;
  return `<form class="plan" data-f="plan"><input type="hidden" name="id" value="${p ? esc(p.id) : ''}"><input name="t" placeholder="+ 일정" value="${esc(p?.title)}" required autocomplete="off"><textarea name="memo" rows="2" placeholder="메모">${esc(p?.memo)}</textarea><input type="date" name="start" value="${p ? esc(p.start) : k}" required aria-label="시작일"><input type="date" name="end" value="${p ? esc(p.end) : k}" required aria-label="종료일"><span class="swatches">${COLORS.map((c, i) => `<input type="radio" name="color" value="${i}" style="background:${c}" aria-label="색 ${i + 1}"${i === color ? ' checked' : ''}>`).join('')}</span><span class="pstyles">${PLAN_STYLES.map(([v, l]) => `<label><input type="radio" name="style" value="${v}"${planStyleOf(p || {}) === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}</span><button class="ok">${p ? '저장' : '추가'}</button></form>`;
};

/* v44: 텍스트 행 옆 × 삭제 버튼 제거. rowTap=true(데이·퀵 시트)면 할 일 글씨를 누를 때 상세 시트(tOpen)가 열리고,
   상세 시트의 '이 할 일 삭제'로 삭제한다.
   v50: 홈 #hswipe 'to do' 카드(rowTap=false)는 할 일 글씨를 두 번 탭/더블클릭하면 그 카드 안에서 바로 인라인 편집한다
   (#todo와 같은 #tInlineInput.tinline을 써서 Enter 저장 · Esc 취소 · blur 저장이 그대로 동작). 한 번 탭은 예전처럼 아무 일도 하지 않는다.
   v51: 한 줄 input 대신 자동 높이 textarea(rows=1) — 2줄 이상 긴 할 일도 줄바꿈 그대로 다 보이고 커서는 맨 끝에 둔다. */
const todos = (k, rowTap = true) => (S.todos[k] || []).map(t => {
  const doneCls = t.done ? ' done' : '';
  if (!rowTap && tEdit && tEdit.k === k && tEdit.id === t.id)
    return `<div class="row htedit" data-d="${k}" data-v="${esc(t.id)}"><button class="check${t.done ? ' on' : ''}" data-a="todo" data-d="${k}" data-v="${esc(t.id)}" aria-label="완료">${t.done ? '✓' : ''}</button><span class="grow"><textarea id="tInlineInput" class="tinline" rows="1" placeholder="할 일" aria-label="할 일 내용 수정" autocomplete="off" enterkeyhint="done" autocapitalize="off" spellcheck="false">${esc(t.t)}</textarea></span></div>`;
  return `<div class="row"><button class="check${t.done ? ' on' : ''}" data-a="todo" data-d="${k}" data-v="${esc(t.id)}" aria-label="완료">${t.done ? '✓' : ''}</button>${rowTap ? `<button type="button" class="grow${doneCls}" data-a="tOpen" data-d="${k}" data-v="${esc(t.id)}" aria-label="${esc(t.t)} 자세히">${esc(t.t)}</button>` : `<button type="button" class="grow htodo${doneCls}" data-a="hTTap" data-d="${k}" data-v="${esc(t.id)}" aria-label="${esc(t.t)} — 두 번 눌러 수정">${esc(t.t)}</button>`}</div>`;
}).join('')
  + `<form class="add" data-f="todo" data-d="${k}"><input name="t" placeholder="+ 할 일" enterkeyhint="done" autocomplete="off"></form>`;

/* ---------- 해빗 엔진 ---------- */
const EMOJI_FALLBACK = ['🌿','💧','🏃','📖','🧘','☕','✍️','🌙'];
/* 이모지 직접 입력값에서 마지막 이모지 하나만 뽑는다(ZWJ·피부색·기본 이모지·키캡 포함) */
const EMOJI_PICK = /(?:[\u{1F1E6}-\u{1F1FF}]{2}|[0-9#*]\u{FE0F}?\u{20E3}|[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2300}-\u{23FF}][\u{FE0E}\u{FE0F}\u{1F3FB}-\u{1F3FF}]?(?:\u{200D}[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}][\u{FE0E}\u{FE0F}\u{1F3FB}-\u{1F3FF}]?)*)/gu;
function hasEmoji(str) { const m = String(str ?? '').match(EMOJI_PICK); return !!(m && m.length); }
/* 서로게이트 반쪽만 들어온 조합 중 상태인지(이때는 바로 잘라내지 않고 다음 입력을 기다림) */
function hasLoneSurrogate(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF) { const n = s.charCodeAt(i + 1); if (!(n >= 0xDC00 && n <= 0xDFFF)) return true; i++; }
    else if (c >= 0xDC00 && c <= 0xDFFF) return true;
  }
  return false;
}
function lastEmojiOf(str) {
  const s = String(str ?? '').trim();
  if (!s) return '';
  const m = s.match(EMOJI_PICK);
  if (m && m.length) return m[m.length - 1];
  const cp = Array.from(s);
  return cp[cp.length - 1] || '';
}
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
  const hasNote = !!(note && (note.memo || note.val != null || note.photoId));
  const photoId = note && note.photoId ? String(note.photoId) : '';
  if (hasNote) cls.push('hasnote');
  if (photoId) cls.push('hasphoto');
  let body = '';
  if (mk === 1 || mk === 2) body = `<span class="he">${esc(emojiOf(h))}</span>`;
  else if (mk === 3) body = '<span class="hx">×</span>';
  else if (!isFuture && !off) body = '<i class="hd0"></i>';
  const attrs = isFuture ? '' : ` data-h="${esc(h.id)}" data-d="${k}" data-lp="1"`;
  const nd = hasNote ? '<i class="hndot"></i>' : '';
  const aria = `${d.getMonth() + 1}월 ${d.getDate()}일 ${h.name} ${mk === 1 ? '달성' : '미달성'}`;
  const ph = photoId ? `<span class="hmini hcellstamp" data-a="hStamp" data-h="${esc(h.id)}" data-d="${k}" aria-label="사진 인증 보기"><img data-photo="${esc(photoId)}" alt=""></span>` : '';
  return {k, cls, body, attrs, nd, aria, ph};
}
function hCellMonth(h, d, tK, startK) {
  const p = hCellParts(h, d, tK, startK);
  return `<button class="${p.cls.join(' ')}"${p.attrs} aria-label="${esc(p.aria)}"><i class="hn">${d.getDate()}</i>${p.body}${p.nd}${p.ph}</button>`;
}
function hCellWeek(h, d, tK, startK) {
  const p = hCellParts(h, d, tK, startK);
  return `<button class="${p.cls.join(' ')} wk"${p.attrs} aria-label="${esc(p.aria)}"><i class="hwkd">${DOW[d.getDay()]}</i><i class="hn">${d.getDate()}</i>${p.body}${p.nd}${p.ph}</button>`;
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
  const noteList = Object.entries(h.notes || {}).filter(([, v]) => v && (v.memo || v.val != null || v.photoId)).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 2);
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
    ${noteList.length ? `<div class="hlog">${noteList.map(([k, v]) => `<span>${v.photoId ? `<button type="button" class="hmini hlogstamp" data-a="hStamp" data-h="${esc(h.id)}" data-d="${k}" aria-label="${Number(k.slice(5, 7))}.${k.slice(8, 10)} 사진 인증 보기"><img data-photo="${esc(v.photoId)}" alt=""></button>` : ''}<b>${Number(k.slice(5, 7))}.${k.slice(8, 10)}</b>${v.val != null ? `${esc(String(v.val))}${unit}` : ''}${v.val != null && v.memo ? ' · ' : ''}${v.memo ? esc(v.memo) : ''}</span>`).join('')}</div>` : ''}
  </article>`;
}

/* ---------- 투두(투두메이트 스타일) 헬퍼 ---------- */
// 주간 스트립과 월간 캘린더는 하나의 그리드다. 일요일 시작(일~토) 한 주가 접힌 상태이고,
// '월' 버튼으로 펼치면 같은 줄이 제자리에서 그 달 전체(4~6주)로 자란다. (tcw 행을 0fr↔1fr로 전환)
const TCAL_DOW = ['일','월','화','수','목','금','토'];
const tSunWeek = d => add(d, -d.getDay()); // 일요일 시작
const tWeekOfMonth = d => Math.floor((d.getDate() - 1 + new Date(d.getFullYear(), d.getMonth(), 1).getDay()) / 7) + 1;
const tCalRowsTpl = (weeks, selRow, open) => Array.from({length: weeks}, (_, w) => (open || w === selRow) ? '1fr' : '0fr').join(' ');
const toneLum = c => { const n = parseInt(String(c).replace('#', ''), 16); return ((n >> 16) & 255) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114; };
const toneInk = c => toneLum(c) < 140 ? '#ffffff' : '#1E1E1E';
const tTitleText = () => {
  const y = cursor.getFullYear(), m = cursor.getMonth();
  return todoCalOpen ? `${y}년 ${m + 1}월` : `${y}년 ${m + 1}월 ${tWeekOfMonth(cursor)}주차`;
};
const TCHEV = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6"/></svg>';
/* v34: 날짜 숫자 자체가 도형이 된다. 완료된 할 일이 하나라도 있으면 그 카테고리 색으로 채워지고,
   여러 카테고리를 완료한 날은 색이 자연스럽게 섞인 그라데이션으로 채워진다(투두메이트식). 0개면 빈 도형. */
function tDayDoneColors(k) {
  const out = [];
  for (const t of (S.todos[k] || [])) {
    if (!t || !t.done) continue;
    const col = TONES[tCatOf(t).tone] || TONES[0];
    if (!out.includes(col)) out.push(col);
  }
  return out;
}
const tBatchInk = cols => (cols.reduce((s, c) => s + toneLum(c), 0) / cols.length < 145 ? '#ffffff' : '#1E1E1E');
/* v50: 날짜 숫자는 위쪽 요일과 나란히 빠지고, 그 아래 도형은 통통한 네잎클로버가 된다.
   클로버 안에는 '그날 안 한 할 일' 개수(전체 − 완료)를 쓰고, 할 일이 있고 전부 끝낸 날은 완료 색으로 꽉 채워 ✓를 띄운다.
   할 일이 없는 날은 빈 클로버. */
const CLOVER_D = 'M16 3.99A8.5 8.5 0 0 0 3.99 16A8.5 8.5 0 0 0 16 28.01A8.5 8.5 0 0 0 28.01 16A8.5 8.5 0 0 0 16 3.99Z';
function tCloverSvg(id, cols, alpha) {
  const paint = c => alpha >= 1 ? c : hexRgba(c, alpha);
  if (cols.length === 1) return `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${CLOVER_D}" style="fill:${paint(cols[0])}"/></svg>`;
  const stops = cols.map((c, i) => `<stop offset="${Math.round(i / (cols.length - 1) * 100)}%" stop-color="${paint(c)}"/>`).join('');
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stops}</linearGradient></defs><path d="${CLOVER_D}" style="fill:url(#${id})"/></svg>`;
}
function tClover(k) {
  const list = S.todos[k] || [];
  const total = list.length, doneN = list.filter(t => t && t.done).length, rem = total - doneN;
  const cols = doneN ? tDayDoneColors(k) : [];
  if (!total) return `<span class="tclover empty"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="${CLOVER_D}"/></svg></span>`;
  if (!rem) return `<span class="tclover done">${tCloverSvg(`tcg-${k}`, cols, 1)}<b style="color:${tBatchInk(cols)}">✓</b></span>`;
  // 아직 남은 할 일이 있으면 그 개수. 이미 끝낸 게 있으면 그 카테고리 색을 옅게 깔아 진행을 살짝 보여 준다
  const svg = cols.length ? tCloverSvg(`tcg-${k}`, cols, .24) : `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${CLOVER_D}"/></svg>`;
  return `<span class="tclover${cols.length ? ' part' : ''}">${svg}<b>${rem}</b></span>`;
}
/* v34: 빨간 점 대신 그날 일정 제목을 작은 글씨로 — 마스킹테이프 없이 일정 색 글자만(파스텔은 종이 위에서 읽히게 조금 진하게) */
function tEventInk(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, bl = n & 255;
  const lum = r * .299 + g * .587 + bl * .114;
  if (lum <= 118) return hex;
  const a = Math.min(.72, (lum - 118) / (lum - 24)), mix = v => Math.round(v * (1 - a) + 30 * a);
  return `rgb(${mix(r)},${mix(g)},${mix(bl)})`;
}
function tDayEvents(k) {
  // 공휴일 → 그날 시작하는 일정(계획 → 애플) → 여러 날 이어지는 일정 순. 앞의 2개만 보이고 나머지는 +N.
  const own = [], cont = [];
  for (const p of plansOn(k)) {
    const ci = Math.max(0, Math.min(PLAN_EDGE.length - 1, +p.color || 0));
    (p.start === k ? own : cont).push({ t: p.title || '', c: tEventInk(PLAN_EDGE[ci] || PLAN_EDGE[0]) });
  }
  const names = appleCalNames();
  for (const e of appleOn(k)) {
    if (isHolidayCal(e.calendar_name)) continue;
    const sp = appleSpan(e);
    (sp && sp.sk === k ? own : cont).push({ t: e.title || '', c: tEventInk(appleCalColor(e.calendar_name, names)) });
  }
  return holidayOn(k).map(h => ({ t: h.title || '공휴일', c: '#e2574c' })).concat(own, cont);
}
function tDayCell(d, m, tk, sel) {
  const k = key(d), list = S.todos[k] || [];
  const total = list.length, doneN = list.filter(t => t && t.done).length, rem = total - doneN;
  const out = todoCalOpen && d.getMonth() !== m;
  const wd = d.getDay(), hol = holidayOn(k).length > 0;
  const evs = tDayEvents(k), shown = evs.slice(0, 2), rest = evs.length - shown.length;
  const evHtml = shown.map(e => `<span class="tcev" style="color:${e.c}">${esc(e.t)}</span>`).join('') + (rest > 0 ? `<span class="tcev tcev-more">+${rest}</span>` : '');
  const aria = `${long(d)}${total ? `, 할 일 ${doneN}/${total} 완료, ${rem}개 남음` : ''}${evs.length ? `, 일정 ${evs.length}개` : ''}`;
  return `<button class="tcday${out ? ' out' : ''}${k === sel ? ' sel' : ''}${k === tk ? ' today' : ''}${wd === 0 ? ' sun' : wd === 6 ? ' sat' : ''}${hol ? ' hol' : ''}" data-a="tDate" data-v="${k}" aria-label="${aria}"><span class="tctop"><i class="tcwd">${TCAL_DOW[wd]}</i><b class="tcdate">${d.getDate()}</b></span>${tClover(k)}${evHtml ? `<span class="tcevs">${evHtml}</span>` : ''}</button>`;
}
function tCalendar() {
  const y = cursor.getFullYear(), m = cursor.getMonth();
  const first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
  const start = tSunWeek(first), weeks = Math.ceil((first.getDay() + last.getDate()) / 7);
  const tk = key(new Date()), sel = key(cursor), sws = key(tSunWeek(cursor));
  let selRow = 0;
  for (let w = 0; w < weeks; w++) if (key(add(start, w * 7)) === sws) selRow = w;
  let rows = '';
  for (let w = 0; w < weeks; w++) {
    let cells = '';
    for (let i = 0; i < 7; i++) cells += tDayCell(add(start, w * 7 + i), m, tk, sel);
    const fold = !todoCalOpen && w !== selRow;
    rows += `<div class="tcw${w === selRow ? ' cur' : ''}"${fold ? ' style="opacity:0" inert aria-hidden="true"' : ''}><div class="tcdays">${cells}</div></div>`;
  }
  // v50: 요일은 각 칸에서 날짜와 나란히(월 1) 보여 주므로 따로 떠 있던 요일 머리줄(.tcdow)은 없앴다
  return `<div class="tcal${todoCalOpen ? ' open' : ''}">
    <div class="tcweeks" data-rows="${weeks}" data-sel="${selRow}" style="grid-template-rows:${tCalRowsTpl(weeks, selRow, todoCalOpen)}">${rows}</div>
  </div>`;
}
const tStrip = () => `<section class="tstrip">
    <div class="tbar"><b class="ttitle" id="tTitle">${tTitleText()}</b>
      <div class="tbar-r"><button type="button" class="tpill tmonth${todoCalOpen ? ' on' : ''}" data-a="tCal" aria-expanded="${todoCalOpen}" aria-label="월간 보기 전환">월</button><button type="button" class="tpill tnav" data-a="tNav" data-v="-1" aria-label="${todoCalOpen ? '이전 달' : '이전 주'}">‹</button><button type="button" class="tpill tnav" data-a="tNav" data-v="1" aria-label="${todoCalOpen ? '다음 달' : '다음 주'}">›</button></div>
    </div>
    ${tCalendar()}
  </section>`;
const catOf = t => (t.cat && S.todoCats.some(c => c.id === t.cat)) ? t.cat : S.todoCats[0].id;
const tCatOf = t => S.todoCats.find(c => c.id === catOf(t)) || S.todoCats[0];
const tToneOf = t => { const c = tCatOf(t); return TONES[c.tone] || TONES[0]; };
const tSubs = t => (t && Array.isArray(t.subtasks) ? t.subtasks : []);
/* ---------- v44: 할 일 제목 더블탭·더블클릭 인라인 편집 ---------- */
function cancelTodoTap() { if (tTapT) { clearTimeout(tTapT); tTapT = 0; } tTapSig = ''; }
/* v51: 인라인 편집 입력칸(자동 높이 textarea) — 글자·줄바꿈에 맞춰 전체 높이를 잡는다(2~3줄도 잘리지 않게)
   height:auto로 접었다가 scrollHeight(패딩 포함) + 아래 테두리 두께로 높이를 정한다. */
function tInlineSize(el) {
  if (!el || !el.style) return;
  el.style.height = 'auto';
  const sh = Number(el.scrollHeight) || 0;
  if (!sh) return;
  const bw = (Number(el.offsetHeight) || 0) - (Number(el.clientHeight) || 0);
  el.style.height = (sh + (bw > 0 ? bw : 0)) + 'px';
}
/* v51: 저장할 제목에는 개행을 넣지 않는다 — 붙여넣기 등으로 들어온 \r?\n은 공백으로 바꾸고 trim */
const tInlineClean = s => String(s ?? '').replace(/\r?\n/g, ' ').trim();
function tInlineOpen(k, id) {
  const t = (S.todos[k] || []).find(x => x.id === id); if (!t) return false;
  cancelTodoTap(); tEdit = { k, id };
  render();
  const inp = $('#tInlineInput');
  if (inp) {
    // v51: 열릴 때 초기 높이를 즉시 scrollHeight로 계산해 2~3줄 전체가 바로 다 보이게 한다
    tInlineSize(inp);
    // v40 iOS 규칙: 두 번째 탭의 click 스택 안에서 동기 focus → 키보드가 바로 올라온다
    try { if (inp.focus) inp.focus({ preventScroll: true }); } catch { try { if (inp.focus) inp.focus(); } catch {} }
    tInlineSize(inp); // focus 뒤 폰트·줄바꿈이 확정된 높이로 한 번 더 보정
    // v51: 커서를 글자 맨 끝에 둬서 긴 할 일도 끝부분이 보이게
    const n = String(inp.value || '').length;
    try { if (inp.setSelectionRange) inp.setSelectionRange(n, n); } catch {}
    try { if (inp.scrollIntoView) inp.scrollIntoView({ block: 'nearest' }); } catch {}
  }
  return true;
}
function tInlineFinish(el, commit) {
  if (!tEdit) return false;
  const { k, id } = tEdit; tEdit = null;
  const t = (S.todos[k] || []).find(x => x.id === id);
  const val = el && el.value != null ? tInlineClean(el.value) : '';
  if (commit && t && val && val !== t.t) { t.t = val; save(); refresh(); return true; }
  refresh(); // 취소(Escape)·빈 값·변경 없음 → 원래 제목 그대로 복원(할 일을 지우지 않는다)
  return false;
}
function tInlineBlur(el) {
  if (!tEdit) return false;
  const { k, id } = tEdit; tEdit = null;
  const t = (S.todos[k] || []).find(x => x.id === id);
  const val = el && el.value != null ? tInlineClean(el.value) : '';
  let changed = false;
  if (t && val && val !== t.t) { t.t = val; save(); changed = true; }
  setTimeout(refresh, 180); // 방금 탭한 체크박스·⋯ click(touchend 뒤)이 끝난 뒤 다시 그린다 — 0ms면 mousedown blur 직후 DOM이 바뀌어 탭이 유실됨
  return changed;
}
function todoRow(t, k) {
  const tone = tToneOf(t), ink = toneInk(tone), subs = tSubs(t);
  const memo = String(t.memo || '').trim();
  const memoSnip = memo ? memo.split(/\r?\n/)[0] : '';
  const pid = t.photoId ? String(t.photoId) : '';
  const editing = !!(tEdit && tEdit.k === k && tEdit.id === t.id);
  const thumb = pid ? `<img class="tthumb" data-photo="${esc(pid)}" alt="사진 인증">` : '';
  const main = editing
    ? `<div class="tgrow tediting" data-d="${k}" data-v="${esc(t.id)}"><span class="tgtext"><textarea id="tInlineInput" class="tinline" rows="1" placeholder="할 일" aria-label="할 일 내용 수정" autocomplete="off" enterkeyhint="done" autocapitalize="off" spellcheck="false">${esc(t.t)}</textarea></span>${thumb}</div>`
    : `<button type="button" class="tgrow" data-a="tTap" data-d="${k}" data-v="${esc(t.id)}" aria-label="${esc(t.t)} 자세히"><span class="tgtext"><span class="tt">${esc(t.t)}</span>${memoSnip ? `<small class="tmemo">${esc(memoSnip)}</small>` : ''}</span>${thumb}</button>`;
  return `<div class="trow${t.done ? ' done' : ''}${editing ? ' editing' : ''}" data-d="${k}" data-v="${esc(t.id)}">
    <button type="button" class="tcheck${t.done ? ' on' : ''}" data-a="tToggle" data-d="${k}" data-v="${esc(t.id)}" aria-label="${esc(t.t)} ${t.done ? '완료 취소' : '완료'}"${t.done ? ` style="background:${tone};color:${ink}"` : ''}>✓</button>
    <div class="tmain">
      ${main}
      ${subs.length ? `<div class="tsubs">${subs.map(s => `<div class="tsub${s.done ? ' on' : ''}"><button type="button" class="tsub-check${s.done ? ' on' : ''}" data-a="tSubToggle" data-d="${k}" data-t="${esc(t.id)}" data-v="${esc(s.id)}" aria-label="${esc(s.text)} ${s.done ? '완료 취소' : '완료'}"${s.done ? ` style="background:${tone};color:${ink}"` : ''}>✓</button><span class="tsub-text">${esc(s.text)}</span></div>`).join('')}</div>` : ''}
    </div>
    <button type="button" class="tmore" data-a="tMenu" data-d="${k}" data-v="${esc(t.id)}" aria-label="${esc(t.t)} 더보기">⋯</button>
  </div>`;
}
/* v46: 보관된 카테고리(archived:true)는 그 날 할 일이 1개 이상 있을 때만 보여 준다.
   오늘·앞날처럼 할 일이 없는 날에는 통째로 숨기고, 할 일이 있던 지난 날에는 이름·색·할 일 그대로 보인다. */
function todoCatHtml(c, k) {
  const archived = c.archived === true;
  const items = (S.todos[k] || []).filter(t => catOf(t) === c.id);
  if (archived && !items.length) return '';
  const shown = todoFilter === 'left' ? items.filter(t => !t.done) : items;
  const open = todoAddCat === c.id && !archived;
  const col = !!(S.todoCollapsed && S.todoCollapsed[c.id]);
  const tone = TONES[c.tone] || TONES[0];
  return `<section class="tcat${col ? ' col' : ''}${archived ? ' arch' : ''}" data-c="${esc(c.id)}">
    <div class="tcat-head" data-lpcat="${esc(c.id)}">
      <div class="tcat-pill" data-lpcat="${esc(c.id)}"><i class="cdot" style="background:${tone}"></i><b>${esc(c.name)}</b>${archived ? '<span class="tcat-archbadge">보관</span>' : `<button type="button" class="tcat-plus" data-a="tCatOpen" data-v="${esc(c.id)}" aria-label="${esc(c.name)}에 추가">＋</button>`}</div>
      <button type="button" class="tcat-more" data-a="tCatMenu" data-v="${esc(c.id)}" aria-label="${esc(c.name)} 설정">⋯</button>
      <button type="button" class="tcat-toggle" data-a="tCatToggle" data-v="${esc(c.id)}" aria-expanded="${!col}" aria-label="${esc(c.name)} ${col ? '펼치기' : '접기'}">${TCHEV}</button>
    </div>
    <div class="tcat-body"><div class="tcat-in">
      ${open ? `<form class="tadd" data-f="todoAdd" data-c="${esc(c.id)}" data-d="${k}"><input name="t" id="taddInput" placeholder="${esc(c.name)}에 할 일 추가" autocomplete="off" enterkeyhint="done"><button class="tadd-go" type="submit">추가</button><button class="tadd-x" type="button" data-a="tCatOpen" data-v="${esc(c.id)}" aria-label="닫기">×</button></form>` : ''}
      ${shown.map(t => todoRow(t, k)).join('')}
      ${!items.length && !open && todoFilter === 'all' ? '<div class="tempty-row">＋ 로 할 일을 추가해 보세요</div>' : ''}
    </div></div>
  </section>`;
}

/* ---------- 애플 캘린더(Supabase) 헬퍼 ---------- */
const ICAL = '<svg class="ical" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3.5" width="12" height="10" rx="2"/><path d="M2 6.8h12M5.5 1.8v2.6M10.5 1.8v2.6"/></svg>';
/* 애플 캘린더 일정은 항상 KST(+09:00) 날짜 기준으로 해석한다. all_day의 end_at은 다음날 00:00(exclusive)일 수 있음 */
const KST_MS = 9 * 3600 * 1000;
const calDayDiff = (a, b) => Math.round((date(a).getTime() - date(b).getTime()) / 864e5);
const kstKey = ms => { const d = new Date(ms + KST_MS); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const kstTime = iso => { const ms = new Date(iso).getTime(); if (isNaN(ms)) return ''; const d = new Date(ms + KST_MS); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
function appleSpan(e) {
  const s = new Date(e.start_at).getTime(); if (isNaN(s)) return null;
  const en = e.end_at ? new Date(e.end_at).getTime() : NaN;
  const sk = kstKey(s);
  let ek = sk;
  if (!isNaN(en) && en > s) ek = kstKey(en - 1); // end_at(exclusive 계약 포함)을 마지막 포함일로
  if (ek < sk) ek = sk;
  return { sk, ek, allDay: !!e.all_day };
}
const APPLE_PALETTE = ['#9db1da', '#cbb8ce', '#cdf0a8', '#f4eca8', '#f29bd2', '#cddadb', '#dfd9c6', '#b9d7cc', '#f3c9a8', '#c7c3e6'];
const APPLE_HOLIDAY = '#e7b3b3';
/* 유정님이 실제로 쓰는 iCloud 캘린더 색(파스텔) 그대로 매칭. 설정에서 바꾸면 S.calColors가 우선한다. */
const APPLE_CAL_DEFAULTS = { '일정': '#E5EFFA', '회사': '#FFF4B8', '비일상': '#ECEBF1' };
const APPLE_RETIRED = '#EFE9DF'; // 더 이상 쓰지 않는 '플뿌'는 기록을 남기되 은은한 베이지로만
const APPLE_ICLOUD_DEFAULT = '#d9d2e3'; // 기본 iCloud '캘린더'(보라) — 설정에서는 숨기고 기존 기록만 연한 보라로
const isHolidayCal = n => /공휴일|holiday/i.test(String(n || ''));
const isRetiredCal = n => /플뿌/.test(String(n || ''));
const isHiddenCalSetting = n => isHolidayCal(n) || isRetiredCal(n) || String(n || '').trim() === '캘린더';
function appleCalNames() { const set = new Set(); for (const e of S.appleEvents || []) if (e.calendar_name) set.add(e.calendar_name); return [...set]; }
function appleCalColor(name, names) {
  const key = name || '';
  const ov = S.calColors && S.calColors[key]; if (ov) return ov;
  if (isHolidayCal(key)) return APPLE_HOLIDAY;
  if (APPLE_CAL_DEFAULTS[key]) return APPLE_CAL_DEFAULTS[key];
  if (isRetiredCal(key)) return APPLE_RETIRED;
  if (String(key).trim() === '캘린더') return APPLE_ICLOUD_DEFAULT;
  const list = (names || appleCalNames()).filter(n => !isHiddenCalSetting(n) && !APPLE_CAL_DEFAULTS[n]);
  const i = Math.max(0, list.indexOf(key));
  return APPLE_PALETTE[i % APPLE_PALETTE.length];
}
function appleOn(k) {
  return (S.appleEvents || []).filter(e => {
    const sp = appleSpan(e); return !!sp && sp.sk <= k && k <= sp.ek;
  }).sort((x, y) => (Number(!!y.all_day) - Number(!!x.all_day)) || String(x.start_at).localeCompare(String(y.start_at)));
}
function fmtApple(e) {
  const ms = new Date(e.start_at).getTime(); if (isNaN(ms)) return '';
  if (e.all_day) return '종일';
  const t = v => { const d = new Date(v + KST_MS), h = d.getUTCHours(), m = d.getUTCMinutes(); return `${h < 12 ? '오전' : '오후'} ${((h + 11) % 12) + 1}:${pad(m)}`; };
  const en = e.end_at ? new Date(e.end_at).getTime() : NaN;
  return !isNaN(en) && en > ms ? `${t(ms)} – ${t(en)}` : t(ms);
}
function appleWhen(e) {
  const sp = appleSpan(e); if (!sp) return fmtApple(e);
  if (e.all_day) return sp.sk !== sp.ek ? `${+sp.sk.slice(5, 7)}/${+sp.sk.slice(8, 10)} – ${+sp.ek.slice(5, 7)}/${+sp.ek.slice(8, 10)}` : '종일';
  return fmtApple(e);
}
function appleBlock(k, inSheet) {
  const list = appleOn(k).filter(e => !isHolidayCal(e.calendar_name)); if (!list.length) return '';
  const names = appleCalNames();
  return `<div class="applebox${inSheet ? ' insheet' : ''}"><div class="appleh">${ICAL}<span>애플 캘린더</span></div>${list.map(e => `<div class="arow"><i class="acal-dot" style="background:${appleCalColor(e.calendar_name, names)}"></i><span class="agrow">${esc(e.title)}${e.calendar_name ? `<small>${esc(e.calendar_name)}</small>` : ''}</span><span class="atime">${esc(appleWhen(e))}</span></div>`).join('')}</div>`;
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
  sbSaveCfg(c);
  cloudBackupSig = ''; scheduleCloudBackup(0); // v43: 키를 저장하면 텍스트 자동 백업을 바로 한 번 올린다
  return c;
}
const fmtWhen = iso => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}.${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function appleInfoHtml(c) {
  const st = c.lastStatus === 'ok' ? '성공' : c.lastStatus === 'error' ? '실패' : c.lastStatus === 'loading' ? '불러오는 중…' : '';
  return c.lastAt ? `마지막 동기화 ${fmtWhen(c.lastAt)} · <b>${st}</b>${c.lastMsg ? ` · ${esc(c.lastMsg)}` : ''}` : '아직 동기화한 적이 없어요.';
}
function appleSettings() {
  const c = sbCfg();
  const info = appleInfoHtml(c);
  return `<form class="sbset" data-f="sbSave">
    <label><span>Project URL</span><input name="url" inputmode="url" autocomplete="off" placeholder="https://xxxx.supabase.co" value="${esc(c.url || '')}"></label>
    <label><span>Publishable Key <small>또는 anon key</small></span><input name="key" autocomplete="off" placeholder="sb_publishable_… 또는 eyJ…" value="${esc(c.key || '')}"></label>
    <label><span>동기화 토큰 <small>선택 · sync_key</small></span><input name="token" autocomplete="off" placeholder="예: yujeong" value="${esc(c.token || '')}"></label>
    <div class="sbrow"><button type="submit" class="sb-save">저장</button><button type="button" class="sb-sync" data-a="sbSync">지금 불러오기</button></div>
    <p class="sbinfo">${info}</p>
    <p class="sbtip">아이폰 단축어가 매일 Supabase의 calendar_events 표로 일정을 보내면 여기서 불러와 캘린더에 제목·마스킹테이프로 표시해요. 입력한 값은 이 기기에만 저장돼요.</p>
  </form>${appleColorSettings()}`;
}
function appleColorSettings() {
  const names = appleCalNames().filter(n => !isHiddenCalSetting(n)); if (!names.length) return '';
  return `<div class="calcols"><span class="calcols-t">캘린더별 색상</span>${names.map(n => `<label class="calcol"><input type="color" data-i="calColor" data-d="${esc(n)}" value="${appleCalColor(n, names)}" aria-label="${esc(n)} 색상"><span>${esc(n)}</span></label>`).join('')}<p class="sbtip">단축어는 캘린더 색상 코드를 보내지 않아서 캘린더 이름별로 쓰고 있는 파스텔 색에 맞춰 두었어요. 원하는 색으로 바꿀 수 있어요.</p></div>`;
}
let appleSyncing = false, appleSyncP = null, lastAutoSync = 0;
// silent: 앱 열기·복귀 때 조용히 동기화. 로딩 표시·토스트 없이, 바뀐 게 있거나 상태가 ok가 아니었을 때만 저장·다시 그리기
async function appleSync(opts = {}) {
  const silent = !!(opts && opts.silent);
  const c = sbCfg();
  const base = sbBase(c.url), key = (c.key || '').trim(), tok = (c.token || '').trim();
  if (!/^https?:\/\//.test(base) || !key) {
    if (silent) return;
    c.lastStatus = 'error'; c.lastMsg = 'URL과 Key를 입력해 주세요'; sbSaveCfg(c); refresh(); toast('Project URL과 Key를 먼저 입력해 주세요'); return;
  }
  if (appleSyncing) { // 이미 불러오는 중이면 silent는 건너뛰고, 수동은 끝난 뒤 한 번 더 불러온다
    if (silent) return;
    try { await appleSyncP; } catch {}
  }
  if (silent) {
    const now = Date.now();
    if (appleSyncing || now - lastAutoSync < 30000) return;
  }
  lastAutoSync = Date.now();
  appleSyncing = true;
  appleSyncP = (async () => {
    if (!silent) { c.lastStatus = 'loading'; c.lastMsg = ''; sbSaveCfg(c); refresh(); }
    try {
      let q = `${base}/rest/v1/calendar_events?select=*&order=start_at.asc`;
      if (tok) q += `&sync_key=eq.${encodeURIComponent(tok)}`;
      const r = await fetch(q, { headers: sbHeaders(key) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const rows = await r.json();
      if (!Array.isArray(rows)) throw new Error('응답 형식이 올바르지 않아요');
      const prevStatus = c.lastStatus;
      const next = rows.filter(e => e && e.start_at).map(e => ({ id: String(e.id ?? uid()), title: String(e.title ?? ''), start_at: String(e.start_at), end_at: e.end_at ? String(e.end_at) : null, all_day: !!e.all_day, calendar_name: e.calendar_name ? String(e.calendar_name) : '', sync_key: e.sync_key ? String(e.sync_key) : '', updated_at: e.updated_at ? String(e.updated_at) : null }));
      if (silent) {
        const changed = JSON.stringify(next) !== JSON.stringify(S.appleEvents || []);
        c.lastAt = new Date().toISOString(); c.lastStatus = 'ok'; c.lastMsg = `${next.length}개 일정`;
        sbSaveCfg(c);
        const infoEl = $('#panel .sbinfo'); if (infoEl) infoEl.innerHTML = appleInfoHtml(c);
        if (changed || prevStatus !== 'ok') { S.appleEvents = next; await save(); refresh(); }
      } else {
        S.appleEvents = next;
        await save();
        c.lastAt = new Date().toISOString(); c.lastStatus = 'ok'; c.lastMsg = `${S.appleEvents.length}개 일정`;
        sbSaveCfg(c); refresh(); toast(`애플 캘린더 ${S.appleEvents.length}개 일정을 불러왔어요`);
      }
    } catch (err) {
      c.lastAt = new Date().toISOString(); c.lastStatus = 'error'; c.lastMsg = String((err && err.message) || '불러오지 못했어요');
      sbSaveCfg(c);
      const infoEl = $('#panel .sbinfo'); if (infoEl) infoEl.innerHTML = appleInfoHtml(c);
      if (!silent) { refresh(); toast('애플 캘린더를 불러오지 못했어요'); }
    }
  })();
  try { await appleSyncP; } finally { appleSyncing = false; appleSyncP = null; }
}
/* ---------- v37: 위젯용 할 일 스냅샷(todo_snapshot) · 단축어 지출(quick_expenses) ---------- */
const kstIso = ms => new Date(ms + KST_MS).toISOString().slice(0, 19) + '+09:00';
// Scriptable 투두 위젯이 읽는 오늘의 할 일 스냅샷. 안 끝난 일 먼저 → 끝난 일, 최대 8개.
function todoSnapshotPayload() {
  const dateK = kstKey(Date.now()), localK = key(new Date());
  const raw = (S.todos && (S.todos[dateK] || (localK !== dateK ? S.todos[localK] : null))) || [];
  const list = Array.isArray(raw) ? raw.filter(t => t && typeof t === 'object') : [];
  const done = list.filter(t => t.done).length;
  const items = list.map((t, i) => ({ t, i }))
    .sort((a, b) => (Number(!!a.t.done) - Number(!!b.t.done)) || (a.i - b.i))
    .slice(0, 8)
    .map(({ t }) => {
      const c = (S.todoCats && S.todoCats.length) ? tCatOf(t) : { tone: 0, name: '' };
      return { text: String(t.t ?? ''), done: !!t.done, color: TONES[c.tone] || TONES[0], cat: String(c.name || '') };
    });
  return { date: dateK, done, total: list.length, items, updatedAt: kstIso(Date.now()) };
}
const todoSnapSig = p => JSON.stringify([p.date, p.done, p.total, p.items]);
let todoPushT = 0, todoPushSig = '';
// v40: Supabase URL·Key가 유효할 때만 {base,key,tok}. 설정 전에 todoPushSig를 찍어 두면 나중에 키를 저장해도
// 시그니처가 같다는 이유로 첫 푸시가 영영 막혔다(입력 전 boot에서 sig가 박힘) → 설정 여부를 먼저 본다.
function todoPushCfg() {
  const c = sbCfg();
  const base = sbBase(c.url), key = (c.key || '').trim(), tok = (c.token || '').trim();
  return (/^https?:\/\//.test(base) && key) ? { base, key, tok } : null;
}
// 할 일·분류가 바뀐 것 같을 때만 1.2초 디바운스로 todo_snapshot(id='today')에 조용히 올린다. 설정 전이면 아무 일도 하지 않는다
function scheduleTodoPush(delay = 1200) {
  if (!todoPushCfg()) return; // v40: 설정 전에는 todoPushSig를 남기지 않는다 — 나중에 키를 저장하면 바로 첫 푸시가 나가게
  let sig = '';
  try { sig = todoSnapSig(todoSnapshotPayload()); } catch { return; }
  if (sig === todoPushSig) return;
  todoPushSig = sig;
  clearTimeout(todoPushT);
  todoPushT = setTimeout(todoPushNow, Math.max(0, delay));
}
async function todoPushNow() {
  clearTimeout(todoPushT); todoPushT = 0;
  const cfg = todoPushCfg();
  if (!cfg) return;
  const { base, key, tok } = cfg;
  const payload = todoSnapshotPayload();
  let sig = ''; try { sig = todoSnapSig(payload); } catch {}
  try {
    const h = sbHeaders(key);
    h['Content-Type'] = 'application/json';
    h.Prefer = 'resolution=merge-duplicates,return=minimal';
    const r = await fetch(`${base}/rest/v1/todo_snapshot?on_conflict=id`, {
      method: 'POST', headers: h,
      body: JSON.stringify({ id: 'today', sync_key: tok, date: payload.date, payload, updated_at: new Date().toISOString() })
    });
    if (r && r.ok === false) throw new Error(`HTTP ${r.status}`);
    if (sig) todoPushSig = sig;
  } catch { todoPushSig = ''; /* 위젯용 배경 전송 — 실패해도 화면에 알리지 않는다. v40: 서명을 비워 다음 저장·복귀 때 다시 시도 */ }
}
// quick_expenses 행 → 가계부(S.expenses) 레코드. 가계부가 실제로 쓰는 필드(memo·note·cat·pay)에 맞춰 넣는다
function qeToExpense(row) {
  const expCats = mCats().expense;
  const catRaw = row.category_id != null ? String(row.category_id) : '';
  const cat = expCats.some(c => c.id === catRaw) ? catRaw : (expCats.some(c => c.id === 'me1') ? 'me1' : ((expCats[0] || {}).id || ''));
  const assets = mAssets();
  const accRaw = row.account_id != null ? String(row.account_id) : '';
  const pay = assets.some(a => a.id === accRaw) ? accRaw : (assets.some(a => a.id === 'ma1') ? 'ma1' : ((assets[0] || {}).id || ''));
  const dRaw = String(row.date || '').slice(0, 10);
  return {
    id: 'qe:' + String(row.id), type: 'expense',
    amount: Math.max(0, Math.round(Number(row.amount) || 0)),
    memo: String(row.title || '').trim() || '지출',
    note: String(row.memo || ''),
    date: /^\d{4}-\d{2}-\d{2}$/.test(dRaw) ? dRaw : pTodayK(),
    cat, pay, fixedId: ''
  };
}
// 이미 가계부에 있거나(qe:<id>) 예전에 가져왔다가 앱에서 지운 항목(S.qeSeen)은 다시 넣지 않는다. 새로 넣은 개수를 돌려준다
function mergeQuickExpenses(rows) {
  if (!Array.isArray(rows)) return 0;
  if (!Array.isArray(S.expenses)) S.expenses = [];
  if (!Array.isArray(S.qeSeen)) S.qeSeen = [];
  let n = 0;
  for (const row of rows) {
    if (!row || row.id == null || String(row.id) === '') continue;
    const rawId = String(row.id), qid = 'qe:' + rawId;
    if (S.expenses.some(t => t && t.id === qid)) continue;
    if (S.qeSeen.indexOf(rawId) >= 0) continue;
    S.expenses.push(qeToExpense(row));
    S.qeSeen.push(rawId);
    n++;
  }
  if (S.qeSeen.length > 500) S.qeSeen = S.qeSeen.slice(-500);
  return n;
}
let qeSyncing = false, lastQeSync = 0;
// 뒷면 탭 단축어가 quick_expenses에 넣은 지출을 조용히 가져온다. appleSync와 같은 30초 쿨다운
async function quickExpenseSync() {
  const c = sbCfg();
  const base = sbBase(c.url), key = (c.key || '').trim();
  if (!/^https?:\/\//.test(base) || !key) return;
  const now = Date.now();
  if (qeSyncing || now - lastQeSync < 30000) return;
  lastQeSync = now; qeSyncing = true;
  try {
    const q = `${base}/rest/v1/quick_expenses?select=id,date,amount,title,category_id,memo,account_id&order=date.desc,created_at.desc&limit=200`;
    const r = await fetch(q, { headers: sbHeaders(key) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const rows = await r.json();
    const n = mergeQuickExpenses(rows);
    if (n > 0) { await save(); refresh(); toast(`단축어 지출 ${n}건을 가계부에 넣었어요`); }
  } catch { /* 조용히 무시 — 다음에 앱으로 돌아올 때 다시 시도 */ }
  finally { qeSyncing = false; }
}
let toastT = 0;
function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1800);
}

/* ---------- v43: 클라우드 텍스트 자동 백업(app_backup · id='latest' 1행만 덮어쓰기) ---------- */
// 사진·GIF·배경·글꼴 Blob(img:<id>·bg·font)은 IndexedDB에만 있고 state에는 없다 —
// state에서 data: URL·img: 키 같은 바이너리만 덜어낸 텍스트 전용 사본을 올려 용량을 작게 유지한다.
// 수동 exportBackup()은 사진·키 3개까지 전부 담는 기존 동작 그대로다.
const CLOUD_BK_ID = 'latest';
function cloudBackupCfg() {
  const c = sbCfg();
  const base = sbBase(c.url), key = (c.key || '').trim(), tok = (c.token || '').trim();
  return (/^https?:\/\//.test(base) && key) ? { base, key, tok } : null;
}
function textOnlyValue(v) {
  if (v == null) return v;
  if (typeof v === 'string') return /^data:/i.test(v) ? '' : v;
  if (Array.isArray(v)) return v.map(textOnlyValue);
  if (typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) {
      if (/^img:/.test(k)) continue; // img:<id> 바이너리 자리는 넣지 않는다
      o[k] = textOnlyValue(v[k]);
    }
    return o;
  }
  return v;
}
function cloudBackupPayload() { return { app: 'dot-diary', state: textOnlyValue(S) }; }
function cloudBackupSigOf() { try { return JSON.stringify(cloudBackupPayload()); } catch { return ''; } }
let cloudBkT = 0, cloudBackupSig = '', cloudPushing = false, lastCloudAuto = 0;
const CLOUD_DEBOUNCE_MS = 5000, CLOUD_AUTO_MS = 3 * 60 * 1000;
// 설정(URL·Key) 전에는 서명을 절대 남기지 않는다(v40 todoPushSig 교훈) — 저장 뒤 5초 디바운스로 한 번만 올린다
function scheduleCloudBackup(delay = CLOUD_DEBOUNCE_MS) {
  if (!cloudBackupCfg()) return;
  const sig = cloudBackupSigOf();
  if (!sig || sig === cloudBackupSig) return; // 이미 올라간 내용 그대로면 안 올림
  if (cloudBkT) clearTimeout(cloudBkT);
  cloudBkT = setTimeout(cloudBackupNow, Math.max(0, delay));
}
async function cloudBackupNow() {
  if (cloudBkT) { clearTimeout(cloudBkT); cloudBkT = 0; }
  const cfg = cloudBackupCfg();
  if (!cfg) return;
  if (cloudPushing) { cloudBkT = setTimeout(cloudBackupNow, 1500); return; } // 방금 올리는 중이면 조금 뒤 다시
  let sig = '', payload;
  try { payload = cloudBackupPayload(); sig = JSON.stringify(payload); } catch { return; }
  if (!sig || sig === cloudBackupSig) return; // 이미 최신 내용이 올라가 있음
  cloudPushing = true;
  try {
    const h = sbHeaders(cfg.key);
    h['Content-Type'] = 'application/json';
    h.Prefer = 'resolution=merge-duplicates,return=minimal';
    const r = await fetch(`${cfg.base}/rest/v1/app_backup?on_conflict=id`, {
      method: 'POST', headers: h,
      body: JSON.stringify({ id: CLOUD_BK_ID, sync_key: cfg.tok, payload, updated_at: new Date().toISOString() })
    });
    if (!r || r.ok !== true) throw new Error('HTTP ' + (r && r.status));
    cloudBackupSig = sig; // v43: 성공(r.ok) 확인 뒤에만 서명을 남긴다
  } catch { cloudBackupSig = ''; /* 배경 전송 — 실패해도 조용히 넘어가고, 서명을 비워 다음 저장·복귀 때 다시 시도 */ }
  finally { cloudPushing = false; }
}
// 앱 부팅·복귀 때 한 번: 바뀐 게 있으면 곧바로, 내용이 그대로면 몇 분에 한 번만 확인 겸 올린다
async function cloudAutoBackup() {
  if (!cloudBackupCfg() || cloudPushing) return;
  const sig = cloudBackupSigOf();
  if (!sig) return;
  const now = Date.now(), changed = sig !== cloudBackupSig;
  if (!changed && now - lastCloudAuto < CLOUD_AUTO_MS) return;
  if (changed && now - lastCloudAuto < 5000) return; // 연달아 복귀할 때 중복 전송 방지
  lastCloudAuto = now;
  if (changed) await cloudBackupNow();
}

/* ---------- 가계부(money) ---------- */
const MONEY_TABS = [['list', '내역'], ['cal', '달력'], ['stats', '통계'], ['fixed', '고정·구독']];
const MONEY_TYPES = { expense: '지출', income: '수입', transfer: '이체' };
const MONEY_TYPES_ORDER = ['income', 'expense', 'transfer'];
function moneyCatDefaults() {
  const mk = (p, arr) => arr.map((n, i) => ({ id: `${p}${i + 1}`, name: n }));
  return {
    expense: mk('me', ['식비', '통신/교통', '문화생활', '패션/미용', '생활용품', '건강', '교육', '경조사/회비', '부모님', '기타', '문구', '여행', '기부', '선물', '적금', '구독']),
    income: mk('mi', ['월급', '알바', '용돈', '부수입', '이월', '기타'])
  };
}
const assetDefaults = () => ['카드', '현금', '계좌', '페이'].map((n, i) => ({ id: `ma${i + 1}`, name: n }));
const mCats = () => (S.moneyCats ||= moneyCatDefaults());
const mCatList = type => (type === 'income' ? mCats().income : mCats().expense);
const mCat = (type, id) => { const l = mCatList(type); return l.find(c => c.id === id) || l.find(c => c.name === '기타') || l[l.length - 1] || { id: '', name: '' }; };
const mCatName = (type, id) => mCat(type, id).name;
const mAssets = () => (S.moneyAssets ||= assetDefaults());
const mAssetName = id => { const a = mAssets().find(x => x.id === id); return a ? a.name : (id || ''); };
const mTypeOf = t => (t === 'income' || t === 'transfer' ? t : 'expense');
const mTab = () => (S.ui && MONEY_TABS.some(([v]) => v === S.ui.moneyTab) ? S.ui.moneyTab : 'list');
const txsOn = k => (S.expenses || []).filter(t => t.date === k);
const txsIn = (y, m) => (S.expenses || []).filter(t => t.date && t.date.startsWith(`${y}-${pad(m + 1)}-`));
function mTotals(list) {
  let exp = 0, inc = 0;
  for (const t of list) { if (t.type === 'income') inc += t.amount; else if (t.type !== 'transfer') exp += t.amount; }
  return { exp, inc, net: inc - exp };
}
const monthTotals = (y, m) => mTotals(txsIn(y, m));
const shortWon = n => { if (n >= 1e8) return (n / 1e8).toFixed(1).replace(/\.0$/, '') + '억'; if (n >= 1e4) return (n / 1e4).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + '만'; return String(n); };
let moneyQ = '', moneyCat = 'all', moneyCalSel = '';
let mDraft = null, mPick = '', mPickEdit = false, fxDraft = null;
function mFiltered(list) {
  const q = moneyQ.trim().toLowerCase();
  return list.filter(t => {
    if (moneyCat !== 'all' && t.cat !== moneyCat) return false;
    if (!q) return true;
    return `${t.memo || ''} ${t.note || ''} ${t.type === 'transfer' ? '이체' : mCatName(t.type, t.cat)} ${mAssetName(t.pay)}`.toLowerCase().includes(q);
  });
}
function catRank(y, m, type = 'expense') {
  const map = new Map();
  for (const t of txsIn(y, m)) {
    if (mTypeOf(t.type) !== type) continue;
    const id = t.cat || mCat(type, '').id;
    map.set(id, (map.get(id) || 0) + t.amount);
  }
  return [...map.entries()].map(([id, amount]) => ({ id, name: mCatName(type, id), amount })).sort((a, b) => b.amount - a.amount);
}
/* 고정지출·구독 */
const fixedList = () => (S.fixed ||= []);
const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
function fixedOccDates(f, y, m) {
  const out = [], last = daysInMonth(y, m);
  const inRange = k => (!f.start || k >= f.start) && (!f.end || k <= f.end);
  if (f.cycle === 'weekly') {
    for (let d = 1; d <= last; d++) { const dt = new Date(y, m, d), k = key(dt); if (dt.getDay() === (f.day % 7) && inRange(k)) out.push(k); }
  } else if (f.cycle === 'yearly') {
    if ((f.month || 1) === m + 1) { const k = key(new Date(y, m, Math.min(Math.max(1, f.day || 1), last))); if (inRange(k)) out.push(k); }
  } else {
    const k = key(new Date(y, m, Math.min(Math.max(1, f.day || 1), last)));
    if (inRange(k)) out.push(k);
  }
  return out;
}
const fixedMonthTotal = (y, m) => fixedList().reduce((a, f) => a + (f.paused ? 0 : fixedOccDates(f, y, m).length * f.amount), 0);
function fixedDayMatch(f, d) {
  const k = key(d), last = daysInMonth(d.getFullYear(), d.getMonth());
  if (f.start && k < f.start) return false;
  if (f.end && k > f.end) return false;
  if (f.cycle === 'weekly') return d.getDay() === (f.day % 7);
  if (f.cycle === 'yearly') return d.getMonth() + 1 === (f.month || 1) && d.getDate() === Math.min(Math.max(1, f.day || 1), last);
  return d.getDate() === Math.min(Math.max(1, f.day || 1), last);
}
function fixedNextDate(f, from = new Date()) {
  const s = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (let i = 0; i < 400; i++) { const d = add(s, i); if (fixedDayMatch(f, d)) return d; }
  return null;
}
const dayDiff = (a, b) => Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(b.getFullYear(), b.getMonth(), b.getDate())) / 864e5);
const cycleText = f => f.cycle === 'weekly' ? `매주 ${DOW[f.day % 7]}요일` : f.cycle === 'yearly' ? `매년 ${f.month}월 ${f.day}일` : `매월 ${f.day}일`;
const isPostedYm = (f, ym) => !!(f.posted && f.posted[ym]);
function mPostFixed(ym) {
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1;
  let n = 0;
  for (const f of fixedList()) {
    if (f.paused) continue;
    f.posted ||= {};
    if (f.posted[ym]) continue;
    const dates = fixedOccDates(f, y, m);
    if (!dates.length) continue;
    for (const k of dates) S.expenses.push({ id: uid(), type: 'expense', amount: f.amount, memo: f.name, note: f.memo || '', date: k, cat: f.cat, pay: f.pay || '', fixedId: f.id });
    f.posted[ym] = true; n += dates.length;
  }
  if (!n) return toast('반영할 고정지출이 없어요');
  save(); render(); toast(`${n}건을 ${m + 1}월 내역에 반영했어요`);
}
/* 가계부 화면 조각 */
const mQuickForm = k => `<form class="expense mquick" data-f="expense" data-d="${k}"><input class="amt" name="amt" inputmode="numeric" placeholder="금액" required autocomplete="off"><input class="memo" name="memo" placeholder="내용 (예: 올리브영)" autocomplete="off"><button>추가</button></form>`;
const mAddDate = (y, m) => { const n = new Date(); return (n.getFullYear() === y && n.getMonth() === m) ? key(n) : key(new Date(y, m, 1)); };
function mTxRow(t) {
  const type = mTypeOf(t.type), cat = type === 'transfer' ? '이체' : mCatName(type, t.cat);
  const amt = (type === 'expense' ? '−' : type === 'income' ? '＋' : '') + won(t.amount);
  const badges = [t.type === 'transfer' ? '' : mAssetName(t.pay), t.fixedId ? '고정' : ''].filter(Boolean).map(b => `<span class="mtag">${esc(b)}</span>`).join('');
  return `<button class="mtx${type === 'transfer' ? ' transfer' : ''}" data-a="mEdit" data-v="${esc(t.id)}">
    <span class="mtx-main">
      <span class="mtx-l1"><span class="mcat">${esc(cat)}</span><b class="mtx-memo">${esc(t.memo || cat)}</b>${badges}</span>
      ${t.note ? `<span class="mtx-note">${esc(t.note)}</span>` : ''}
    </span>
    <span class="mtx-amt ${type}">${amt}</span>
  </button>`;
}
function mDayGroups(list) {
  const groups = new Map();
  for (const t of list) (groups.get(t.date) || groups.set(t.date, []).get(t.date)).push(t);
  const days = [...groups.keys()].sort().reverse();
  if (!days.length) return '';
  return days.map(k => {
    const d = date(k), ts = groups.get(k), tt = mTotals(ts);
    const sums = [tt.exp ? `<small class="mday-e">−${won(tt.exp)}</small>` : '', tt.inc ? `<small class="mday-i">＋${won(tt.inc)}</small>` : ''].join('');
    return `<div class="mday"><div class="mday-h"><b>${d.getDate()}일 <small>${DOW[d.getDay()]}요일</small></b><span class="mday-s">${sums}</span></div>${ts.map(mTxRow).join('')}</div>`;
  }).join('');
}
function mListHtml(y, m) {
  const list = mFiltered(txsIn(y, m).slice().sort((a, b) => b.date.localeCompare(a.date)));
  if (!list.length) return `<div class="mempty">${moneyQ || moneyCat !== 'all' ? '검색 결과가 없어요' : '이 달의 내역이 없어요.<br>아래 ＋ 내역 추가로 기록해 보세요'}</div>`;
  return mDayGroups(list);
}
function mListView(y, m) {
  const chips = [['all', '전체'], ...mCats().expense.map(c => [c.id, c.name]), ...mCats().income.map(c => [c.id, c.name])]
    .map(([id, name]) => `<button class="mchip${moneyCat === id ? ' on' : ''}" data-a="mCatF" data-v="${esc(id)}">${esc(name)}</button>`).join('');
  return `<div class="mtools"><input id="msearch" class="msearch" placeholder="내용 · 메모 · 분류 검색" value="${esc(moneyQ)}" autocomplete="off" aria-label="내역 검색"></div>
    <div class="mchips">${chips}</div>
    <div id="mlist" class="mlist">${mListHtml(y, m)}</div>
    <button class="madd" data-a="mAdd" data-d="${mAddDate(y, m)}">＋ 내역 추가</button>`;
}
function mCalView(y, m) {
  const first = new Date(y, m, 1), start = weekStart(first), last = daysInMonth(y, m);
  const weeks = Math.ceil(((first.getDay() + 6) % 7 + last) / 7);
  const tK = key(new Date()), ymPre = `${y}-${pad(m + 1)}-`;
  let sel = moneyCalSel;
  if (!sel || !sel.startsWith(ymPre)) sel = tK.startsWith(ymPre) ? tK : key(new Date(y, m, 1));
  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const d = add(start, i), k = key(d), inM = d.getMonth() === m, tt = mTotals(txsOn(k));
    cells += `<button class="mcel${inM ? '' : ' out'}${k === sel ? ' sel' : ''}${inM && k === tK ? ' today' : ''}" data-a="mCalDate" data-v="${k}" aria-label="${long(d)}"><span class="mcel-d">${d.getDate()}</span>${tt.exp ? `<small class="mcel-e">−${shortWon(tt.exp)}</small>` : ''}${tt.inc ? `<small class="mcel-i">＋${shortWon(tt.inc)}</small>` : ''}</button>`;
  }
  const dayList = txsOn(sel), d0 = date(sel);
  return `<div class="mcalbox"><div class="mcdow">${['월', '화', '수', '목', '금', '토', '일'].map(w => `<span>${w}</span>`).join('')}</div><div class="mcgrid">${cells}</div></div>
    <div class="mcalday"><div class="mcalday-h"><b>${long(d0)}</b><button class="madd-s" data-a="mAdd" data-d="${sel}">＋ 추가</button></div>${dayList.length ? dayList.map(mTxRow).join('') : '<div class="mempty sm">이 날의 내역이 없어요</div>'}</div>`;
}
function mStatsView(y, m) {
  const cur = monthTotals(y, m), pd = new Date(y, m - 1, 1), prev = monthTotals(pd.getFullYear(), pd.getMonth());
  const rank = catRank(y, m, 'expense'), total = cur.exp;
  const cols = ['#1E1E1E', '#6E6B64', '#a9a59b', '#cbb8ce', '#9db1da', '#cdf0a8', '#f4eca8', '#f29bd2', '#cddadb', '#dfd9c6'];
  const R = 40, C = 2 * Math.PI * R;
  let acc = 0;
  const segs = rank.map((s, i) => {
    const len = (total ? s.amount / total : 0) * C, draw = Math.max(0, len - Math.min(2, len / 3));
    const el = `<circle cx="56" cy="56" r="${R}" fill="none" stroke="${cols[i % cols.length]}" stroke-width="13" stroke-dasharray="${draw.toFixed(2)} ${(C - draw).toFixed(2)}" stroke-dashoffset="${(-acc * C).toFixed(2)}" transform="rotate(-90 56 56)"/>`;
    acc += total ? s.amount / total : 0; return el;
  }).join('');
  const donut = total ? `<div class="mdonut-wrap"><svg class="mdonut" viewBox="0 0 112 112" role="img" aria-label="분류별 지출 비중"><circle cx="56" cy="56" r="${R}" fill="none" stroke="#eceae3" stroke-width="13"/>${segs}</svg><div class="mdonut-c"><small>지출</small><b>${esc(shortWon(total))}</b></div></div>` : '';
  const cmp = (label, cv, pv) => {
    const diff = cv - pv, pct = pv ? Math.round(Math.abs(diff) / pv * 100) : null;
    const txt = !pv && !cv ? '지난달 기록 없음' : pct == null ? `지난달 0원 · ${diff >= 0 ? '＋' : '−'}${won(Math.abs(diff))}` : diff === 0 ? '지난달과 같아요' : `지난달 대비 ${diff > 0 ? '＋' : '−'}${pct}% (${diff > 0 ? '＋' : '−'}${won(Math.abs(diff))})`;
    return `<div class="mcmp-row"><span>${label}</span><b>${won(cv)}</b><small class="${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${txt}</small></div>`;
  };
  let mx = 0; const bars = [];
  for (let i = 5; i >= 0; i--) { const d = new Date(y, m - i, 1), t = monthTotals(d.getFullYear(), d.getMonth()).exp; mx = Math.max(mx, t); bars.push({ m: d.getMonth(), total: t, cur: i === 0 }); }
  const barHtml = bars.map(b => `<div class="mbarcol${b.cur ? ' cur' : ''}"><span class="mbarv">${b.total ? shortWon(b.total) : ''}</span><i style="height:${mx ? Math.max(3, Math.round(b.total / mx * 100)) : 3}%"></i><small>${b.m + 1}월</small></div>`).join('');
  const rankHtml = rank.length ? rank.map((s, i) => `<div class="mrank-row"><i style="background:${cols[i % cols.length]}"></i><span class="mrank-n">${esc(s.name)}</span><span class="mrank-b"><b style="width:${total ? Math.round(s.amount / total * 100) : 0}%"></b></span><span class="mrank-a">${won(s.amount)}<small>${total ? Math.round(s.amount / total * 100) : 0}%</small></span></div>`).join('') : '<div class="mempty sm">이 달의 지출이 없어요</div>';
  return `<div class="mstats">
    <section class="mstat-card"><h3>${m + 1}월 지출 비중</h3><div class="mdonut-row">${donut}${total ? '' : '<div class="mempty sm">지출 내역이 없어요</div>'}<div class="mstat-side">${cmp('지출', cur.exp, prev.exp)}${cmp('수입', cur.inc, prev.inc)}<div class="mcmp-row net"><span>순합계</span><b>${cur.net < 0 ? '−' : '＋'}${won(Math.abs(cur.net))}</b><small></small></div></div></div></section>
    <section class="mstat-card"><h3>분류별 순위</h3><div class="mranks">${rankHtml}</div></section>
    <section class="mstat-card"><h3>최근 6개월 지출</h3><div class="mbar6">${barHtml}</div></section>
  </div>`;
}
function mFixedView(y, m) {
  const ym = `${y}-${pad(m + 1)}`, all = fixedList().slice(), active = all.filter(f => !f.paused);
  const total = fixedMonthTotal(y, m);
  const need = active.filter(f => !isPostedYm(f, ym) && fixedOccDates(f, y, m).length).length;
  const nowM = new Date().getFullYear() === y && new Date().getMonth() === m;
  const items = all.map(f => ({ f, next: f.paused ? null : fixedNextDate(f) })).sort((a, b) => (a.f.paused - b.f.paused) || ((a.next ? a.next.getTime() : 9e15) - (b.next ? b.next.getTime() : 9e15)));
  const rows = items.map(({ f, next }) => {
    const dd = !f.paused && next ? dayDiff(next, new Date()) : null;
    return `<div class="mfix${f.paused ? ' paused' : ''}">
      <button class="mfix-main" data-a="mFixEdit" data-v="${esc(f.id)}"><span class="mfix-t"><b>${esc(f.name)}</b>${f.paused ? '<span class="mtag">일시정지</span>' : ''}</span><span class="mfix-s">${cycleText(f)} · ${esc(mCatName('expense', f.cat))}${f.pay ? ' · ' + esc(mAssetName(f.pay)) : ''}${f.memo ? ' · ' + esc(f.memo) : ''}</span></button>
      <div class="mfix-r"><b>${won(f.amount)}</b>${dd == null ? '' : `<span class="mfix-dd${dd <= 3 ? ' soon' : ''}">${dd === 0 ? '오늘' : 'D-' + dd}</span>`}</div>
      <div class="mfix-acts"><button data-a="mFixPause" data-v="${esc(f.id)}">${f.paused ? '다시 시작' : '일시정지'}</button><button data-a="mFixDel" data-v="${esc(f.id)}">삭제</button></div>
    </div>`;
  }).join('');
  return `<div class="mfix-head"><div><small>${nowM ? '이번 달' : `${m + 1}월`} 고정지출</small><b>${won(total)}</b><span>활성 ${active.length}개</span></div><button class="mfix-post" data-a="mPostFixed" data-v="${ym}"${need ? '' : ' disabled'}>${need ? `${nowM ? '이번 달' : `${m + 1}월`} 내역에 반영 (${need})` : (active.length ? '반영 완료' : '반영할 항목 없음')}</button></div>
    <div class="mfix-list">${rows || '<div class="mempty sm">등록된 고정지출·구독이 없어요.<br>＋ 고정지출 추가로 등록해 보세요</div>'}</div>
    <button class="madd" data-a="mFixAdd">＋ 고정지출·구독 추가</button>`;
}
function mSummary(y, m) {
  const t = monthTotals(y, m), budget = Math.max(0, +S.budget || 0);
  let b;
  if (budget) {
    const pct = Math.round(t.exp / budget * 100), over = t.exp > budget;
    b = `<button class="mbudget${over ? ' over' : ''}" data-a="mBudget"><div class="mbudget-t"><span>예산 ${won(budget)}</span><b>${pct}% 사용</b></div><div class="mbar"><i style="width:${Math.min(100, pct)}%"></i></div><div class="mbudget-s">${over ? `예산 초과 ${won(t.exp - budget)}` : `남은 금액 ${won(budget - t.exp)}`}</div></button>`;
  } else b = `<button class="mbudget set" data-a="mBudget">＋ 예산 설정</button>`;
  return `<section class="msum"><div class="msum-row"><div><small>지출</small><b>${won(t.exp)}</b></div><div><small>수입</small><b class="inc">${won(t.inc)}</b></div><div><small>순합계</small><b class="${t.net < 0 ? 'net-neg' : ''}">${t.net < 0 ? '−' : '＋'}${won(Math.abs(t.net))}</b></div></div>${b}</section>`;
}
const mTabsView = () => `<div class="mtabs" role="tablist">${MONEY_TABS.map(([v, l]) => { const on = mTab() === v; return `<button role="tab" aria-selected="${on}" class="${on ? 'on' : ''}" data-a="mTab" data-v="${v}">${l}</button>`; }).join('')}</div>`;
/* 가계부 입력·선택 시트 */
const MONEY_PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/></svg>';
const mPickTarget = () => (mPick === 'pay' || mPick === 'fpay') ? (mPick[0] === 'f' ? fxDraft : mDraft) : (mPick === 'fcat' ? fxDraft : mDraft);
const mPickIsPay = () => mPick === 'pay' || mPick === 'fpay';
const mPickIsFixed = () => mPick[0] === 'f';
const mPickCatType = () => (!mPickIsFixed() && mDraft && mDraft.type === 'income' ? 'income' : 'expense');
const mPickList = () => mPickIsPay() ? mAssets() : mCatList(mPickCatType());
function mPickPanel() {
  if (!mPick) return '';
  const isPay = mPickIsPay(), list = mPickList(), tgt = mPickTarget() || {};
  const cur = isPay ? (tgt.pay || '') : (tgt.cat || '');
  const titleTx = isPay ? '자산' : '분류';
  const body = mPickEdit
    ? `<div class="mpick-edit">${list.map((c, i) => `<div class="mp-row"><input value="${esc(c.name)}" data-me="${i}" aria-label="${titleTx} 이름" autocomplete="off"><button type="button" data-a="mPickUp" data-v="${i}" aria-label="위로"${i === 0 ? ' disabled' : ''}>↑</button><button type="button" data-a="mPickDown" data-v="${i}" aria-label="아래로"${i === list.length - 1 ? ' disabled' : ''}>↓</button><button type="button" class="mp-del" data-a="mPickDel" data-v="${i}" aria-label="삭제">삭제</button></div>`).join('')}<button type="button" class="mp-add" data-a="mPickAdd">＋ ${titleTx} 추가</button></div>`
    : `<div class="mpick-grid">${list.map(c => `<button type="button" class="mpick-cell${c.id === cur ? ' on' : ''}" data-a="mPickSel" data-v="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>`;
  return `<div class="mpick-back" data-a="mPickClose"></div><div class="mpick" role="dialog" aria-label="${titleTx} 선택"><div class="mpick-h"><b>${titleTx}</b><span>${mPickEdit ? '<button type="button" class="mpick-done" data-a="mPickEdit">완료</button>' : `<button type="button" class="mpick-pen" data-a="mPickEdit" aria-label="편집">${MONEY_PENCIL}</button>`}<button type="button" data-a="mPickClose" aria-label="닫기">×</button></span></div>${body}</div>`;
}
function mFormSheet() {
  if (!mDraft) return '';
  const d = mDraft, type = d.type, label = MONEY_TYPES[type];
  const seg = MONEY_TYPES_ORDER.map(v => `<button type="button" class="${type === v ? 'on' : ''}" data-a="mType" data-v="${v}">${MONEY_TYPES[v]}</button>`).join('');
  const payName = mAssetName(d.pay);
  return `<div class="msheet"><div class="msheet-top"><button type="button" class="msheet-back" data-a="close" aria-label="닫기">‹</button><b>${d.id ? label + ' 수정' : label}</b><button type="button" class="msheet-del" data-a="mTxDel" data-v="${esc(d.id)}"${d.id ? '' : ' hidden'}>삭제</button></div>
    <div class="mseg">${seg}</div>
    <form class="mform" data-f="mSave">
      <div class="mrow"><label for="mDate">날짜</label><input type="date" id="mDate" value="${esc(d.date)}"><button type="button" class="mrep${d.recur ? ' on' : ''}" data-a="mRecur">↻ 반복</button></div>
      ${d.recur ? `<div class="mrow mrow-recur"><label>반복</label><div class="mseg sm">${[['monthly', '매월'], ['weekly', '매주'], ['yearly', '매년']].map(([v, l]) => `<button type="button" class="${d.cycle === v ? 'on' : ''}" data-a="mCycle" data-v="${v}">${l}</button>`).join('')}</div></div><p class="mtip">저장하면 고정지출·구독에도 함께 등록돼요</p>` : ''}
      <div class="mrow"><label for="mAmt">금액</label><input id="mAmt" inputmode="numeric" autocomplete="off" placeholder="0" value="${d.amount ? d.amount.toLocaleString('ko-KR') : ''}"><span class="munit">원</span></div>
      ${type === 'transfer' ? '' : `<div class="mrow sel"><label>분류</label><button type="button" class="mrow-btn${d.cat ? '' : ' empty'}" data-a="mPickCat">${esc(mCatName(type, d.cat))}</button></div>`}
      <div class="mrow sel"><label>자산</label><button type="button" class="mrow-btn${d.pay ? '' : ' empty'}" data-a="mPickPay">${payName ? esc(payName) : '선택'}</button></div>
      <div class="mrow"><label for="mMemo">내용</label><input id="mMemo" placeholder="${type === 'income' ? '예: 12월 월급' : '예: 올리브영'}" value="${esc(d.memo)}" autocomplete="off"></div>
      <div class="mrow"><label for="mNote">메모</label><input id="mNote" placeholder="예: 마스카라, 쿠션" value="${esc(d.note)}" autocomplete="off"></div>
      <button type="submit" class="msave">${d.id ? '저장' : (d.recur ? '저장하고 고정지출 등록' : '추가')}</button>
    </form>${mPickPanel()}</div>`;
}
function fxDayInput() {
  const d = fxDraft;
  if (d.cycle === 'weekly') return `<div class="mseg sm fxwd">${[1, 2, 3, 4, 5, 6, 0].map(v => `<button type="button" class="${d.day === v ? 'on' : ''}" data-a="fxDay" data-v="${v}">${DOW[v]}</button>`).join('')}</div>`;
  if (d.cycle === 'yearly') return `<input id="fxMonth" type="number" min="1" max="12" inputmode="numeric" value="${d.month}" aria-label="월"><span class="munit">월</span><input id="fxDay" type="number" min="1" max="31" inputmode="numeric" value="${d.day}" aria-label="일"><span class="munit">일</span>`;
  return `<input id="fxDay" type="number" min="1" max="31" inputmode="numeric" value="${d.day}" aria-label="결제일"><span class="munit">일</span>`;
}
function fxFormSheet() {
  if (!fxDraft) return '';
  const d = fxDraft;
  return `${title(d.id ? '고정지출 수정' : '고정지출·구독 추가', '<button data-a="close">닫기</button>')}
  <div class="msheet msheet-plain"><form class="mform" data-f="mFixSave">
    <div class="mrow"><label for="fxName">항목명</label><input id="fxName" placeholder="예: 넷플릭스" value="${esc(d.name)}" autocomplete="off"></div>
    <div class="mrow"><label for="fxAmt">금액</label><input id="fxAmt" inputmode="numeric" autocomplete="off" placeholder="0" value="${d.amount ? d.amount.toLocaleString('ko-KR') : ''}"><span class="munit">원</span></div>
    <div class="mrow"><label>주기</label><div class="mseg sm">${[['monthly', '매월'], ['weekly', '매주'], ['yearly', '매년']].map(([v, l]) => `<button type="button" class="${d.cycle === v ? 'on' : ''}" data-a="fxCycle" data-v="${v}">${l}</button>`).join('')}</div></div>
    <div class="mrow"><label>결제일</label>${fxDayInput()}</div>
    <div class="mrow sel"><label>분류</label><button type="button" class="mrow-btn" data-a="fxPickCat">${esc(mCatName('expense', d.cat))}</button></div>
    <div class="mrow sel"><label>자산</label><button type="button" class="mrow-btn${d.pay ? '' : ' empty'}" data-a="fxPickPay">${d.pay ? esc(mAssetName(d.pay)) : '선택'}</button></div>
    <div class="mrow"><label for="fxMemo">메모</label><input id="fxMemo" placeholder="예: 갱신 3/1 · 해지 예정" value="${esc(d.memo)}" autocomplete="off"></div>
    <button type="submit" class="msave">${d.id ? '저장' : '추가'}</button>
  </form>${mPickPanel()}</div>`;
}
const repaintPanel = () => { if (sheet && !$('#sheet').hidden) $('#panel').innerHTML = sheet(); };

const diaryBox = k => `<textarea class="diary" data-i="diary" data-d="${k}" placeholder="오늘은…">${esc(S.diary[k])}</textarea>`;
const long = d => `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;

/* ---------- 프로젝트(project) 엔진 ---------- */
const P_STATUS = {todo: '미진행', doing: '진행중', done: '완료'};
const P_STATUS_KEYS = ['todo', 'doing', 'done'];
const P_MODES = [['check', '체크리스트'], ['metric', '수치·금액'], ['note', '자유 메모']];
const P_EMOJI_FALLBACK = ['🎯', '🌱', '📌', '✨', '🚀', '🧩'];
const pAll = () => (Array.isArray(S.projects) ? S.projects : (S.projects = []));
const pFind = id => pAll().find(x => x && x.id === id) || null;
const pStatus = p => (p && (p.status === 'doing' || p.status === 'done')) ? p.status : 'todo';
const pMode = p => (p && (p.mode === 'metric' || p.mode === 'note')) ? p.mode : 'check';
const pSteps = p => (p && Array.isArray(p.steps) ? p.steps : []);
const pLogs = p => (p && Array.isArray(p.logs) ? p.logs : []);
const pMetric = p => (p && p.metric && typeof p.metric === 'object') ? p.metric : {startVal:null, current:0, target:0, unit:''};
const pEmoji = (p, i = 0) => (p && p.emoji) || guessProjectEmoji(p && p.title, i);
const pIsDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const pTodayK = () => kstKey(Date.now()); // D-day·기록 날짜는 KST 기준
const mdot = k => `${+String(k).slice(5, 7)}.${String(k).slice(8, 10)}`;
const pHasStart = m => m && m.startVal != null && m.startVal !== '' && Number.isFinite(+m.startVal);
const pStepStat = p => { const st = pSteps(p); return {done: st.filter(s => s && s.done).length, total: st.length}; };
function guessProjectEmoji(title, i = 0) {
  const n = String(title || '');
  if (/토익|토플|아이엘츠|영어|시험|자격증|공부|모의고사|단어|독서|책|수능|오픽/.test(n)) return '📚';
  if (/다이어트|운동|헬스|체중|몸무게|감량|러닝|마라톤|근력|kg/i.test(n)) return '🏃';
  if (/저축|모으|적금|예금|돈|만원|재테크|주식|펀드|경제/.test(n)) return '💰';
  if (/여행|트립|유럽|제주/.test(n)) return '✈️';
  if (/아이패드|맥북|노트북|컴퓨터|구매|쇼핑/.test(n)) return '🛍️';
  if (/집|이사|인테리어|정리/.test(n)) return '🏠';
  if (/요리|레시피|베이킹/.test(n)) return '🍳';
  return P_EMOJI_FALLBACK[Math.abs(i) % P_EMOJI_FALLBACK.length];
}
/* 숫자 입력: 쉼표·공백·'원' 허용, '5만'·'1.5억' 같은 축약도 허용. 숫자가 아니면 null */
function pParseNum(v) {
  const t = String(v ?? '').replace(/[,\s]/g, '').replace(/원$/, '');
  if (!t) return null;
  let mult = 1, body = t;
  const mm = t.match(/^(-?\d+(?:\.\d+)?)(만|억)$/);
  if (mm) { body = mm[1]; mult = mm[2] === '억' ? 1e8 : 1e4; }
  if (!/^-?\d+(?:\.\d+)?$/.test(body)) return null;
  const n = Number(body) * mult;
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}
const pRound = n => Math.round((+n || 0) * 100) / 100;
/* 카드에 짧게 보여줄 숫자: 450000 → 45만, 1300000 → 130만, 58.5 → 58.5 */
function pNumFmt(n) {
  const v = Math.round((+n || 0) * 100) / 100, a = Math.abs(v);
  if (a >= 1e8) return (v / 1e8).toFixed(1).replace(/\.0$/, '') + '억';
  if (a >= 1e4) return (v / 1e4).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + '만';
  const neg = v < 0, abs = Math.abs(v);
  const s = Number.isInteger(abs) ? String(abs) : String(abs).replace(/0+$/, '');
  const [ip, fp] = s.split('.');
  return (neg ? '-' : '') + ip.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fp ? '.' + fp : '');
}
/* end 날짜와 KST 오늘 차이: D-N / D-DAY / D+N (end 없으면 null) */
function pDday(p, todayK = pTodayK()) {
  const end = p && pIsDate(p.end) ? p.end : '';
  if (!end) return null;
  const diff = calDayDiff(end, todayK);
  if (diff > 0) return {diff, cls: 'd-left', label: `D-${diff}`};
  if (diff === 0) return {diff, cls: 'd-day', label: 'D-DAY'};
  return {diff, cls: 'd-over', label: `D+${-diff}`};
}
/* 달성률: 체크리스트는 done/total, 수치·금액은 시작값(없으면 0)에서 목표까지의 이동 비율.
   늘어나는 목표(0→130만)와 줄어드는 목표(62→52kg, 0→-10kg) 모두 같은 식으로 계산한다. */
function pPct(p) {
  const mode = pMode(p);
  if (mode === 'check') { const s = pStepStat(p); return s.total ? Math.round(s.done / s.total * 100) : 0; }
  if (mode === 'metric') {
    const m = pMetric(p), cur = +m.current || 0, tgt = +m.target || 0;
    const st = pHasStart(m) ? +m.startVal : 0, den = tgt - st;
    if (!den) return 0;
    return Math.max(0, Math.min(100, Math.round((cur - st) / den * 100)));
  }
  return 0;
}
function pReadout(p) {
  const mode = pMode(p);
  if (mode === 'check') { const s = pStepStat(p); return `${s.done}/${s.total} · ${pPct(p)}%`; }
  if (mode === 'metric') {
    const m = pMetric(p), unit = m.unit || '';
    const cur = pNumFmt(m.current), tgt = pNumFmt(m.target) + unit;
    return pHasStart(m) ? `${pNumFmt(m.startVal)} → ${cur} / ${tgt} · ${pPct(p)}%` : `${cur} / ${tgt} · ${pPct(p)}%`;
  }
  const lg = pLogs(p).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  if (lg) return `${mdot(lg.date)} · ${lg.text}`;
  return p.note ? p.note : '자유 메모';
}
/* 자동 정렬: 진행중 → 미진행 → 완료. 진행중·미진행은 마감이 가까운 순(마감 없는 항목은 뒤), 그다음 최신. 완료는 최근 완료 순. */
function projectSorted(list) {
  const rank = s => (s === 'doing' ? 0 : s === 'todo' ? 1 : 2);
  return (Array.isArray(list) ? list : pAll()).slice().sort((a, b) => {
    const stA = pStatus(a), stB = pStatus(b), ra = rank(stA), rb = rank(stB);
    if (ra !== rb) return ra - rb;
    if (stA === 'done') return ((+b.completedAt || 0) - (+a.completedAt || 0)) || ((+b.createdAt || 0) - (+a.createdAt || 0));
    const ae = pIsDate(a.end) ? a.end : '', be = pIsDate(b.end) ? b.end : '';
    if (ae && be && ae !== be) return ae < be ? -1 : 1;
    if (!!ae !== !!be) return ae ? -1 : 1;
    return (+b.createdAt || 0) - (+a.createdAt || 0);
  });
}
function pSetStatus(p, st) {
  if (!p) return;
  p.status = P_STATUS_KEYS.includes(st) ? st : 'todo';
  if (p.status === 'done') { if (!p.completedAt) p.completedAt = Date.now(); }
  else p.completedAt = null;
}

/* 홈 가로 스와이프 행: to do | habit | project(반 폭 3칸, 2칸이 보이는 뷰포트) */
function pMiniRow(p, todayK) {
  const mode = pMode(p), d = pDday(p, todayK), pct = pPct(p);
  const sub = mode === 'note'
    ? `<small class="pmini-note">${esc(p.note || (pLogs(p)[0] ? pLogs(p)[0].text : '자유 메모'))}</small>`
    : `<span class="mbar pminibar"><i style="width:${pct}%"></i></span>`;
  return `<button type="button" class="pmini" data-a="projOpen" data-v="${esc(p.id)}" aria-label="${esc(p.title)} 상세 열기">
    <span class="hemo">${esc(pEmoji(p))}</span>
    <span class="grow"><span class="pmini-l1"><b>${esc(p.title)}</b>${d ? `<em class="pdday ${d.cls}">${d.label}</em>` : ''}</span>${sub}</span>
  </button>`;
}
function projectHomeSec() {
  const todayK = pTodayK(), active = projectSorted(pAll()).filter(p => pStatus(p) !== 'done');
  const doing = active.filter(p => pStatus(p) === 'doing').length, top = active.slice(0, 3);
  return `<section class="sec hcol">${head('project', active.length ? `<b>${doing}</b>/${active.length}` : '', 'project')}
    <div class="hbody">${top.map(p => pMiniRow(p, todayK)).join('') || '<div class="pempty-row">＋ 프로젝트를 추가해 보세요</div>'}
    <button type="button" class="pminadd" data-a="projNew">＋ 프로젝트</button></div></section>`;
}
function pCard(p, todayK) {
  const st = pStatus(p), mode = pMode(p), d = pDday(p, todayK), pct = pPct(p), read = pReadout(p);
  return `<article class="pcard${st === 'doing' ? ' pdoing' : ''}${st === 'done' ? ' pdone' : ''}">
    <button type="button" class="pcopen" data-a="projOpen" data-v="${esc(p.id)}" aria-label="${esc(p.title)} 상세 열기"></button>
    <div class="pcin">
      <div class="pctop">
        <span class="pcemo">${esc(pEmoji(p))}</span>
        <b class="pctitle">${st === 'done' ? '<i class="pctick" aria-hidden="true">✓</i>' : ''}${esc(p.title)}</b>
        <button type="button" class="ppill ${st}" data-a="projCycle" data-v="${esc(p.id)}" aria-label="상태 ${P_STATUS[st]} · 눌러서 바꾸기">${P_STATUS[st]}</button>
        ${d ? `<span class="pdday ${d.cls}">${d.label}</span>` : ''}
      </div>
      <div class="pcbot${mode === 'note' ? ' only' : ''}">${mode !== 'note' ? `<div class="mbar pcbar"><i style="width:${pct}%"></i></div>` : ''}<span class="pcread">${esc(read)}</span></div>
    </div>
  </article>`;
}

/* 프로젝트 상세 시트 */
function pStepHtml(p, s) {
  const open = projStepOpen === s.id;
  return `<div class="pstep${s.done ? ' on' : ''}">
    <button type="button" class="pscheck${s.done ? ' on' : ''}" data-a="projStepToggle" data-p="${esc(p.id)}" data-v="${esc(s.id)}" aria-label="${esc(s.text)} ${s.done ? '완료 취소' : '완료'}">✓</button>
    <button type="button" class="pstext" data-a="projStepOpen" data-p="${esc(p.id)}" data-v="${esc(s.id)}"><span>${esc(s.text)}</span>${s.memo ? `<small>${esc(s.memo)}</small>` : ''}</button>
    ${open ? `<form class="pstepedit" data-f="projStepEdit" data-p="${esc(p.id)}" data-v="${esc(s.id)}">
      <input name="text" value="${esc(s.text)}" placeholder="할 일" aria-label="단계 이름" autocomplete="off" required>
      <input name="memo" id="pstepMemoInput" value="${esc(s.memo || '')}" placeholder="간단 메모 (예: 640점 나옴!)" aria-label="단계 메모" autocomplete="off" enterkeyhint="done">
      <button type="submit" class="pgo">저장</button>
      <button type="button" class="pstepdelb" data-a="projStepDel" data-p="${esc(p.id)}" data-v="${esc(s.id)}" aria-label="${esc(s.text)} 단계 삭제">단계 삭제</button>
    </form>` : ''}
  </div>`;
}
function projDetailSheet(id) {
  const p = pFind(id); if (!p) return '';
  const st = pStatus(p), mode = pMode(p), d = pDday(p), pct = pPct(p), todayK = pTodayK();
  const m = pMetric(p), unit = m.unit || '', steps = pSteps(p), sd = pStepStat(p).done;
  const logs = pLogs(p).map((l, i) => ({l, i})).sort((a, b) => String(b.l.date).localeCompare(String(a.l.date)) || (a.i - b.i)).slice(0, 50).map(x => x.l);
  const sub = [mode === 'note' ? '자유 메모' : mode === 'metric' ? (pHasStart(m) ? `${pNumFmt(m.startVal)} → ${pNumFmt(m.target)}${unit}` : `목표 ${pNumFmt(m.target)}${unit}`) : '체크리스트', p.start ? `${mdot(p.start)} 시작` : '', p.end ? `${mdot(p.end)} 마감` : '', d ? d.label : ''].filter(Boolean).join(' · ');
  let body = '';
  if (mode === 'check') {
    body += `<div class="pprog"><div class="pprog-t"><b>${sd}<span>/${steps.length}</span></b><em>${pct}%</em></div><div class="mbar ppbar"><i style="width:${pct}%"></i></div></div>
      <div class="psec-t">체크리스트 <small>${sd}/${steps.length}</small></div>
      <div class="psteps">${steps.length ? steps.map(s => pStepHtml(p, s)).join('') : '<div class="ptempty">아직 단계가 없어요. 아래에서 첫 단계를 추가해 보세요.</div>'}</div>
      <form class="paddstep" data-f="projStepAdd" data-p="${esc(p.id)}"><input name="text" id="pstepAddInput" placeholder="+ 단계 추가 (예: 모의고사 1회)" autocomplete="off" enterkeyhint="done" required><button type="submit">추가</button></form>`;
  } else if (mode === 'metric') {
    body += `<div class="pprog"><div class="pprog-t"><b>${pNumFmt(m.current)}<span>${esc(unit)}</span></b><em>${pct}%</em></div>
        <small class="pprog-s">목표 ${pNumFmt(m.target)}${esc(unit)}${pHasStart(m) ? ` · 시작 ${pNumFmt(m.startVal)}${esc(unit)}` : ''}</small>
        <div class="mbar ppbar"><i style="width:${pct}%"></i></div></div>
      <div class="psec-t">빠른 기록 <small>${projQuickAdd ? '더하기' : '현재값 입력'}</small></div>
      <div class="pquickwrap">
        <div class="pseg"><button type="button" class="${projQuickAdd ? 'on' : ''}" data-a="projQuickMode" data-v="add">＋ 더하기</button><button type="button" class="${projQuickAdd ? '' : 'on'}" data-a="projQuickMode" data-v="set">값 입력</button></div>
        <form class="pquick pmetricquick" data-f="projQuick" data-p="${esc(p.id)}" data-k="${projQuickAdd ? 'add' : 'set'}">
          <input name="val" inputmode="decimal" placeholder="${projQuickAdd ? `더할 값${unit ? ' (' + esc(unit) + ')' : ''}` : `현재값${unit ? ' (' + esc(unit) + ')' : ''}`}" autocomplete="off" required aria-label="${projQuickAdd ? '더할 값' : '현재값'}">
          <input name="memo" placeholder="간단 메모 (예: 알바비에서 뗌, 공복 몸무게)" autocomplete="off" enterkeyhint="done" aria-label="간단 메모">
          <button type="submit" class="pgo">기록</button>
        </form>
      </div>`;
  }
  if (p.note) body += `<div class="pnote">${esc(p.note)}</div>`;
  const logForm = `<div class="psec-t">한 일 기록 <small>한 일 + 간단 메모</small></div>
    <form class="pquick plog" data-f="projLog" data-p="${esc(p.id)}">
      <input type="date" name="date" value="${todayK}" aria-label="기록 날짜">
      <input name="text" placeholder="한 일 + 간단 메모 (예: 모의고사 640점)" autocomplete="off" enterkeyhint="done" required aria-label="한 일과 간단 메모">
      <button type="submit" class="pgo">추가</button>
    </form>`;
  const logsHtml = `<div class="psec-t">기록 <small>${logs.length}</small></div>
    ${logs.length ? `<div class="plogs">${logs.map(l => { const lo = projLogOpen === l.id; return `<div class="plogitem${lo ? ' open' : ''}"><button type="button" class="plogrow" data-a="projLogOpen" data-p="${esc(p.id)}" data-v="${esc(l.id)}" aria-label="${esc(l.text)} 기록 자세히"><b>${mdot(l.date)}</b><span>${esc(l.text)}</span></button>${lo ? `<div class="plogacts"><button type="button" class="plogdelb" data-a="projLogDel" data-p="${esc(p.id)}" data-v="${esc(l.id)}">이 기록 삭제</button></div>` : ''}</div>`; }).join('')}</div>` : '<div class="ptempty sm" style="padding-inline:var(--pad)">아직 기록이 없어요.</div>'}`;
  return `<div class="phead"><span class="pemo">${esc(pEmoji(p))}</span><div class="phead-t"><b>${esc(p.title)}</b><small>${esc(sub)}</small></div><button type="button" data-a="close">닫기</button></div>
    <div class="pseg3">${P_STATUS_KEYS.map(k => `<button type="button" class="${st === k ? 'on' : ''}" data-a="projStatus" data-v="${k}" data-p="${esc(p.id)}">${P_STATUS[k]}</button>`).join('')}</div>
    ${body}${logForm}${logsHtml}
    <div class="pfoot"><button type="button" class="pedit" data-a="projEdit" data-v="${esc(p.id)}">수정</button><button type="button" class="pdel" data-a="projDel" data-v="${esc(p.id)}">삭제</button></div>`;
}

/* 프로젝트 추가·수정 모달 */
function projFormSheet(id) {
  const p = id ? pFind(id) : null;
  if (id && !p) return '';
  const st = p ? pStatus(p) : 'todo', md = p ? pMode(p) : 'check', mt = p ? pMetric(p) : {startVal: null, current: 0, target: 0, unit: ''};
  return `${title(p ? '프로젝트 수정' : '새 프로젝트', '<button data-a="close">닫기</button>')}
  <form class="hform pform" data-f="projSave" data-id="${p ? esc(p.id) : ''}">
    <label class="hfemoji-top">
      <span class="hfemo-lbl">이모지</span>
      <input name="emoji" class="hfemo" value="${esc(p ? p.emoji || '' : '')}" inputmode="text" enterkeyhint="done" placeholder="🎯" aria-label="이모지 직접 입력" autocomplete="off" autocapitalize="off" spellcheck="false">
      <span class="hfemo-tip">눌러서 키보드에서 이모지 입력</span>
    </label>
    <input name="title" class="hfin" placeholder="프로젝트 이름 (예: 토익 700점)" value="${esc(p ? p.title : '')}" required autocomplete="off">
    <div class="hfrow"><span class="hfl">상태</span><span class="pseg-r">${P_STATUS_KEYS.map(k => `<label><input type="radio" name="status" value="${k}"${st === k ? ' checked' : ''}><span>${P_STATUS[k]}</span></label>`).join('')}</span></div>
    <div class="hfrow"><span class="hfl">기간</span><input type="date" name="start" class="hfd" value="${esc(p ? p.start || '' : '')}" aria-label="시작일 (선택)"><span class="hff">–</span><input type="date" name="end" class="hfd" value="${esc(p ? p.end || '' : '')}" aria-label="마감일 (선택)"></div>
    <div class="hfrow"><span class="hfl">방식</span><span class="pseg-r">${P_MODES.map(([k, l]) => `<label><input type="radio" name="mode" value="${k}"${md === k ? ' checked' : ''}><span>${l}</span></label>`).join('')}</span></div>
    <div class="pmodebox" data-for-mode="check"${md === 'check' ? '' : ' hidden'}><p class="ptip">세부 단계는 저장한 뒤 상세 화면에서 추가하고 체크할 수 있어요.</p></div>
    <div class="pmodebox" data-for-mode="metric"${md === 'metric' ? '' : ' hidden'}>
      <div class="hfrow"><span class="hfl">시작값</span><input name="startVal" class="hft" inputmode="decimal" placeholder="선택" value="${mt.startVal != null && mt.startVal !== '' ? esc(String(mt.startVal)) : ''}" aria-label="시작값 (선택)"><span class="hfl">현재값</span><input name="current" class="hft" inputmode="decimal" value="${p ? esc(String(mt.current ?? '')) : ''}" aria-label="현재값"><span class="hfl">목표값</span><input name="target" class="hft" inputmode="decimal" value="${p && mt.target ? esc(String(mt.target)) : ''}" aria-label="목표값"></div>
      <div class="hfrow"><span class="hfl">단위</span><input name="unit" class="hfu" placeholder="원 · kg · 회" value="${esc(mt.unit || '')}" aria-label="단위"></div>
      <p class="ptip">예: 0 → 130만원 모으기 · 62 → 52kg 줄이기 · 0 → -10kg</p>
    </div>
    <input name="note" class="hfin" placeholder="짧은 메모 (선택)" value="${esc(p ? p.note || '' : '')}" autocomplete="off">
    <button class="hfok" type="submit">${p ? '저장' : '추가'}</button>
    ${p ? `<button type="button" class="pdel" data-a="projDel" data-v="${esc(p.id)}">이 프로젝트 삭제</button>` : ''}
  </form>`;
}
/* 홈 스와이프 행은 점 표시 없이 그대로 스와이프·스냅된다(프로젝트 칸은 손가락으로 밀면 나온다) */

/* ---------- 화면 ---------- */
const views = {
  home() {
    const now = new Date(), k = key(now), list = S.todos[k] || [];
    const hl = S.habits.filter(h => !h.archived), due = hl.filter(h => scheduled(h, now)).length, hdone = hl.filter(h => (((h.marks || {})[k]) || 0) === 1).length;
    return `<section class="sec compact">${head(`${EN[now.getMonth()]}' ${now.getFullYear()}`, '2 weeks', 'month')}${calendar(weekStart(now), 2, null, 2)}</section>
    <div class="home-gap" id="hgap" aria-hidden="true"></div>
    <div class="hswipe" id="hswipe">
      <section class="sec hcol">${head('to do', `<b>${list.filter(t => t.done).length}</b> / ${list.length}`, 'todo')}<div class="hbody">${todos(k, false)}</div></section>
      <section class="sec hcol">${head('habit', hl.length ? `<b>${hdone}</b> / ${due}` : '', 'habit')}<div class="hbody">${habitsSmall(k)}</div></section>
      ${projectHomeSec()}
    </div>
    <section class="sec hdiary">${head('diary', long(now), 'diary')}${diaryBox(k)}</section>
    <section class="sec hmoney">${head('money', `<b>${won(monthTotals(now.getFullYear(), now.getMonth()).exp)}</b>`, 'money')}<div class="hmlist">${txsOn(k).map(mTxRow).join('')}</div>${mQuickForm(k)}</section>`;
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
    return topbar(`${pad(d.getMonth() + 1)}.${pad(d.getDate())}`, `${DOW[d.getDay()]}요일 · ${d.getFullYear()}${holidayTag(k)}`) + appleBlock(k, false) + `<section class="sec daypage"><textarea class="diary full" data-i="diary" data-d="${k}" placeholder="오늘은…" aria-label="${long(d)} 일기">${esc(S.diary[k])}</textarea></section>`;
  },
  month() {
    const y = cursor.getFullYear(), m = cursor.getMonth(), first = new Date(y, m, 1);
    const weeks = Math.ceil(((first.getDay() + 6) % 7 + new Date(y, m + 1, 0).getDate()) / 7);
    const cnt = Object.keys(S.diary).filter(k => k.startsWith(`${y}-${pad(m + 1)}-`) && S.diary[k]).length;
    return topbar(`${EN[m]}' ${y}`, cnt ? `${cnt}일 기록` : '') + `<section class="sec full">${calendar(weekStart(first), weeks, m, weeks > 5 ? 3 : 4)}</section>`;
  },
  todo() {
    const k = key(cursor);
    const list = S.todos[k] || [];
    const arch = S.todoCats.filter(c => c.archived === true);
    const vis = S.todoCats.filter(c => c.archived !== true || list.some(t => catOf(t) === c.id));
    const archHtml = arch.length ? `<button type="button" class="tarch" data-a="tArchToggle" aria-expanded="${tArchOpen}"><span>보관된 카테고리 ${arch.length}</span><i>${tArchOpen ? '접기 ▴' : '펼치기 ▾'}</i></button>`
      + (tArchOpen ? `<div class="tarchlist">${arch.map(c => `<div class="tarch-row"><i style="background:${TONES[c.tone] || TONES[0]}"></i><span class="grow">${esc(c.name)}</span><button type="button" class="tarch-btn" data-a="tCatUnarchive" data-v="${esc(c.id)}">보관 해제</button></div>`).join('')}</div>` : '') : '';
    return tStrip()
      + `<div class="tcats">${vis.map(c => todoCatHtml(c, k)).join('')}${vis.length ? '' : '<div class="tempty-row">이 날짜에 보여 줄 카테고리가 없어요</div>'}</div>
        <button class="tcatAdd" data-a="tCatAdd">＋ 새 카테고리</button>${archHtml}`;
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
    return topbar('habit', sub)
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
  project() {
    const all = pAll(), todayK = pTodayK(), sorted = projectSorted(all);
    const doing = all.filter(p => pStatus(p) === 'doing').length, done = all.filter(p => pStatus(p) === 'done').length;
    const f = ['all', 'doing', 'todo', 'done'].includes(projFilter) ? projFilter : 'all';
    const act = sorted.filter(p => pStatus(p) !== 'done' && (f === 'all' || pStatus(p) === f));
    const fin = sorted.filter(p => pStatus(p) === 'done' && (f === 'all' || f === 'done'));
    const chips = [['all', '전체'], ['doing', '진행중'], ['todo', '미진행'], ['done', '완료']];
    const doneShown = projDoneOpen || f === 'done';
    let body = '';
    if (f !== 'done') body += act.map(p => pCard(p, todayK)).join('');
    if (fin.length) {
      body += `<button type="button" class="pdone-div" data-a="projDoneToggle" aria-expanded="${doneShown}"><span>✓ 완료됨 ${fin.length}</span><i>${doneShown ? '접기 ▴' : '펼치기 ▾'}</i></button>`;
      if (doneShown) body += fin.map(p => pCard(p, todayK)).join('');
    }
    if (!all.length) body = '<div class="pempty">아직 프로젝트가 없어요.<br>토익 점수, 다이어트, 모으기처럼<br>이루고 싶은 걸 하나 적어 보세요 🌱</div>';
    else if (!body) body = '<div class="pempty sm">해당하는 프로젝트가 없어요</div>';
    return `<div class="topbar"><button class="goback" data-a="back" aria-label="뒤로">‹</button><div class="tb"><h2>project</h2><small>진행중 <b>${doing}</b> · 완료 <b>${done}</b></small><button type="button" class="padd" data-a="projNew" aria-label="프로젝트 추가">＋</button></div></div>
      <div class="pbody">
        <div class="pbar"><div class="pchips">${chips.map(([v, l]) => `<button type="button" class="pchip${f === v ? ' on' : ''}" data-a="projFilterSet" data-v="${v}">${l}</button>`).join('')}</div></div>
        <div class="plist">${body}</div>
        <button type="button" class="paddbig" data-a="projNew">＋ 새 프로젝트</button>
      </div>`;
  },
  money() {
    const y = cursor.getFullYear(), m = cursor.getMonth(), vt = mTab();
    const body = vt === 'cal' ? mCalView(y, m) : vt === 'stats' ? mStatsView(y, m) : vt === 'fixed' ? mFixedView(y, m) : mListView(y, m);
    return topbar(`${y}년 ${m + 1}월`, '') + mSummary(y, m) + mTabsView() + `<div class="mbody">${body}</div>`;
  }
};

/* ---------- 다꾸 스코프 (홈/먼슬리/하루일기/일기목록/투두/해빗/가계부/프로젝트) ---------- */
function scopeKey() {
  if (tab === 'month') return `month:${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}`;
  if (tab === 'day') return `diary:${key(cursor)}`;
  if (tab === 'diary') return 'diary-list';
  if (tab === 'todo') return 'todo';
  if (tab === 'habit') return 'habit';
  if (tab === 'money') return 'money';
  if (tab === 'project') return 'project';
  return 'home';
}
const curList = () => tab === 'home' ? S.stickers : (S.decos[scopeKey()] || []);
const curListW = () => tab === 'home' ? S.stickers : (S.decos[scopeKey()] ||= []);
const allStickers = () => [...S.stickers, ...Object.values(S.decos || {}).flat()];

function render() {
  hidePop();
  // v44: 할 일 인라인 편집은 #todo의 그 날짜 행에서만 유효 — 다른 탭·다른 날짜로 가면 원래 글씨로 돌아간다
  // v50: 홈 to do 카드도 오늘 날짜 한 줄에서 인라인 편집이 된다
  if (tEdit && !((tab === 'todo' && tEdit.k === key(cursor)) || (tab === 'home' && tEdit.k === key(new Date())))) tEdit = null;
  if (tab !== 'todo') cancelTodoTap();
  if (tab !== 'home') cancelHomeTap();
  const v = $('#view');
  v.style.transition = ''; v.style.transform = ''; v.style.opacity = '';
  document.body.classList.toggle('month', tab === 'month');
  document.body.classList.toggle('home', tab === 'home');
  document.body.classList.toggle('todo', tab === 'todo');
  $('#decoBtn').hidden = false;
  $('#decoBtn').classList.toggle('on', deco);
  $('#decoBtn').setAttribute('aria-pressed', deco ? 'true' : 'false');
  shownDay = key(new Date());
  v.innerHTML = views[tab]();
  drawStickers();
  hydratePhotos();
  const hrow = document.getElementById('hswipe');
  if (hrow && hrow.addEventListener) hrow.addEventListener('scroll', placeRowStickers, {passive: true});
}

/* ---------- 시트 ---------- */
let sheet = null;
function showSheet(fn) { sheet = fn; const p = $('#panel'); p.innerHTML = fn(); p.classList.toggle('mfull', !!p.querySelector('.msheet')); $('#sheet').hidden = false; if (p.querySelector('#usageNote')) fillUsage(); hydratePhotos(); }
function closeSheet() { sheet = null; $('#sheet').hidden = true; $('#panel').innerHTML = ''; $('#panel').classList.remove('mfull'); mDraft = null; fxDraft = null; mPick = ''; mPickEdit = false; projStepOpen = null; projLogOpen = null; subOpen = null; photoTarget = null; lmCtx = null; }
function refresh() { render(); if (sheet) { $('#panel').innerHTML = sheet(); hydratePhotos(); } }

/* ---------- v37: 해시 라우트 — 위젯 링크(allinone/#todo)로 열면 그 화면 바로 열기 ---------- */
const HASH_TABS = ['home', 'todo', 'habit', 'money', 'diary', 'project'];
function hashName() {
  try {
    if (typeof location === 'undefined' || !location) return '';
    return String(location.hash || '').replace(/^#\/?/, '').trim().toLowerCase();
  } catch { return ''; }
}
function applyHashRoute() {
  const h = hashName();
  if (!h) return false;
  const wantSettings = h === 'settings';
  if (!wantSettings && !HASH_TABS.includes(h)) return false;
  if (deco) setDeco(false);
  closeSheet(); // 해시로 화면이 바뀌면 열려 있던 시트(설정 등)는 닫는다
  tab = wantSettings ? 'home' : h; cursor = new Date(); openDay = null; todoAddCat = null; memoDraft = null;
  render();
  if (wantSettings) actions.settings();
  const m = $('#main'); if (m) m.scrollTop = 0;
  return true;
}
// 탭을 누르면 주소 끝 해시도 같이 맞춰 둔다(뒤로가기 기록은 남기지 않도록 replaceState)
function setUrlHash(v) {
  try {
    if (typeof history === 'undefined' || typeof location === 'undefined') return;
    const base = String(location.pathname || '') + String(location.search || '');
    if (!base) return;
    history.replaceState(null, '', v && v !== 'home' ? '#' + v : base);
  } catch {}
}
if (typeof addEventListener === 'function') addEventListener('hashchange', () => { applyHashRoute(); });

const daySheet = k => () => `${title(`${long(date(k))}${holidayTag(k)}`, '<button data-a="close">닫기</button>')}${appleBlock(k, true)}${planRows(plansOn(k))}${planForm(k)}${title('to do')}<div class="sheetpad">${todos(k)}</div>`;
const settingsSheet = () => `${title('설정', '<button data-a="close">닫기</button>')}
  ${title('화면 테마')}<div class="themebox"><button type="button" class="${themeOf() === 'flat' ? 'on' : ''}" data-a="theme" data-v="flat">화이트 플랫</button><button type="button" class="${themeOf() === 'neu' ? 'on' : ''}" data-a="theme" data-v="neu">소프트 뉴모피즘</button></div>
  ${title('글꼴', `<span class="badge">${esc(S.fontName || '기본')}</span>`)}
  <button class="wide" data-a="pickFont">TTF · OTF 파일 올리기</button>
  <button class="wide" data-a="noFont">기본 글꼴로</button>
  <div class="row pad"><span>글자 크기</span><span class="grow" id="pct">${Math.round(S.scale * 100)}%</span></div>
  <div class="row pad"><input type="range" min="60" max="120" step="5" value="${Math.round(S.scale * 100)}" data-i="scale" aria-label="글자 크기"></div>
  ${title('배경 사진')}<button class="wide" data-a="pickBg">사진 올리기</button><button class="wide" data-a="noBg">배경 지우기</button>
  <div class="bgbox">
    <div class="bgmodes" role="group" aria-label="배경 표시 방식">${[['card', '종이 카드'], ['blur', '은은한 흐림'], ['full', '전체 톤']].map(([v, l]) => `<button type="button" class="${bgModeOf() === v ? 'on' : ''}" data-a="bgMode" data-v="${v}">${l}</button>`).join('')}</div>
    <p class="bghint">${bgHint()}</p>
    <div class="bgsld"><label for="bgBlurR">흐림</label><input id="bgBlurR" type="range" min="0" max="20" step="1" value="${bgBlurOf()}" data-i="bgBlur" aria-label="배경 흐림"><span id="bgBlurPct">${bgBlurOf()}px</span></div>
    <div class="bgsld"><label for="bgAlphaR">${bgModeOf() === 'card' ? '카드 불투명도' : '톤 불투명도'}</label><input id="bgAlphaR" type="range" min="30" max="95" step="1" value="${bgAlphaOf()}" data-i="bgAlpha" aria-label="불투명도"><span id="bgAlphaPct">${bgAlphaOf()}%</span></div>
  </div>
  ${title('백업')}<button class="wide" data-a="export">백업 파일 내보내기</button><button class="wide" data-a="import">백업 불러오기</button><button class="wide" data-a="importDaygram">데이그램(.txt) 가져오기</button>
  ${cloudBackupCfg() ? '<p class="usage cloudnote">클라우드 자동 백업: 텍스트만 · 최신 1개 유지</p>' : ''}<button class="wide" data-a="cloudRestore">클라우드에서 복원</button>
  <p class="usage" id="usageNote">저장 용량 확인 중…</p>
  ${title('애플 캘린더 자동 동기화', '<span class="badge">Supabase</span>')}${appleSettings()}`;
const fmtSize = n => n < 1024 ? `${Math.round(n)} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`;
/* 저장 용량 추정: 사진은 img:<id> 레코드, 배경·글꼴은 별도 레코드, 글·기록은 state 레코드 */
async function storedBytes() {
  try {
    if (typeof DB.keys === 'function') {
      let total = JSON.stringify(S).length * 2;
      for (const k of await DB.keys()) {
        if (k === 'state') continue;
        const v = await DB.get(k);
        total += v && typeof v.size === 'number' ? v.size : typeof v === 'string' ? v.length * 2 : 0;
      }
      return total;
    }
  } catch {}
  try { const e = await navigator.storage?.estimate?.(); return e && typeof e.usage === 'number' ? e.usage : null; } catch { return null; }
}
async function fillUsage() {
  const n = await storedBytes(), el = document.getElementById('usageNote');
  if (el) el.textContent = n == null ? '' : `지금 저장된 용량: 약 ${fmtSize(n)} · 사진은 자동으로 줄여서 저장돼요`;
}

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
let bgTintSeq = 0;
/* v34: 상태 표시줄까지 사진이 지나간다(apple-mobile-web-app-status-bar-style=black-translucent).
   테마 색은 화이트 플랫 #FCFBF9 하나로 고정하고(사파리 탭 상단·실행 화면용), 상태 표시줄 구간은 사진 위 유리로 처리한다.
   iOS 26.1 이전 홈 화면 웹앱은 상태 표시줄 뒤를 아무것도 칠해주지 않은 채 흰 시계만 띄우므로,
   그때만 사진 맨 위가 밝으면 상태 표시줄 구간에 어두운 유리 틴트(--top-tint / --top-tint-a)를 깐다.
   iOS 26.1+ 는 시스템이 직접 유리 스크림을 그리므로 겹쳐 깔지 않는다. */
function iosVer() {
  const m = String((navigator && navigator.userAgent) || '').match(/OS (\d+)[._](\d+)/);
  return m ? [+m[1], +m[2]] : null;
}
function needsTopScrim() {
  const nav = navigator || {};
  const standalone = nav.standalone === true || (nav.standalone === undefined && !!(globalThis.matchMedia && globalThis.matchMedia('(display-mode: standalone)').matches));
  const v = iosVer();
  if (!standalone || !v) return false;
  return v[0] < 26 || (v[0] === 26 && v[1] < 1);
}
function setChromeTint(top) {
  const html = document.documentElement, meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', '#FCFBF9');
  html.style.backgroundColor = ''; document.body.style.backgroundColor = '';
  const on = !!(top && needsTopScrim());
  html.classList.toggle('top-tint', on);
  if (!on) { html.style.removeProperty('--top-tint'); html.style.removeProperty('--top-tint-a'); return; }
  const [r, g, b] = top.rgb;
  const a = Math.max(.14, Math.min(.62, .1 + (top.lum - 90) / 165 * .52));
  html.style.setProperty('--top-tint', `${Math.round(r * .3)},${Math.round(g * .36)},${Math.round(b * .5)}`);
  html.style.setProperty('--top-tint-a', a.toFixed(2));
}
async function sampleBgTop(url, veilA) {
  try {
    const img = new Image();
    const done = await new Promise(resolve => {
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
    if (!done) return null;
    const sw = img.naturalWidth || img.width || 0, sh = img.naturalHeight || img.height || 0;
    if (!sw || !sh) return null;
    // cover로 화면을 채웠을 때 맨 위에 보이는 가로 띠(가운데 크롭, 사진 높이의 4%)의 평균색
    const vw = +(globalThis.innerWidth || 390), vh = +(globalThis.innerHeight || 844);
    const cw = Math.min(sw, Math.max(1, Math.round(sh * vw / vh))), bh = Math.max(1, Math.round(sh * .04));
    const c = document.createElement('canvas'); c.width = 16; c.height = 1;
    const x = c.getContext && c.getContext('2d');
    if (!x) return null;
    x.drawImage(img, Math.max(0, Math.round((sw - cw) / 2)), 0, cw, bh, 0, 0, 16, 1);
    const d = x.getImageData(0, 0, 16, 1).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4, va = Math.max(0, Math.min(1, +veilA || 0));
    const mix = (v, p) => Math.round(v / n * (1 - va) + p * va);
    const rgb = [mix(r, 252), mix(g, 251), mix(b, 249)];
    return { rgb, lum: rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114 };
  } catch { return null; }
}
/* v35: iOS 홈 화면 웹앱은 화면 맨 아래(홈 인디케이터) 구간을 레이아웃 뷰포트 밖에 두고 그 띠를 html/body 배경색으로 채운다.
   배경 사진을 쓰면 사진 맨 아래에 보이는 가로 띠(가운데 크롭, 사진 높이의 4%)의 평균색을 --bg-bot에 넣어 흰 띠 대신 사진 아래색이 이어지게 한다. */
async function sampleBgBottom(url, veilA) {
  try {
    const img = new Image();
    const done = await new Promise(resolve => {
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
    if (!done) return null;
    const sw = img.naturalWidth || img.width || 0, sh = img.naturalHeight || img.height || 0;
    if (!sw || !sh) return null;
    const vw = +(globalThis.innerWidth || 390), vh = +(globalThis.innerHeight || 844);
    const cw = Math.min(sw, Math.max(1, Math.round(sh * vw / vh))), bh = Math.max(1, Math.round(sh * .04));
    const c = document.createElement('canvas'); c.width = 16; c.height = 1;
    const x = c.getContext && c.getContext('2d');
    if (!x) return null;
    x.drawImage(img, Math.max(0, Math.round((sw - cw) / 2)), Math.max(0, sh - bh), cw, bh, 0, 0, 16, 1);
    const d = x.getImageData(0, 0, 16, 1).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4, va = Math.max(0, Math.min(1, +veilA || 0));
    const mix = (v, p) => Math.round(v / n * (1 - va) + p * va);
    return { rgb: [mix(r, 252), mix(g, 251), mix(b, 249)] };
  } catch { return null; }
}
function setBottomTint(bot) {
  const html = document.documentElement;
  if (!bot || !bot.rgb) { html.style.removeProperty('--bg-bot'); return; }
  html.style.setProperty('--bg-bot', `rgb(${bot.rgb.join(',')})`);
}
/* v36: 레이아웃 뷰포트가 화면 맨 아래 띠(OS가 html/body 배경으로 칠하는 구간)만큼 짧게 잡히는 iOS 홈 화면 웹앱인지(html.vshort).
   iOS 26 홈 화면 웹앱(black-translucent)은 레이아웃 뷰포트를 화면 위쪽 안전 영역 높이(≈47px)만큼 짧게 잡고 그 아래를 띠로 채운다.
   그때 홈 아래 안전 영역 여백(env(safe-area-inset-bottom)≈34px)을 한 번 더 주면 가계부 밑에 빈 자리가 생기므로 padding-bottom을 3px로 줄인다.
   판별: standalone(홈 화면 웹앱)이고 '화면 전체 높이 − innerHeight'가 20~140px.
   화면 전체 높이는 100vh 프로브와 screen.height 둘 다에서 읽어 큰 값을 쓴다 — iOS 버전에 따라 screen.height가 짧게(innerHeight와 같게) 보고되면 v35 판별이 빠지기 때문. */
let vhProbe = null;
function vhProbeHeight() {
  if (!vhProbe || vhProbe.isConnected === false) { // DOM에서 떨어졌으면 다시 붙인다(0으로 읽히지 않게)
    if (!document.body) return 0;
    vhProbe = document.createElement('div');
    vhProbe.setAttribute('aria-hidden', 'true');
    vhProbe.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:100vh;visibility:hidden;pointer-events:none';
    document.body.appendChild(vhProbe);
  }
  const r = vhProbe.getBoundingClientRect ? vhProbe.getBoundingClientRect() : null;
  return (r && r.height) || vhProbe.offsetHeight || 0;
}
function isStandaloneApp() {
  const nav = navigator || {};
  if (nav.standalone === true) return true;
  const mm = globalThis.matchMedia;
  return !!(mm && (mm('(display-mode: standalone)').matches || mm('(display-mode: fullscreen)').matches));
}
function markShortViewport() {
  const html = document.documentElement;
  let on = false;
  if (isStandaloneApp()) {
    const scr = globalThis.screen && globalThis.screen.height ? globalThis.screen.height : 0;
    const miss = Math.max(vhProbeHeight(), scr) - (+(globalThis.innerHeight || 0));
    on = miss >= 20 && miss <= 140;
  }
  html.classList.toggle('vshort', on);
}
/* v37 보정: iOS는 파일 선택기·시트 전환 직후 레이아웃 뷰포트 높이가 한참 늦게 정해진다(부팅 때와 같은 현상).
   전환 순간의 잘못 읽힌 높이로 html.vshort가 꺼진 채 굳으면 v35처럼 홈 아래 여백이 다시 벌어지므로,
   높이 판별과 행 스티커 자리를 몇 번 더 다시 잡는다. */
function reflowShortViewport() {
  markShortViewport();
  if (curList) curList().forEach(place);
  [250, 900, 1800].forEach(ms => setTimeout(() => { markShortViewport(); curList().forEach(place); }, ms));
}
const themeOf = () => (S.theme === 'neu' ? 'neu' : 'flat');
function applyTheme() {
  if (themeOf() === 'neu') document.body.dataset.theme = 'neu';
  else delete document.body.dataset.theme;
}
async function applyBg() {
  if (bgUrl) URL.revokeObjectURL(bgUrl);
  const blob = await DB.get('bg');
  bgUrl = blob ? URL.createObjectURL(blob) : null;
  paintBg();
}
function paintBg() {
  const app = $('#app'), body = document.body, mode = bgModeOf(), alpha = bgAlphaOf();
  body.classList.toggle('hasbg', !!bgUrl);
  document.documentElement.classList.toggle('hasbg', !!bgUrl);
  if (bgUrl) body.dataset.bg = mode; else delete body.dataset.bg;
  if (!bgUrl) { app.style.setProperty('--bg-img', 'none'); bgTintSeq++; setChromeTint(null); setBottomTint(null); return; }
  // card: 원본 그대로(베일 5%), blur: 블러+따뜻한 톤, full: 앱 종이색으로 고르게 덮기
  const veilA = mode === 'full' ? alpha / 100 : mode === 'blur' ? Math.min(.72, alpha / 100 * .58) : .05;
  const veil = `rgba(252,251,249,${veilA.toFixed(2)})`;
  app.style.setProperty('--bg-img', `linear-gradient(${veil},${veil}),url("${bgUrl}")`);
  app.style.setProperty('--bg-blur', mode === 'blur' ? bgBlurOf() + 'px' : '0px');
  app.style.setProperty('--card-a', (alpha / 100).toFixed(2));
  app.style.setProperty('--card-a-soft', (alpha / 100 * .72).toFixed(2));
  app.style.setProperty('--card-blur', '8px');
  const seq = ++bgTintSeq;
  sampleBgTop(bgUrl, veilA).then(top => { if (seq === bgTintSeq) setChromeTint(top || null); });
  sampleBgBottom(bgUrl, veilA).then(bot => { if (seq === bgTintSeq) setBottomTint(bot); });
}
const bgModeOf = () => (['card', 'blur', 'full'].includes(S.bgMode) ? S.bgMode : 'card');
const bgBlurOf = () => Math.max(0, Math.min(20, S.bgBlur != null && S.bgBlur !== '' && Number.isFinite(+S.bgBlur) ? +S.bgBlur : 8));
const bgAlphaOf = () => Math.max(30, Math.min(95, S.bgAlpha != null && S.bgAlpha !== '' && Number.isFinite(+S.bgAlpha) ? +S.bgAlpha : 78));
function bgHint() {
  const m = bgModeOf();
  if (m === 'blur') return `사진을 부드럽게 흐리고 따뜻한 톤을 깔아요. 흐림(${bgBlurOf()}px) 슬라이더가 적용돼요.`;
  if (m === 'full') return '사진 위에 앱 종이색을 고르게 덮어 글씨를 읽기 쉽게 해요. 톤 불투명도를 조절해 보세요.';
  return '사진은 원본 색감 그대로 두고, 달력·일기·카드에만 반투명 종이 바탕을 얹어 글씨를 살려요. (흐림은 ‘은은한 흐림’ 모드에서 적용)';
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

/* ---------- 이미지 최적화: GIF 는 원본 그대로(움직임 유지), 사진·스티커는 자동 리사이징 ---------- */
const GIF_WARN = 5 * 1024 * 1024, GIF_LIMIT = 10 * 1024 * 1024; // 5MB 넘으면 권장 안내만, 10MB 넘으면 막음
const STICKER_MAX = 640, PHOTO_MAX = 1080;                      // 긴 변 기준 px (투명 스티커 / 일반 사진)
const STICKER_Q = .82, PHOTO_Q = .78;                           // WebP·JPEG 품질
const gifHeader = b => String.fromCharCode(b[0], b[1], b[2], b[3], b[4], b[5]);
const isGifBytes = b => b.length >= 6 && (gifHeader(b) === 'GIF87a' || gifHeader(b) === 'GIF89a');
/* 확장자·MIME 이 없거나 틀려도 파일 앞 6바이트로 GIF 를 알아본다 */
async function isGifFile(file) {
  if (!file) return false;
  if (file.type === 'image/gif') return true;
  try { return isGifBytes(new Uint8Array(await file.slice(0, 6).arrayBuffer())); } catch { return false; }
}
function gifDims(buf) {
  const b = new Uint8Array(buf);
  if (b.length < 10) return null;
  const width = b[6] | (b[7] << 8), height = b[8] | (b[9] << 8);
  return width && height ? {width, height} : null;
}
async function gifSize(file) {
  try { const d = gifDims(await file.slice(0, 10).arrayBuffer()); if (d) return d; } catch {}
  const src = URL.createObjectURL(file);
  try { const img = new Image(); img.src = src; await img.decode(); return {width: img.naturalWidth || img.width || 300}; }
  catch { return {width: 300}; }
  finally { URL.revokeObjectURL(src); }
}
function canvasHasAlpha(ctx, w, h) {
  try {
    const d = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  } catch {}
  return false;
}
/* 투명한 그림(스티커·PNG)은 긴 변 640px·투명 유지(WebP, 안 되면 PNG),
   일반 사진은 긴 변 1080px·WebP(안 되면 JPEG). 작은 이미지는 키우지 않고,
   다시 저장한 쪽이 원본보다 크면 원본을 그대로 쓴다. */
async function optimizeImage(file) {
  const src = URL.createObjectURL(file), img = new Image(); img.src = src;
  try {
    await img.decode();
    const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
    if (!w0 || !h0) return null;
    // 투명 여부를 작은 미리보기 캔버스에서 먼저 확인
    const probe = document.createElement('canvas'), pr = Math.min(1, 160 / Math.max(w0, h0));
    probe.width = Math.max(1, Math.round(w0 * pr)); probe.height = Math.max(1, Math.round(h0 * pr));
    const pctx = probe.getContext('2d'); pctx.drawImage(img, 0, 0, probe.width, probe.height);
    const transparent = canvasHasAlpha(pctx, probe.width, probe.height);
    const max = transparent ? STICKER_MAX : PHOTO_MAX, q = transparent ? STICKER_Q : PHOTO_Q;
    const r = Math.min(1, max / Math.max(w0, h0)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * r)); c.height = Math.max(1, Math.round(h0 * r));
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, c.width, c.height);
    let out = await toBlob(c, 'image/webp', q);
    if (!out || out.type !== 'image/webp') out = await toBlob(c, transparent ? 'image/png' : 'image/jpeg', q); // 아이폰 Safari는 WebP 저장이 안 될 수 있음
    if (!out) return null;
    if (file.size && out.size >= file.size) return {blob:file, width:w0, height:h0, type:file.type, transparent, kept:true, after:file.size};
    return {blob:out, width:c.width, height:c.height, type:out.type, transparent, kept:false, after:out.size};
  } catch { return null; }
  finally { URL.revokeObjectURL(src); }
}

/* ---------- 일정 팝오버(등록된 일정만 깔끔하게) ---------- */
const dayLabel = k => { const d = date(k); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`; };
const planWhen = p => p.start === p.end ? dayLabel(p.start) : `${dayLabel(p.start)} – ${dayLabel(p.end)}`;
function appleWhenFull(e, sp = appleSpan(e)) {
  if (!sp) return '';
  const dayPart = sp.sk === sp.ek ? dayLabel(sp.sk) : `${dayLabel(sp.sk)} – ${dayLabel(sp.ek)}`;
  if (e.all_day) return `${dayPart} · 종일`;
  const t = fmtApple(e);
  return t ? `${dayPart} · ${t}` : dayPart;
}
function hidePop() { const pop = $('#evpop'); if (pop) pop.hidden = true; }
function showEvPop(s, anchor) {
  const pop = $('#evpop'); if (!pop || !s) return;
  pop.innerHTML = `<div class="evpop-h"><i class="evpop-dot" style="background:${esc(s.color)}"></i><b>${esc(s.title)}</b></div>${s.when ? `<small class="evpop-when">${esc(s.when)}</small>` : ''}${s.memo ? `<p class="evpop-memo">${esc(s.memo)}</p>` : ''}${s.cal ? `<small class="evpop-cal">${esc(s.cal)}</small>` : ''}${s.kind === 'plan' ? `<div class="evpop-acts"><button type="button" data-a="planEdit" data-v="${esc(s.id)}">수정</button><button type="button" data-a="planDel" data-v="${esc(s.id)}">삭제</button></div>` : ''}`;
  pop.hidden = false;
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  const ar = $('#app') && $('#app').getBoundingClientRect ? $('#app').getBoundingClientRect() : null;
  const colL = ar && ar.width ? ar.left : 0, colR = ar && ar.width ? ar.right : innerWidth;
  const minL = Math.max(8, colL + 8), maxL = Math.max(minL, colR - 8 - w);
  pop.style.left = Math.round(Math.max(minL, Math.min(maxL, r.left + r.width / 2 - w / 2))) + 'px';
  let top = r.bottom + 6;
  if (top + h > innerHeight - 8) top = r.top - h - 6;
  pop.style.top = Math.round(Math.max(8, top)) + 'px';
}
document.addEventListener('click', e => {
  const pop = $('#evpop');
  if (!pop || pop.hidden || e.target.closest('#evpop, .ev')) return;
  hidePop(); e.stopPropagation(); e.preventDefault();
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'Esc') hidePop(); });
$('#main').addEventListener('scroll', () => { hidePop(); syncStickerScroll(); });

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
    <label class="hfemoji-top">
      <span class="hfemo-lbl">이모지</span>
      <input name="emoji" class="hfemo" value="${esc(em)}" inputmode="text" enterkeyhint="done" placeholder="🙂" aria-label="이모지 직접 입력" autocomplete="off" autocapitalize="off" spellcheck="false">
      <span class="hfemo-tip">눌러서 키보드에서 이모지 입력</span>
    </label>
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
  const memoVal = memoDraft.memo != null ? memoDraft.memo : (n.memo || '');
  const pid = memoDraft.photoId != null ? memoDraft.photoId : (n.photoId || '');
  return `${title(`${d.getMonth() + 1}.${pad(d.getDate())} (${DOW[d.getDay()]}) · ${esc(emojiOf(h))} ${esc(h.name)}`, '<button data-a="close">닫기</button>')}
  <form class="hmf" data-f="hmemo" data-h="${esc(h.id)}" data-d="${k}">
    ${hasTarget ? `<div class="hmstep"><span class="hml">오늘 한 양</span><div class="hms"><button type="button" data-a="hStep" data-v="-1" aria-label="줄이기">−</button><b><span id="hmVal">${memoDraft.val}</span><small>${esc(h.unit || '')}</small></b><button type="button" data-a="hStep" data-v="1" aria-label="늘리기">＋</button></div><button type="button" class="hmgoal" data-a="hStep" data-v="goal">목표 ${h.target}${esc(h.unit || '')} 채우기</button><input type="hidden" name="val" id="hmValInput" value="${memoDraft.val}"></div>` : '<input type="hidden" name="val" id="hmValInput" value="">'}
    <input class="hmemo" name="memo" placeholder="${esc(h.hint || '짧은 메모 (예: 5컵, 30분 러닝)')}" value="${esc(memoVal)}" autocomplete="off" enterkeyhint="done">
    <div class="hphotos">
      ${pid
        ? `${stampHtml(pid, k)}<div class="hphoto-btns"><button type="button" data-a="hPhotoPick" data-h="${esc(h.id)}" data-d="${k}">사진 바꾸기</button><button type="button" class="danger" data-a="hPhotoDel" data-h="${esc(h.id)}" data-d="${k}">사진 지우기</button></div>`
        : `<button type="button" class="hphotoadd" data-a="hPhotoPick" data-h="${esc(h.id)}" data-d="${k}">📷 사진 인증 우표 붙이기</button>`}
    </div>
    <div class="hmbtns"><button class="ok" type="submit">${done ? '저장' : '기록하고 달성'}</button>${n.memo || n.val != null || n.photoId ? `<button type="button" class="del" data-a="hNoteDel" data-h="${esc(h.id)}" data-d="${k}">기록 지우기</button>` : ''}</div>
    <p class="hmtip">짧게 눌러 완료 · 꾹 눌러 수치·메모·사진 인증</p>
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
/* 할 일 상세 시트: 제목·하위 할 일·간단 메모·사진 인증·삭제 */
function todoDetailSheet(k, id) {
  const t = (S.todos[k] || []).find(x => x.id === id); if (!t) return '';
  const c = tCatOf(t), tone = TONES[c.tone] || TONES[0], ink = toneInk(tone);
  const d = date(k), subs = tSubs(t), pid = t.photoId ? String(t.photoId) : '';
  const sd = subs.filter(s => s.done).length;
  return `<div class="tdhead"><span class="tdcat"><i class="cdot" style="background:${tone}"></i>${esc(c.name)}</span><span class="tddate">${d.getMonth() + 1}.${pad(d.getDate())} (${DOW[d.getDay()]})</span><button type="button" class="tdclose" data-a="close">닫기</button></div>
  <div class="tdbody">
    <div class="tdtitlerow">
      <button type="button" class="tcheck big${t.done ? ' on' : ''}" data-a="tToggle" data-d="${k}" data-v="${esc(t.id)}" aria-label="${t.done ? '완료 취소' : '완료'}"${t.done ? ` style="background:${tone};color:${ink}"` : ''}>✓</button>
      <textarea class="tdtitle" rows="1" data-i="todoTitle" data-d="${k}" data-v="${esc(t.id)}" placeholder="할 일" aria-label="할 일 내용" autocomplete="off">${esc(t.t)}</textarea>
    </div>
    <div class="tdsec">하위 할 일 <small>${sd}/${subs.length}</small></div>
    <div class="tdsubs">${subs.map(s => { const so = subOpen === s.id; return `<div class="tsubitem${so ? ' open' : ''}"><div class="tsub${s.done ? ' on' : ''}"><button type="button" class="tsub-check${s.done ? ' on' : ''}" data-a="tSubToggle" data-d="${k}" data-t="${esc(t.id)}" data-v="${esc(s.id)}" aria-label="${esc(s.text)} ${s.done ? '완료 취소' : '완료'}"${s.done ? ` style="background:${tone};color:${ink}"` : ''}>✓</button><button type="button" class="tsub-text" data-a="tSubOpen" data-d="${k}" data-t="${esc(t.id)}" data-v="${esc(s.id)}" aria-label="${esc(s.text)} 자세히">${esc(s.text)}</button></div>${so ? `<div class="tsubacts"><button type="button" class="tsubdelb" data-a="tSubDel" data-d="${k}" data-t="${esc(t.id)}" data-v="${esc(s.id)}">이 하위 할 일 삭제</button></div>` : ''}</div>`; }).join('')}</div>
    <form class="tdsubadd" data-f="todoSubAdd" data-d="${k}" data-v="${esc(t.id)}"><input name="text" id="tSubAddInput" placeholder="+ 하위 할 일" autocomplete="off" enterkeyhint="done" required><button type="submit">추가</button></form>
    <div class="tdsec">간단 메모</div>
    <textarea class="tdmemo" data-i="todoMemo" data-d="${k}" data-v="${esc(t.id)}" rows="3" placeholder="간단 메모 (예: 사과 두 개 사기)" autocomplete="off">${esc(t.memo || '')}</textarea>
    <div class="tdsec">사진 인증</div>
    ${pid
      ? `<div class="tdphoto"><img data-photo="${esc(pid)}" alt="사진 인증"><div class="tdphoto-btns"><button type="button" data-a="tPhotoPick" data-d="${k}" data-v="${esc(t.id)}">사진 바꾸기</button><button type="button" class="danger" data-a="tPhotoDel" data-d="${k}" data-v="${esc(t.id)}">사진 지우기</button></div></div>`
      : `<button type="button" class="tdphotoadd" data-a="tPhotoPick" data-d="${k}" data-v="${esc(t.id)}">📷 사진 인증 붙이기</button>`}
    <button type="button" class="tddel" data-a="tDel" data-d="${k}" data-v="${esc(t.id)}">이 할 일 삭제</button>
  </div>`;
}
function catFormSheet(id) {
  const c = id ? S.todoCats.find(x => x.id === id) : null;
  const tone = c ? c.tone : (S.todoCats.length % TONES.length);
  const arch = !!(c && c.archived === true);
  return `${title(c ? '카테고리 설정' : '새 카테고리', '<button data-a="close">닫기</button>')}
  <form class="catform" data-f="catSave">
    <input type="hidden" name="id" value="${c ? esc(c.id) : ''}">
    <input class="cfin" name="name" placeholder="카테고리 이름 (예: 루틴)" value="${c ? esc(c.name) : ''}" required autocomplete="off">
    <div class="tones">${TONES.map((col, i) => `<label><input type="radio" name="tone" value="${i}"${i === tone ? ' checked' : ''}><i style="background:${col}"></i></label>`).join('')}</div>
    <button class="hfok" type="submit">${c ? '저장' : '추가'}</button>
    ${c ? `<p class="cattip">${arch ? '보관 중이에요. 해제하면 오늘 목록에 다시 나타나요.' : '보관하면 오늘·앞날 목록에서는 숨겨지고, 할 일이 있던 지난 날에만 다시 보여요. 할 일 기록은 그대로 남아요.'}</p>` : ''}
    ${c ? `<button type="button" class="catarch" data-a="${arch ? 'tCatUnarchive' : 'tCatArchive'}" data-v="${esc(c.id)}">${arch ? '보관 해제' : '카테고리 보관'}</button>` : ''}
    ${c ? `<button type="button" class="catdel" data-a="catDel" data-v="${esc(c.id)}">이 카테고리 삭제</button>` : ''}
  </form>`;
}

/* ---------- v47: 카테고리 ⋯ 리스트 메뉴 바텀 시트 · v48: 4개 항목(내일/다른 날 이동 · 미완료 복사 · 모든 할 일 복사 = 달력 복사 + 텍스트로 복사) ---------- */
let lmCtx = null; // { k, catId, view: 'menu' | 'cal', mode: 'move' | 'copyUndone' | 'copyAll', y, m, sel }
const LM_ICON_NEXT = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><path d="M8 12h7.4M12.4 8.7 15.7 12l-3.3 3.3"/></svg>';
const LM_ICON_CAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><rect x="7.3" y="8.2" width="9.4" height="8.6" rx="1.8"/><path d="M7.3 10.8h9.4M10 6.4v2.3M14 6.4v2.3"/></svg>';
const LM_ICON_COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><rect x="9.2" y="9.4" width="7.2" height="7.6" rx="1.4"/><path d="M7.6 14.9V8.6c0-.7.5-1.2 1.2-1.2h5.5"/></svg>';
const LM_ICON_COPY_ALL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><rect x="7.4" y="8" width="9.2" height="8.8" rx="1.6"/><path d="M9.8 10.7h4.4M9.8 13.1h4.4M9.8 15.5h2.6"/></svg>';
const LM_ICON_TXT = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.6" y="8.4" width="8" height="9" rx="1.6"/><path d="M10.5 11h4.2M10.5 13.4h4.2M10.5 15.8h2.2M6.8 15V7.2c0-.6.4-1 1-1h6.4"/></svg>';
const lmDayLabel = k => { const d = date(k); return `${d.getMonth() + 1}.${d.getDate()} (${DOW[d.getDay()]})`; };
const lmItems = (k, catId) => (S.todos[k] || []).filter(t => catOf(t) === catId);
const lmUndone = (k, catId) => lmItems(k, catId).filter(t => !t.done).length;
/* k 날짜의 catId 카테고리에서 미완료(!done) 할 일만 targetK로 옮긴다(복사 아님 · 순서 유지 · 완료·다른 카테고리는 그대로). 옮긴 개수를 돌려준다. */
function moveUndoneTodos(k, catId, targetK) {
  if (!k || !catId || !targetK || targetK === k) return 0;
  const arr = S.todos[k] || [];
  const moved = [], kept = [];
  for (const t of arr) { if (catOf(t) === catId && !t.done) moved.push(t); else kept.push(t); }
  if (!moved.length) return 0;
  S.todos[k] = kept;
  const dst = (S.todos[targetK] ||= []);
  for (const t of moved) dst.push(t);
  return moved.length;
}
/* v48: 할 일 복제 — 새 id, 미완료(done:false), 하위 할 일도 새 id·미완료, 제목·메모·카테고리는 그대로.
   사진 인증(photoId)은 블롭을 공유하면 한쪽 삭제가 다른 쪽 사진까지 지우므로 복제하지 않는다(빈 값). */
function cloneTodoForCopy(t) {
  const subs = tSubs(t).map(s => ({ id: uid(), text: String(s.text ?? ''), done: false }));
  return { ...t, id: uid(), t: String(t.t ?? ''), done: false, memo: String(t.memo ?? ''), photoId: '', subtasks: subs };
}
/* k 날짜의 catId 카테고리 할 일을 targetK로 복사한다(원본 유지 · 대상 날짜 끝에 추가 · 원래 순서 유지).
   which: 'undone' = 미완료만 / 'all' = 완료·미완료 모두. 복사한 개수를 돌려준다. 같은 날짜는 복사하지 않는다. */
function copyTodos(k, catId, targetK, which) {
  if (!k || !catId || !targetK || targetK === k) return 0;
  const src = (S.todos[k] || []).filter(t => catOf(t) === catId && (which === 'all' || !t.done));
  if (!src.length) return 0;
  const dst = (S.todos[targetK] ||= []);
  for (const t of src) dst.push(cloneTodoForCopy(t));
  return src.length;
}
/* 리스트 메뉴 id → 달력 모드(이동/미완료 복사/모든 할 일 복사)와 대상 개수 */
const lmModeOf = v => v === 'copyUndone' || v === 'copyAll' ? v : 'move';
const lmCountFor = (k, catId, mode) => mode === 'copyAll' ? lmItems(k, catId).length : lmUndone(k, catId);
/* 클립보드 복사 — navigator.clipboard.writeText 먼저, 실패·미지원(구형 iOS WebKit)이면 textarea + execCommand('copy') 폴백 */
function copyPlainText(text) {
  const fallback = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-9999px'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      let ok = false;
      try {
        ta.focus(); if (ta.select) ta.select(); if (ta.setSelectionRange) ta.setSelectionRange(0, text.length);
        ok = !!(document.execCommand && document.execCommand('copy'));
      } catch { ok = false; }
      try { if (ta.remove) ta.remove(); else if (ta.parentNode && ta.parentNode.removeChild) ta.parentNode.removeChild(ta); } catch {}
      return ok;
    } catch { return false; }
  };
  try {
    const cb = (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) ? navigator.clipboard : null;
    const secure = (typeof isSecureContext === 'undefined') || isSecureContext !== false;
    // iOS Safari: 클립보드 쓰기는 사용자 제스처(탭) 안에서 동기로 호출해야 허용된다
    if (cb && secure) {
      try {
        const p = cb.writeText(text);
        return Promise.resolve(p).then(() => true).catch(() => fallback());
      } catch { return Promise.resolve(fallback()); }
    }
  } catch {}
  return Promise.resolve(fallback());
}
function lmMonthCells(y, m, sel, todayK) {
  const first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
  const start = tSunWeek(first), weeks = Math.ceil((first.getDay() + last.getDate()) / 7);
  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const d = add(start, i), k = key(d), out = d.getMonth() !== m, wd = d.getDay();
    const cls = `lmday${out ? ' out' : ''}${k === sel ? ' sel' : ''}${k === todayK ? ' today' : ''}${wd === 0 ? ' sun' : wd === 6 ? ' sat' : ''}`;
    cells += `<button type="button" class="${cls}" data-a="lmCalPick" data-v="${k}" aria-label="${esc(long(d))}${k === sel ? ' 선택됨' : ''}" aria-pressed="${k === sel}"><span>${d.getDate()}</span></button>`;
  }
  return cells;
}
function lmCalHtml(k, catId, c, tone) {
  const { y, m, sel } = lmCtx;
  const mode = lmModeOf(lmCtx.mode);
  const copy = mode !== 'move';
  const undone = lmUndone(k, catId), total = lmItems(k, catId).length;
  const todayK = key(new Date());
  const ok = !!sel && sel !== k;
  const title = mode === 'copyUndone' ? '미완료 할 일 복사' : mode === 'copyAll' ? '모든 할 일 복사' : '다른 날로 옮기기';
  const sub = mode === 'copyAll' ? `모든 할 일 ${total}개` : `미완료 ${undone}개`;
  const selTx = !sel ? `<span>${copy ? '복사할' : '옮길'} 날짜를 골라 주세요</span>`
    : sel === k ? '<span>지금 보고 있는 날짜예요 — 다른 날을 골라 주세요</span>'
    : `<b>${lmDayLabel(sel)}</b>로 ${copy ? '복사해요' : '옮겨요'}`;
  const txtSmall = mode === 'copyAll' ? `전체 ${total}개 제목` : `미완료 ${undone}개 제목`;
  return `<div class="lmsheet" role="dialog" aria-label="${title}">
    <div class="lm-grab" aria-hidden="true"></div>
    <div class="lm-head"><b>${title}</b><small><i class="cdot" style="background:${tone}"></i>${esc(c.name)} · ${sub}</small></div>
    <div class="lmcal">
      <div class="lmcal-head">
        <button type="button" class="lmcal-nav" data-a="lmCalNav" data-v="-1" aria-label="이전 달">‹</button>
        <b>${y}년 ${m + 1}월</b>
        <button type="button" class="lmcal-nav" data-a="lmCalNav" data-v="1" aria-label="다음 달">›</button>
      </div>
      <div class="lmcal-dow">${TCAL_DOW.map((w, i) => `<span class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</span>`).join('')}</div>
      <div class="lmcal-grid">${lmMonthCells(y, m, sel, todayK)}</div>
      <div class="lmcal-sel">${selTx}</div>
      <div class="lmcal-acts">
        <button type="button" class="lmcal-back" data-a="lmCalBack">이전</button>
        <button type="button" class="lmcal-ok" data-a="lmCheck"${ok ? '' : ' disabled'}>${copy ? '복사' : '이동'}</button>
      </div>
      ${copy ? `<button type="button" class="lmtextcopy" data-a="lmTextCopy">${LM_ICON_TXT}<span>텍스트로 복사</span><small>${txtSmall}</small></button>` : ''}
    </div>
  </div>`;
}
function listMenuSheet(k, catId) {
  if (!lmCtx || lmCtx.k !== k || lmCtx.catId !== catId) {
    const d = date(k);
    lmCtx = { k, catId, view: 'menu', mode: 'move', y: d.getFullYear(), m: d.getMonth(), sel: '' };
  }
  const c = S.todoCats.find(x => x.id === catId) || { name: '', tone: 0 };
  const tone = TONES[c.tone] || TONES[0];
  if (lmCtx.view === 'cal') return lmCalHtml(k, catId, c, tone);
  const items = lmItems(k, catId);
  const undone = items.filter(t => !t.done).length, total = items.length;
  const nd = add(date(k), 1);
  const ndLabel = `${nd.getMonth() + 1}.${nd.getDate()} (${DOW[nd.getDay()]})`;
  return `<div class="lmsheet" role="dialog" aria-label="리스트 메뉴">
    <div class="lm-grab" aria-hidden="true"></div>
    <div class="lm-head"><b>리스트 메뉴</b><small><i class="cdot" style="background:${tone}"></i>${esc(c.name)} · ${lmDayLabel(k)}</small></div>
    <div class="lm-list">
      <button type="button" class="lm-item${undone ? '' : ' off'}" data-a="lmTomorrow">${LM_ICON_NEXT}<span class="lm-tx"><b>미완료 할 일 내일 하기</b><small>${undone ? `${ndLabel}로 · ${undone}개` : '옮길 미완료 할 일이 없어요'}</small></span><i class="lm-chev" aria-hidden="true">›</i></button>
      <button type="button" class="lm-item${undone ? '' : ' off'}" data-a="lmCalOpen">${LM_ICON_CAL}<span class="lm-tx"><b>미완료 할 일 다른 날 하기</b><small>${undone ? `달력에서 고른 날로 · ${undone}개` : '옮길 미완료 할 일이 없어요'}</small></span><i class="lm-chev" aria-hidden="true">›</i></button>
      <button type="button" class="lm-item${undone ? '' : ' off'}" data-a="lmCopyUndoneOpen">${LM_ICON_COPY}<span class="lm-tx"><b>미완료 할 일 복사</b><small>${undone ? `달력에서 고른 날로 복사 · ${undone}개` : '복사할 미완료 할 일이 없어요'}</small></span><i class="lm-chev" aria-hidden="true">›</i></button>
      <button type="button" class="lm-item${total ? '' : ' off'}" data-a="lmCopyAllOpen">${LM_ICON_COPY_ALL}<span class="lm-tx"><b>모든 할 일 복사</b><small>${total ? `완료 포함 달력에서 고른 날로 · ${total}개` : '복사할 할 일이 없어요'}</small></span><i class="lm-chev" aria-hidden="true">›</i></button>
    </div>
    <button type="button" class="lm-close" data-a="close">닫기</button>
  </div>`;
}

/* ---------- 스티커 ---------- */
const HDR_H = 48; // 상단바(헤더) 높이 — 스티커 y<0이면 헤더 영역에 붙어 고정
const isTopSticker = s => s.y < 0;
const clampStickerY = (y, pageH) => Math.max(-HDR_H, Math.min(pageH, y));
function syncStickerScroll() {
  const p = $('#stkPage'), m = $('#main');
  if (p && m) p.style.transform = `translateY(${-m.scrollTop}px)`;
}
/* 홈 가로 스와이프 행(to do | habit | project)의 세로 범위(페이지 좌표)와 가로 스크롤 값.
   이 범위에 놓인 스티커는 화면에 고정되지 않고 행 내용과 함께 가로로 움직인다. */
function homeRowBand() {
  if (tab !== 'home') return null;
  const row = document.getElementById('hswipe'), page = $('#page');
  if (!row || !page || !row.getBoundingClientRect || !page.getBoundingClientRect) return null;
  const rr = row.getBoundingClientRect(), pr = page.getBoundingClientRect();
  if (!rr || !(rr.bottom - rr.top > 0)) return null;
  return { top: rr.top - pr.top, bottom: rr.bottom - pr.top, left: row.scrollLeft || 0, max: Math.max(0, (row.scrollWidth || 0) - (row.clientWidth || 0)) };
}
const stickerInRow = (s, band) => !!band && s.y >= band.top && s.y <= band.bottom;
/* 새 스티커를 놓을 좌표: 홈 스와이프 행 안이면 지금 보이는 화면 가운데에 두되 행의 가로 스크롤만큼 x를 더해 둔다 → 스와이프하면 행과 함께 이동 */
function stickerDropPos(yCenter) {
  const m = $('#main'), W = $('#page').clientWidth;
  const y = yCenter != null ? yCenter : m.scrollTop + m.clientHeight / 2;
  const band = homeRowBand();
  const inRow = !!band && y >= band.top && y <= band.bottom;
  return { x: inRow ? (W / 2 + band.left) / W : .5, y };
}
/* 행이 가로로 스크롤될 때 행 위 스티커만 다시 배치(행 밖 스티커·헤더 스티커는 그대로) */
function placeRowStickers() {
  if (tab !== 'home') return;
  const band = homeRowBand(); if (!band) return;
  for (const s of curList()) if (!isTopSticker(s) && stickerInRow(s, band)) place(s);
}
async function drawStickers() {
  const scope = scopeKey(), list = curList();
  for (const s of list) if (s.text == null && !urls[s.id]) { const b = await DB.get('img:' + s.id); if (b) urls[s.id] = URL.createObjectURL(b); }
  if (scope !== scopeKey()) return;
  const html = s => `<div class="sticker${s.text != null ? ' word' : ''}${sel === s.id ? ' sel' : ''}" data-s="${esc(s.id)}">${s.text != null ? esc(s.text) : `<img src="${urls[s.id] || ''}" alt="스티커" draggable="false">`}</div>`;
  $('#stkTop').innerHTML = list.filter(isTopSticker).map(html).join('');
  $('#stkPage').innerHTML = list.filter(s => !isTopSticker(s)).map(html).join('');
  list.forEach(place);
  syncStickerScroll();
}
function place(s) {
  const el = [...document.querySelectorAll('.sticker')].find(e => e.dataset.s === s.id);
  if (!el) return;
  const top = isTopSticker(s), layer = $(top ? '#stkTop' : '#stkPage');
  if (layer && el.parentElement !== layer) layer.appendChild(el); // 헤더↔페이지 경계를 넘을 때 레이어 이동
  const W = $('#page').clientWidth, band = top ? null : homeRowBand();
  const inRow = stickerInRow(s, band);
  if (el.classList && el.classList.toggle) el.classList.toggle('rowstk', inRow);
  const left = s.x * W - (inRow ? band.left : 0); // 행 위 스티커는 가로 스크롤만큼 빼서 행 내용과 함께 움직인다
  Object.assign(el.style, s.text != null ? {fontSize: s.w * W + 'px', color: INKS[s.ink || 0]} : {width: s.w * W + 'px'}, {left: left + 'px', top: s.y + 'px', transform: `translate(-50%,-50%) rotate(${s.r}rad)`});
}
/* 디꾸 드래그: 화면 기준 dx,dy만큼 끌었을 때. 홈 스와이프 행 안/밖을 넘나들면 x 좌표계를 바꿔 제자리에서 이어지게 한다 */
function dragSticker(g, dx, dy, W) {
  const band = homeRowBand();
  const y = clampStickerY(g.y + dy, $('#page').offsetHeight);
  const vx = Math.max(0, Math.min(W, g.vx + dx));
  const inRow = !!band && y >= band.top && y <= band.bottom;
  g.s.y = y;
  g.s.x = inRow ? (vx + band.left) / W : vx / W;
  place(g.s);
}
const toBlob = (c, type, q = .85) => new Promise(ok => c.toBlob(ok, type, q));
async function placeSticker(blob, width) {
  const id = uid(), W = $('#page').clientWidth;
  await DB.set('img:' + id, blob);
  const pos = stickerDropPos();
  curListW().push({id, x:pos.x, y:pos.y, w:Math.min(.4, width / W), r:0});
  sel = id; save(); decoBar(); drawStickers();
}
async function addSticker(file) {
  if (!file) return;
  if (await isGifFile(file)) { // GIF 는 canvas 를 거치지 않고 원본을 그대로 저장 → 프레임이 살아 움직인다
    const size = file.size || 0;
    if (size > GIF_LIMIT) return toast('10MB가 넘는 GIF는 붙일 수 없어요. 조금 줄여서 다시 넣어 주세요');
    if (size > GIF_WARN) toast('5MB 이하 GIF를 권장해요');
    const g = await gifSize(file);
    return placeSticker(file.type === 'image/gif' ? file : new Blob([file], {type:'image/gif'}), g.width);
  }
  const img = await optimizeImage(file);
  if (!img) return alert('이미지를 읽지 못했어요.');
  await placeSticker(img.blob, img.width);
}
/* 할 일 사진 인증 · 해빗 우표 인증 공용: 스티커와 같은 파이프라인
   (GIF는 원본 그대로 유지, 일반 사진은 긴 변 1080px WebP/JPEG로 자동 축소)로 img:<id> Blob에 저장한다 */
async function storeImage(file) {
  if (!file) return null;
  if (await isGifFile(file)) {
    const size = file.size || 0;
    if (size > GIF_LIMIT) { toast('10MB가 넘는 GIF는 넣을 수 없어요. 조금 줄여서 다시 넣어 주세요'); return null; }
    if (size > GIF_WARN) toast('5MB 이하 GIF를 권장해요');
    const g = await gifSize(file);
    const blob = file.type === 'image/gif' ? file : new Blob([file], {type:'image/gif'});
    const id = uid();
    await DB.set('img:' + id, blob);
    return { id, width: g.width, height: g.height || g.width, type: 'image/gif', size: blob.size };
  }
  const img = await optimizeImage(file);
  if (!img) { alert('이미지를 읽지 못했어요.'); return null; }
  const id = uid();
  await DB.set('img:' + id, img.blob);
  return { id, width: img.width, height: img.height, type: img.type, size: img.blob.size };
}
const photoUrls = {};
async function photoUrl(id) {
  if (!id) return '';
  if (photoUrls[id]) return photoUrls[id];
  try {
    const b = await DB.get('img:' + id);
    if (!b) return '';
    photoUrls[id] = URL.createObjectURL(b);
    return photoUrls[id];
  } catch { return ''; }
}
function dropPhotoUrl(id) { if (id && photoUrls[id]) { try { URL.revokeObjectURL(photoUrls[id]); } catch {} delete photoUrls[id]; } }
function delPhotoBlob(id) {
  if (!id) return;
  dropPhotoUrl(id);
  try { const p = DB.del('img:' + id); if (p && p.catch) p.catch(() => {}); } catch {}
}
/* innerHTML로 그린 <img data-photo="id"> 들에 IndexedDB Blob URL을 뒤늦게 꿜어준다 */
async function loadPhotos(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  let els = [];
  try { els = [...root.querySelectorAll('img[data-photo]')]; } catch { return; }
  for (const el of els) {
    const id = el.dataset && el.dataset.photo; if (!id || el.dataset.loaded === id) continue;
    el.dataset.loaded = id;
    const u = await photoUrl(id);
    if (u) { el.src = u; if (el.classList) el.classList.remove('ph-missing'); }
    else if (el.classList) el.classList.add('ph-missing');
  }
}
function hydratePhotos() { try { loadPhotos($('#view')); loadPhotos($('#panel')); } catch {} }
/* 백업 내보내기에 함께 담을 할 일·해빗 사진 키들 */
function photoKeys() {
  const ids = [];
  for (const arr of Object.values(S.todos || {})) for (const t of (Array.isArray(arr) ? arr : [])) if (t && t.photoId) ids.push(t.photoId);
  for (const h of (S.habits || [])) for (const n of Object.values(h.notes || {})) if (n && n.photoId) ids.push(n.photoId);
  return ids.map(id => 'img:' + id);
}
/* 해빗 사진 인증 우표: 가장자리에 반원 홈을 판 흰 종이(SVG mask)와 살짝 기울인 사진 */
function stampHtml(photoId, k) {
  const d = date(k), cap = `${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
  const W = 150, H = 186;
  const mid = 'stm' + String(photoId).replace(/[^a-zA-Z0-9_-]/g, '');
  let holes = '';
  for (let x = 5; x < W; x += 10) holes += `<circle cx="${x}" cy="0" r="4.6"/><circle cx="${x}" cy="${H}" r="4.6"/>`;
  for (let y = 5; y < H; y += 10) holes += `<circle cx="0" cy="${y}" r="4.6"/><circle cx="${W}" cy="${y}" r="4.6"/>`;
  return `<div class="hstamp" data-k="${esc(k)}">
    <svg class="hstamp-paper" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><mask id="${mid}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/><g fill="#000">${holes}</g></mask></defs><rect width="${W}" height="${H}" fill="#fff" mask="url(#${mid})"/></svg>
    <div class="hstamp-inner"><img class="hstamp-img" data-photo="${esc(photoId)}" alt="사진 인증"><span class="hstamp-date">${cap}</span></div>
    <span class="hstamp-cancel" aria-hidden="true">인증</span>
  </div>`;
}
async function paste() {
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.includes('image/gif') ? 'image/gif' : item.types.find(t => t.startsWith('image/'));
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
  $('#decoBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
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
  else if (p.length === 1 && p[0].id && s) {
    const W = $('#page').clientWidth, band = homeRowBand(), row = stickerInRow(s, band);
    gesture = {type:'drag', s, px:p[0].x, py:p[0].y, x:s.x, y:s.y, scroll:$('#main').scrollTop, vx: s.x * W - (row ? band.left : 0)};
  }
  else if (p.length === 1) gesture = {type:'scroll', py:p[0].y, scroll:$('#main').scrollTop};
  else gesture = null;
}
function decoPointerDown(e) {
  if (!deco) return;
  e.preventDefault();
  const id = e.target.closest('.sticker')?.dataset.s;
  if (!fingers.size) { sel = id || null; decoBar(); document.querySelectorAll('.sticker').forEach(el => el.classList.toggle('sel', el.dataset.s === sel)); }
  fingers.set(e.pointerId, {x:e.clientX, y:e.clientY, id});
  begin();
}
$('#page').addEventListener('pointerdown', decoPointerDown);
$('#stickers').addEventListener('pointerdown', decoPointerDown);
addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId);
  if (!f || !gesture) return;
  f.x = e.clientX; f.y = e.clientY;
  const p = [...fingers.values()], g = gesture, W = $('#page').clientWidth;
  if (g.type === 'scroll') $('#main').scrollTop = g.scroll - (p[0].y - g.py);
  else if (g.type === 'drag') {
    dragSticker(g, p[0].x - g.px, p[0].y - g.py, W);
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
  const n = (h.notes || {})[k] || {};
  memoDraft = { id, k, val: n.val != null ? n.val : 0, memo: n.memo || '', photoId: n.photoId || '' };
  showSheet(hmemoSheet);
}
$('#page').addEventListener('pointerdown', e => {
  if (deco) return;
  if (e.target.closest && e.target.closest('.hmini')) return; // 미니 우표를 누르면 완료 토글 대신 메모·우표 시트를 연다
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
  if (e.target.closest && e.target.closest('.hmini')) return;
  const el = e.target.closest && e.target.closest('.hcell[data-h], .hchip[data-h]');
  if (el && !deco) toggleHabit(el.dataset.h, el.dataset.d);
});

/* ---------- v47: 카테고리 이름 꾹 누르기(롱프레스 ~450ms) → 카테고리 편집/보관/삭제 모달 ----------
   대상은 #todo 카테고리 헤더의 .tcat-pill(색 점·이름·보관 배지)만. ＋ 버튼(.tcat-plus)과 화살표(.tcat-toggle)는 기존처럼 즉시 동작.
   10px 넘게 움직이면(스크롤) 취소, pointerup/pointercancel/touchmove/touchend/touchcancel 에서도 취소. */
const TCAT_LP_MS = 450;
let tcatLp = null, tcatLpFiredAt = 0, tcatLpCat = '';
function tcatLpCancel() { if (tcatLp) { clearTimeout(tcatLp.t); tcatLp = null; } }
function tcatLpHit(e) {
  const t = e && e.target;
  if (!t || !t.closest) return null;
  if (t.closest('.tcat-plus')) return null; // ＋ 버튼은 롱프레스 대상 아님 — 즉시 추가 입력칸
  return t.closest('.tcat-pill[data-lpcat]');
}
/* 우클릭(contextmenu)은 카테고리 헤더 전체(.tcat-head)에서 같은 편집 모달 — 데스크탑 우클릭·키보드(Shift+F10) 대체 경로 */
function tcatCtxHit(e) {
  const t = e && e.target;
  if (!t || !t.closest) return null;
  return t.closest('.tcat-head[data-lpcat]');
}
function tcatLpStart(x, y, el) {
  tcatLpCancel();
  if (!el || !el.dataset || !el.dataset.lpcat) return;
  if (Date.now() - tcatLpFiredAt < 600) return;
  tcatLp = { x, y, id: el.dataset.lpcat, t: setTimeout(() => {
    if (!tcatLp) return;
    const cid = tcatLp.id;
    tcatLp = null; tcatLpFiredAt = Date.now(); tcatLpCat = cid;
    if (cid) showSheet(() => catFormSheet(cid));
  }, TCAT_LP_MS) };
}
function tcatLpMove(x, y) {
  if (!tcatLp) return;
  if (Math.hypot(x - tcatLp.x, y - tcatLp.y) > 10) tcatLpCancel();
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('pointerdown', e => {
    if (deco) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = tcatLpHit(e); if (!el) return;
    tcatLpStart(e.clientX, e.clientY, el);
  });
  addEventListener('pointermove', e => { if (tcatLp) tcatLpMove(e.clientX, e.clientY); }, { passive: true });
  addEventListener('pointerup', () => tcatLpCancel());
  addEventListener('pointercancel', () => tcatLpCancel());
  // iOS Safari 구형 WebKit 폴백: pointer 대신 touch 이벤트만 오는 경우에도 같은 롱프레스
  document.addEventListener('touchstart', e => {
    if (deco || tcatLp) return;
    const el = tcatLpHit(e); if (!el) return;
    const t = e.touches && e.touches[0]; if (!t) return;
    tcatLpStart(t.clientX, t.clientY, el);
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    const t = e.touches && e.touches[0]; if (t) tcatLpMove(t.clientX, t.clientY);
  }, { passive: true });
  document.addEventListener('touchend', () => tcatLpCancel(), { passive: true });
  document.addEventListener('touchcancel', () => tcatLpCancel(), { passive: true });
  // 데스크탑: 카테고리 헤더 우클릭(contextmenu)으로도 같은 편집 모달
  document.addEventListener('contextmenu', e => {
    const el = tcatCtxHit(e); if (!el) return;
    e.preventDefault();
    tcatLpCancel();
    if (Date.now() - tcatLpFiredAt < 600) return;
    tcatLpFiredAt = Date.now(); tcatLpCat = el.dataset.lpcat || '';
    if (el.dataset.lpcat) showSheet(() => catFormSheet(el.dataset.lpcat));
  });
  // 롱프레스 직후 같은 카테고리 배지에서 올라오는 클릭은 삼킨다(의도치 않은 탭 방지)
  document.addEventListener('click', e => {
    if (Date.now() - tcatLpFiredAt >= 700) return;
    const el = tcatLpHit(e);
    if (el && el.dataset && el.dataset.lpcat === tcatLpCat) { e.stopImmediatePropagation(); e.preventDefault(); tcatLpFiredAt = 0; tcatLpCat = ''; }
  }, true);
}
document.addEventListener('change', e => {
  const el = e.target;
  if (el && el.name === 'ftype') {
    const form = el.closest('form');
    if (form) form.querySelectorAll('.hff[data-for]').forEach(n => n.classList.toggle('hide', n.dataset.for !== el.value));
  }
  if (el && el.id === 'mDate' && mDraft && el.value) mDraft.date = el.value;
  if (el && el.id === 'fxDay' && fxDraft) fxDraft.day = Math.max(1, Math.min(31, Number(String(el.value).replace(/[^0-9]/g, '')) || 1));
  if (el && el.dataset && el.dataset.i === 'calColor' && el.dataset.d != null) { S.calColors ||= {}; S.calColors[el.dataset.d] = el.value; save(); refresh(); }
});

/* ---------- 백업 ---------- */
const toData = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
async function exportBackup() {
  const files = {};
  for (const k of [...new Set([...allStickers().map(s => 'img:' + s.id), ...photoKeys(), 'font', 'bg'])]) { const b = await DB.get(k); if (b) files[k] = await toData(b); }
  // v39: Supabase 설정(URL·Publishable Key·sync_key)도 백업에 함께 담는다 — 홈 화면 아이콘을 다시 추가하거나 백업을 복원해도 세 값을 다시 붙여넣지 않게.
  // 값은 이 기기 localStorage에서만 읽어 오고 저장소에는 들어가지 않는다. 셋 다 비어 있으면 항목을 넣지 않는다.
  const cfg = sbCfg();
  const out = { app: 'dot-diary', state: S, files };
  if (cfg.url || cfg.key || cfg.token) out.appleCfg = { url: cfg.url || '', key: cfg.key || '', token: cfg.token || '' };
  const file = new File([JSON.stringify(out)], `diary-${key(new Date())}.json`, {type:'application/json'});
  if (navigator.canShare?.({files:[file]})) return navigator.share({files:[file]}).catch(() => {});
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
}
/* v43: 클라우드 텍스트 백업(app_backup)에서 복원 — 글·기록 state만 되돌리고 이 기기의 사진·배경·글꼴 Blob(img:<id>·bg·font)은 지우지 않는다 */
async function cloudRestore() {
  const cfg = cloudBackupCfg();
  if (!cfg) { toast('Project URL과 Key를 먼저 입력해 주세요'); return; }
  if (!confirm('클라우드 백업으로 지금 내용을 덮어쓸까요? 사진·스티커는 이 기기에 그대로 남아요.')) return;
  try {
    const r = await fetch(`${cfg.base}/rest/v1/app_backup?id=eq.${CLOUD_BK_ID}&select=sync_key,payload,updated_at`, { headers: sbHeaders(cfg.key) });
    if (!r || r.ok !== true) throw new Error('HTTP ' + (r && r.status));
    const rows = await r.json();
    const row = Array.isArray(rows) ? rows[0] : (rows && typeof rows === 'object' ? rows : null);
    if (!row || !row.payload) { toast('복원할 클라우드 백업이 없어요'); return; }
    if (cfg.tok && String(row.sync_key || '') !== cfg.tok) { toast('동기화 토큰이 달라 복원하지 않았어요'); return; }
    const raw = (row.payload && typeof row.payload === 'object' && row.payload.state && typeof row.payload.state === 'object') ? row.payload.state : row.payload;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { toast('클라우드 백업을 읽지 못했어요'); return; }
    S = migrate(raw);
    await save(); // save()가 텍스트 자동 백업을 다시 예약하므로, 방금 받은 내용과 같으면 그 예약을 거둔다
    if (cloudBkT) { clearTimeout(cloudBkT); cloudBkT = 0; }
    cloudBackupSig = cloudBackupSigOf();
    todoPushSig = ''; scheduleTodoPush(); // 복원된 오늘의 할 일을 위젯 스냅샷에도 다시 올린다
    setBottomTint(null); setChromeTint(null);
    await applyFont(); await applyBg(); applyTheme();
    reflowShortViewport();
    refresh();
    const when = fmtWhen(row.updated_at);
    toast(`클라우드에서 복원했어요${when ? ` (${when} 백업)` : ''}`);
  } catch { toast('클라우드 백업을 불러오지 못했어요'); }
}
/* 알잘딱 가계부(dot-diary-money) 내역만 지금 일기에 안전하게 합친다 — 일기·스티커·해빗·투두·설정은 그대로 둔다 */
async function mergeMoneyBackup(data) {
  const exIn = Array.isArray(data.expenses) ? data.expenses : [], fxIn = Array.isArray(data.fixed) ? data.fixed : [];
  const haveEx = new Set((S.expenses || []).map(e => String(e.id))), haveFx = new Set((S.fixed || []).map(f => String(f.id)));
  const fxById = new Map((S.fixed || []).map(f => [String(f.id), f]));
  const addEx = [];
  for (const e of exIn) {
    if (!e || e.id == null || haveEx.has(String(e.id))) continue;
    haveEx.add(String(e.id));
    addEx.push({ id: String(e.id), date: String(e.date || '').slice(0, 10), amount: Math.max(0, Math.round(+(e.amount ?? 0) || 0)), memo: String(e.memo ?? ''), note: String(e.note ?? ''), type: e.type === 'income' || e.type === 'transfer' ? e.type : 'expense', cat: e.cat != null ? String(e.cat) : '', pay: e.pay != null ? String(e.pay) : '' });
  }
  const addFx = [], clearFx = [], seenClear = new Set();
  for (const f of fxIn) {
    if (!f || f.id == null) continue;
    const fid = String(f.id);
    if (haveFx.has(fid)) {
      const cur = fxById.get(fid);
      if (cur && cur.memo === '알잘딱 가계부에서 가져옴' && String(f.note ?? f.memo ?? '') === '' && !seenClear.has(fid)) { seenClear.add(fid); clearFx.push(cur); }
      continue;
    }
    haveFx.add(fid);
    const cycle = ['monthly', 'weekly', 'yearly'].includes(f.cycle) ? f.cycle : 'monthly';
    addFx.push({ id: String(f.id), name: String(f.title ?? f.name ?? '고정지출'), amount: Math.max(0, Math.round(+(f.amount ?? 0) || 0)), cat: f.cat != null ? String(f.cat) : '', pay: f.pay != null ? String(f.pay) : '', cycle, day: Math.max(cycle === 'weekly' ? 0 : 1, Math.min(cycle === 'weekly' ? 6 : 31, +f.day || 1)), month: Math.max(1, Math.min(12, +f.month || 1)), start: String(f.start || '').slice(0, 10), end: String(f.end || '').slice(0, 10), memo: String(f.note ?? f.memo ?? ''), paused: !!f.paused, posted: f.posted && typeof f.posted === 'object' ? f.posted : {} });
  }
  if (!addEx.length && !addFx.length) {
    if (clearFx.length) {
      clearFx.forEach(f => { f.memo = ''; });
      await save(); closeSheet(); render(); return toast(`고정지출 메모 ${clearFx.length}건을 정리했어요`);
    }
    return toast('추가할 가계부 내역이 없어요 (이미 있는 항목)');
  }
  const clearMsg = clearFx.length ? ` 기존 고정지출 메모 ${clearFx.length}건도 정리해요.` : '';
  if (!confirm(`가계부 내역 ${addEx.length}건·고정지출 ${addFx.length}건을 기존 일기·스티커는 그대로 두고 추가할까요? (같은 ID는 건너뜀)${clearMsg}`)) return;
  clearFx.forEach(f => { f.memo = ''; });
  S.expenses = [...(S.expenses || []), ...addEx];
  S.fixed = [...(S.fixed || []), ...addFx];
  await save(); closeSheet(); render(); toast(`가계부 내역 ${addEx.length}건·고정지출 ${addFx.length}건을 추가했어요` + (clearFx.length ? ` (고정지출 메모 ${clearFx.length}건 정리)` : ''));
}
/* v45: 투두메이트(dot-diary-todos) 할 일만 지금 allin에 안전하게 합친다 — 일기·스티커·다꾸·해빗·프로젝트·가계부·설정은 그대로 둔다 */
const todoCatNorm = s => String(s ?? '').replace(/^[^\w\uAC00-\uD7A3\u3131\u318E]+/, '').replace(/\s+/g, ' ').trim();
const todoTitleNorm = s => String(s ?? '').replace(/\s+/g, ' ').trim();
async function mergeTodoBackup(data) {
  const catsIn = Array.isArray(data.todoCats) ? data.todoCats : [];
  const todosIn = (data.todos && typeof data.todos === 'object' && !Array.isArray(data.todos)) ? data.todos : {};
  if (!Array.isArray(S.todoCats) || !S.todoCats.length) S.todoCats = catDefaults();
  if (!S.todos || typeof S.todos !== 'object' || Array.isArray(S.todos)) S.todos = {};
  const byId = new Map(S.todoCats.map(c => [String(c.id), c]));
  const byKey = new Map();
  for (const c of S.todoCats) { const nk = todoCatNorm(c.name); if (nk && !byKey.has(nk)) byKey.set(nk, c); }
  const catMap = new Map(), newCats = [];
  const toneOfIn = (v, i) => Number.isFinite(+v) ? Math.min(TONES.length - 1, Math.max(0, Math.round(+v))) : (i % TONES.length);
  catsIn.forEach((c, i) => {
    if (!c || typeof c !== 'object') return;
    const sid = c.id != null ? String(c.id) : '';
    const nm = String(c.name ?? '').trim() || `분류 ${i + 1}`;
    const nk = todoCatNorm(nm);
    let hit = sid ? byId.get(sid) : null;
    if (!hit && nk) hit = byKey.get(nk) || null;
    if (hit) { if (sid) catMap.set(sid, hit.id); return; }
    let nid = sid || ('tm-cat-' + uid());
    while (byId.has(nid)) nid = 'tm-cat-' + uid();
    const nc = { id: nid, name: nm, tone: toneOfIn(c.tone, S.todoCats.length) };
    // v46: 새로 추가되는 카테고리의 보관 표시(archived:true)는 그대로 살린다. 기존 카테고리의 archived는 건드리지 않는다.
    if (c.archived === true) nc.archived = true;
    newCats.push(nc); byId.set(nid, nc); if (nk) byKey.set(nk, nc);
    if (sid) catMap.set(sid, nid);
  });
  const fallbackCat = S.todoCats[0].id;
  const pending = []; let added = 0, skipped = 0;
  for (const rawDate of Object.keys(todosIn)) {
    const list = todosIn[rawDate];
    if (!Array.isArray(list)) continue;
    const d = String(rawDate).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const cur = Array.isArray(S.todos[d]) ? S.todos[d] : [];
    const ids = new Set(cur.map(x => String(x && x.id)));
    const titles = new Set(cur.map(x => todoTitleNorm(x && x.t)));
    for (const it of list) {
      if (!it || typeof it !== 'object') { skipped++; continue; }
      const title = String(it.t ?? '').trim();
      const nt = todoTitleNorm(title);
      if (!nt) { skipped++; continue; }
      const id = it.id != null ? String(it.id) : '';
      if ((id && ids.has(id)) || titles.has(nt)) { skipped++; continue; }
      const scat = it.cat != null ? String(it.cat) : '';
      const catId = catMap.get(scat) || (byId.has(scat) ? byId.get(scat).id : fallbackCat);
      const nid = id || ('tm-' + d + '-' + uid());
      pending.push({ d, item: { id: nid, t: title, done: !!it.done, cat: catId, memo: '', photoId: '', subtasks: [] } });
      ids.add(nid); titles.add(nt); added++;
    }
  }
  if (!added && !newCats.length) return toast('추가할 투두가 없어요 (이미 있는 항목)');
  const msg = `투두메이트 할 일 ${added}건${newCats.length ? `(새 카테고리 ${newCats.length}개)` : ''}을 기존 일기·스티커·가계부는 그대로 두고 추가할까요? (같은 ID·제목은 건너뜀)`;
  if (!confirm(msg)) return;
  if (newCats.length) S.todoCats = [...S.todoCats, ...newCats];
  for (const { d, item } of pending) (S.todos[d] ||= []).push(item);
  await save();
  scheduleTodoPush();
  closeSheet();
  reflowShortViewport();
  render();
  toast(`투두메이트 가져오기 완료: 추가 ${added}건 · 중복 건너뜀 ${skipped}건 · 새 카테고리 ${newCats.length}개`);
}
async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app === 'dot-diary-money') return mergeMoneyBackup(data);
    if (data.app === 'dot-diary-todos') return mergeTodoBackup(data);
    if (data.app === 'dot-diary-diaries') return mergeDiaryBackup(data);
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
    await save();
    // v37 보정: 백업을 불러온 직후에도 부팅과 똑같이 테마·배경·화면 높이 판별·스티커 자리를 다시 계산한다.
    // 이전 배경의 하단 띠(--bg-bot)·상단 틴트(--top-tint)가 남지 않게 지우고 새 배경으로 다시 샘플링한다.
    setBottomTint(null); setChromeTint(null);
    await applyFont(); await applyBg(); applyTheme(); closeSheet(); render();
    // v39: 백업에 담긴 Supabase 설정(appleCfg)이 있으면 되살린다 — 없으면 기존 sbCfg()는 절대 건드리지 않는다.
    const ac = (data.appleCfg && typeof data.appleCfg === 'object') ? { url: String(data.appleCfg.url || '').trim(), key: String(data.appleCfg.key || '').trim(), token: String(data.appleCfg.token || '').trim() } : null;
    const restoreCfg = !!(ac && (ac.url || ac.key || ac.token));
    if (restoreCfg) { sbSaveCfg({ ...sbCfg(), url: ac.url, key: ac.key, token: ac.token }); lastAutoSync = 0; lastQeSync = 0; } // 30초 쿨다운을 풀어 복원 직후 바로 다시 불러오게
    if (restoreCfg) todoPushSig = ''; // v40: 복원한 설정으로 위젯 스냅샷도 바로 다시 올리도록 서명 캐시를 비운다
    reflowShortViewport(); // html.vshort를 다시 잰다 — 백업 직후 v35처럼 아래 여백이 벌어지던 문제 방지
    scheduleTodoPush(); // 복원된 오늘의 할 일을 위젯 스냅샷에도 바로 올린다 (save()에서 이미 예약됐어도 안전)
    if (restoreCfg) { // 복원한 설정으로 애플 캘린더·뒷면탭 지출을 조용히 곧바로 다시 불러온다
      await appleSync({ silent: true });
      await quickExpenseSync();
    }
  } catch { alert('백업 파일을 읽지 못했어요.'); }
}

/* v49: 데이그램(.txt) 백업 파서 — '** Month D Weekday YYYY **' 헤더와 본문을 날짜별(YYYY-MM-DD)로 모은다.
   · 헤더 앞뒤 구조용 빈 줄만 걷어 내고 본문 줄바꿈·기호는 그대로 · 빈 본문 날짜는 넣지 않음
   · 같은 날짜가 여러 항목이면 파일 순서대로 '\n\n'로 합치고(이미 포함된 같은 내용은 제외) · 날짜 오름차순 */
const DG_MONTHS = {January:1, February:2, March:3, April:4, May:5, June:6, July:7, August:8, September:9, October:10, November:11, December:12};
const DG_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function parseDaygramTxt(raw) {
  const text = String(raw ?? '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const HDR = /^\*\* ([A-Za-z]+) (\d{1,2}) ([A-Za-z]+) (\d{4}) \*\*$/;
  const entries = {};
  let cur = null;
  const flush = () => {
    if (!cur) return;
    const seg = cur.lines; let a = 0, b = seg.length;
    while (a < b && !seg[a].trim()) a++;
    while (b > a && !seg[b - 1].trim()) b--;
    if (b > a) {
      const body = seg.slice(a, b).join('\n');
      const d = cur.date;
      if (entries[d] == null) entries[d] = body;
      else {
        const nb = diaryNorm(body);
        if (nb && !diaryNorm(entries[d]).includes(nb)) entries[d] = entries[d].replace(/\s+$/, '') + '\n\n' + body;
      }
    }
    cur = null;
  };
  for (const ln of lines) {
    const m = HDR.exec(ln);
    if (m) {
      const mo = DG_MONTHS[m[1]], day = +m[2], y = +m[4];
      const dt = mo ? new Date(y, mo - 1, day) : null;
      if (dt && dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === day && DG_WEEKDAYS[dt.getDay()] === m[3]) {
        flush();
        cur = { date: key(dt), lines: [] };
        continue;
      }
    }
    if (cur) cur.lines.push(ln);
  }
  flush();
  const sorted = {};
  for (const d of Object.keys(entries).sort()) sorted[d] = entries[d];
  return { app: 'dot-diary-diaries', version: 1, source: 'daygram', entries: sorted };
}
/* v49: 데이그램 일기 백업(dot-diary-diaries)만 지금 allin 일기에 안전하게 합친다 — 기존 일기·스티커·다꾸·해빗·투두·프로젝트·가계부·설정은 그대로 둔다.
   · 일기 본문은 S.diary[날짜] 문자열 그대로 두고, 마지막으로 데이그램에서 가져온 원문 스냅샷(dgText)은 S.diaryDg[날짜]에 함께 저장한다(기존 화면·백업과 100% 호환)
   · 없는 날짜 → 새 일기(본문=newDg, dgText=newDg)
   · 있는 날짜 + oldDg 있음: normalize(newDg)===normalize(oldDg) → 건너뜀 / 본문이 oldDg뿐 → newDg로 교체 /
       본문이 'allin 글 + \n\n + oldDg'로 끝남 → 꼬리(oldDg)만 newDg로 교체(앞의 allin 글은 그대로) /
       그 밖에 allin에서 직접 고친 글 → 보존하고, 이미 포함돼 있으면 dgText만 기록·아니면 뒤에 '\n\n'+newDg 이어 붙임
   · 있는 날짜 + dgText 없음: 이미 포함돼 있으면 dgText만 기록, 아니면 '\n\n'+newDg 이어 붙임 */
const diaryNorm = s => String(s ?? '').replace(/\r\n?/g, '\n').replace(/\s+/g, ' ').trim();
const diaryTextN = s => String(s ?? '').replace(/\r\n?/g, '\n');
const diaryBodyIn = s => diaryTextN(s).replace(/^\n+|\n+$/g, '');
function diaryDateOk(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const dt = date(d);
  return !isNaN(dt) && key(dt) === d;
}
async function mergeDiaryBackup(data) {
  const src = (data.entries && typeof data.entries === 'object' && !Array.isArray(data.entries)) ? data.entries : {};
  if (!S.diary || typeof S.diary !== 'object' || Array.isArray(S.diary)) S.diary = {};
  if (!S.diaryDg || typeof S.diaryDg !== 'object' || Array.isArray(S.diaryDg)) S.diaryDg = {};
  const addOps = [], updOps = [], appOps = [], metaOps = [];
  let skipped = 0;
  for (const d of Object.keys(src).filter(diaryDateOk).sort()) {
    const newDg = diaryBodyIn(src[d]);
    if (!newDg.trim()) { skipped++; continue; }
    const nNew = diaryNorm(newDg);
    const curText = S.diary[d] != null ? String(S.diary[d]) : '';
    const oldDg = (S.diaryDg[d] != null && String(S.diaryDg[d]).trim()) ? diaryBodyIn(S.diaryDg[d]) : '';
    if (!curText.trim()) { addOps.push([d, newDg]); continue; }
    const curTrim = diaryTextN(curText).replace(/\s+$/, '');
    const nCur = diaryNorm(curText);
    if (oldDg) {
      if (nNew === diaryNorm(oldDg)) { skipped++; continue; }
      if (nCur === diaryNorm(oldDg)) { updOps.push([d, newDg, newDg]); continue; }
      const tail = '\n\n' + oldDg.replace(/\s+$/, '');
      if (curTrim.endsWith(tail)) {
        const head = curTrim.slice(0, curTrim.length - tail.length);
        updOps.push([d, head.trim() ? head + '\n\n' + newDg : newDg, newDg]);
        continue;
      }
      if (nCur.includes(nNew)) { metaOps.push([d, newDg]); skipped++; continue; }
      appOps.push([d, curTrim + '\n\n' + newDg, newDg]);
      continue;
    }
    if (nCur.includes(nNew)) { metaOps.push([d, newDg]); skipped++; continue; }
    appOps.push([d, curTrim + '\n\n' + newDg, newDg]);
  }
  if (!addOps.length && !updOps.length && !appOps.length) {
    if (metaOps.length) {
      for (const [d, dg] of metaOps) S.diaryDg[d] = dg;
      await save();
      closeSheet();
      reflowShortViewport();
      render();
      return toast(`데이그램 일기 확인 완료: 추가 0일 · 업데이트 0일 · 이어붙임 0일 · 중복 건너뜀 ${skipped}일`);
    }
    return toast('추가할 일기가 없어요 (이미 있는 항목)');
  }
  const msg = `데이그램 일기: 새로 추가 ${addOps.length}일 · 업데이트 ${updOps.length}일 · 이어붙임 ${appOps.length}일 · 중복 건너뜀 ${skipped}일 — 기존 일기·스티커·가계부·투두는 그대로 두고 반영할까요?`;
  if (!confirm(msg)) return;
  for (const [d, dg] of addOps) { S.diary[d] = dg; S.diaryDg[d] = dg; }
  for (const [d, txt, dg] of updOps) { S.diary[d] = txt; S.diaryDg[d] = dg; }
  for (const [d, txt, dg] of appOps) { S.diary[d] = txt; S.diaryDg[d] = dg; }
  for (const [d, dg] of metaOps) S.diaryDg[d] = dg;
  await save();
  closeSheet();
  reflowShortViewport();
  render();
  toast(`데이그램 일기 가져오기 완료: 추가 ${addOps.length}일 · 업데이트 ${updOps.length}일 · 이어붙임 ${appOps.length}일 · 중복 건너뜀 ${skipped}일`);
}
async function importDaygramFile(file) {
  try {
    const data = parseDaygramTxt(await file.text());
    if (!Object.keys(data.entries).length) return alert('데이그램 일기를 찾지 못했어요. 데이그램에서 내보낸 .txt 파일인지 확인해 주세요.');
    return mergeDiaryBackup(data);
  } catch { alert('데이그램 파일을 읽지 못했어요.'); }
}

function migrate(data) {
  data = data && typeof data === 'object' ? data : {};
  const next = {...fresh(), ...data};
  next.diary = (next.diary && typeof next.diary === 'object' && !Array.isArray(next.diary)) ? next.diary : {};
  next.diaryDg = (next.diaryDg && typeof next.diaryDg === 'object' && !Array.isArray(next.diaryDg)) ? next.diaryDg : {};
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
  /* v32: 할 일에 memo·photoId·subtasks, 접힌 카테고리 목록(todoCollapsed)을 안전하게 채운다 */
  next.todoCollapsed = (next.todoCollapsed && typeof next.todoCollapsed === 'object' && !Array.isArray(next.todoCollapsed)) ? next.todoCollapsed : {};
  /* v37: 단축어 지출(quick_expenses)로 이미 가져온 id 목록 — 앱에서 지운 항목이 다시 살아나지 않게 */
  next.qeSeen = (Array.isArray(next.qeSeen) ? next.qeSeen : []).filter(id => typeof id === 'string' && id).slice(-500);
  next.todos = (next.todos && typeof next.todos === 'object' && !Array.isArray(next.todos)) ? next.todos : {};
  for (const tk of Object.keys(next.todos)) {
    if (!Array.isArray(next.todos[tk])) { delete next.todos[tk]; continue; }
    next.todos[tk] = next.todos[tk].filter(t => t && typeof t === 'object').map(t => {
      if (!t.id) t.id = uid();
      t.t = String(t.t ?? '');
      t.done = !!t.done;
      if (!t.cat || !next.todoCats.some(c => c.id === t.cat)) t.cat = next.todoCats[0].id;
      t.memo = String(t.memo || '');
      t.photoId = t.photoId ? String(t.photoId) : '';
      t.subtasks = (Array.isArray(t.subtasks) ? t.subtasks : []).filter(s => s && typeof s === 'object').map(s => ({ id: s.id || uid(), text: String(s.text ?? ''), done: !!s.done }));
      return t;
    });
  }
  next.habits = Array.isArray(next.habits) ? next.habits : [];
  next.habits.forEach((h, i) => {
    h.marks = h.marks || {};
    h.notes = h.notes || {};
    for (const nk of Object.keys(h.notes)) {
      const nt = h.notes[nk];
      if (!nt || typeof nt !== 'object' || Array.isArray(nt)) { delete h.notes[nk]; continue; }
      if (nt.photoId != null) nt.photoId = String(nt.photoId);
    }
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
  /* 가계부 마이그레이션: 기존 {day, amt, memo, every, end} 레코드를 새 형식으로 옮기고 유실·중복이 없게 */
  const mdef = moneyCatDefaults();
  next.moneyCats = (next.moneyCats && Array.isArray(next.moneyCats.expense) && Array.isArray(next.moneyCats.income) && next.moneyCats.expense.length && next.moneyCats.income.length) ? next.moneyCats : mdef;
  next.moneyCats.expense = next.moneyCats.expense.filter(c => c && c.name).map(c => ({ id: c.id || uid(), name: String(c.name) }));
  next.moneyCats.income = next.moneyCats.income.filter(c => c && c.name).map(c => ({ id: c.id || uid(), name: String(c.name) }));
  if (!next.moneyCats.expense.length) next.moneyCats.expense = mdef.expense;
  if (!next.moneyCats.income.length) next.moneyCats.income = mdef.income;
  next.moneyAssets = (Array.isArray(next.moneyAssets) && next.moneyAssets.length ? next.moneyAssets : assetDefaults()).filter(a => a && a.name).map(a => ({ id: a.id || uid(), name: String(a.name) }));
  if (!next.moneyAssets.length) next.moneyAssets = assetDefaults();
  next.fixed = Array.isArray(next.fixed) ? next.fixed : [];
  next.calColors = (next.calColors && typeof next.calColors === 'object') ? next.calColors : {};
  /* 프로젝트: 없거나 깨져 들어와도 기존 데이터 영향 없이 안전하게 기본값을 채운다 */
  next.projects = (Array.isArray(next.projects) ? next.projects : []).filter(p => p && typeof p === 'object').map((p, i) => {
    const num = (v, d) => (v != null && v !== '' && Number.isFinite(+v)) ? +v : d;
    if (!p.id) p.id = uid();
    p.title = String(p.title || '');
    p.emoji = p.emoji || guessProjectEmoji(p.title, i);
    p.status = (p.status === 'doing' || p.status === 'done') ? p.status : 'todo';
    p.start = pIsDate(p.start) ? p.start : '';
    p.end = pIsDate(p.end) ? p.end : '';
    p.mode = (p.mode === 'metric' || p.mode === 'note') ? p.mode : 'check';
    const mt = (p.metric && typeof p.metric === 'object') ? p.metric : {};
    p.metric = { startVal: (mt.startVal != null && mt.startVal !== '' && Number.isFinite(+mt.startVal)) ? +mt.startVal : null, current: num(mt.current, 0), target: num(mt.target, 0), unit: String(mt.unit || '') };
    p.steps = (Array.isArray(p.steps) ? p.steps : []).filter(s => s && typeof s === 'object').map(s => ({ id: s.id || uid(), text: String(s.text || ''), done: !!s.done, memo: String(s.memo || ''), logId: s.logId || null }));
    p.logs = (Array.isArray(p.logs) ? p.logs : []).filter(l => l && typeof l === 'object' && l.text != null).map(l => ({ id: l.id || uid(), date: pIsDate(l.date) ? l.date : key(new Date()), text: String(l.text) }));
    p.note = String(p.note || '');
    p.createdAt = num(p.createdAt, Date.now());
    p.completedAt = (p.status === 'done') ? num(p.completedAt, p.createdAt) : null;
    return p;
  });
  next.bgMode = ['card', 'blur', 'full'].includes(next.bgMode) ? next.bgMode : 'card';
  next.bgBlur = Math.max(0, Math.min(20, data.bgBlur != null && Number.isFinite(+data.bgBlur) ? +data.bgBlur : 8));
  if (data.bgAlpha == null && data.dim != null && Number.isFinite(+data.dim)) next.bgAlpha = Math.max(30, Math.min(95, 100 - (+data.dim))); // 예전 '흰색 덮개'(dim) → 톤/카드 불투명도로 이전
  next.bgAlpha = Math.max(30, Math.min(95, Number.isFinite(+next.bgAlpha) ? +next.bgAlpha : 78));
  next.theme = data.theme === 'neu' || (next.ui && next.ui.theme === 'neu') ? 'neu' : 'flat';
  (next.plans || []).forEach(p => { if (!['tape', 'arrow'].includes(p.style)) p.style = 'tape'; });
  next.fixed.forEach(f => {
    f.posted ||= {}; f.paused = !!f.paused;
    f.cycle = ['monthly', 'weekly', 'yearly'].includes(f.cycle) ? f.cycle : 'monthly';
    f.day = Math.max(1, +f.day || 1); f.month = Math.max(1, Math.min(12, +f.month || 1));
    f.amount = Math.round(+f.amount || 0); f.cat = f.cat || ''; f.pay = f.pay || ''; f.memo = f.memo || ''; f.start = f.start || ''; f.end = f.end || '';
  });
  next.budget = Math.max(0, Math.round(+next.budget || 0));
  const mcExp = next.moneyCats.expense, mcInc = next.moneyCats.income;
  const etcOf = list => (list.find(c => c.name === '기타') || list[list.length - 1]).id;
  const srcExp = Array.isArray(next.expenses) ? next.expenses : [];
  const outExp = [];
  const normK = v => { const s = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''; };
  for (const e of srcExp) {
    if (!e || typeof e !== 'object') continue;
    const amount = Math.max(0, Math.round(+(e.amount ?? e.amt ?? 0) || 0));
    const memo = String(e.memo ?? e.content ?? '').slice(0, 120);
    const note = String(e.note ?? '').slice(0, 200);
    const dateK = normK(e.date ?? e.day) || key(new Date());
    const type = e.type === 'income' || e.type === 'transfer' ? e.type : 'expense';
    const list = type === 'income' ? mcInc : mcExp;
    const cat = type === 'transfer' ? '' : (list.some(c => c.id === e.cat) ? e.cat : etcOf(list));
    const pay = e.pay != null ? String(e.pay) : '';
    const base = { id: e.id || uid(), type, amount, memo, note, date: dateK, cat, pay, fixedId: e.fixedId || '' };
    outExp.push(base);
    // 구형 반복 레코드(every: 매주/매월)는 고정지출로 옮기고, 지난 달 발생분을 실내역으로 펼져 과거 합계가 그대로 유지되게 함
    if (e.every && !e.fixedId) {
      const s = date(dateK), cyc = e.every === '매주' ? 'weekly' : 'monthly';
      const today = new Date(), endK = e.end ? normK(e.end) : '', endD = endK ? date(endK) : today;
      const f = { id: uid(), name: memo || '고정지출', amount, cat, pay, cycle: cyc, day: cyc === 'weekly' ? s.getDay() : s.getDate(), month: s.getMonth() + 1, start: dateK, end: endK, memo: note, paused: false, posted: {} };
      const occ = [];
      if (cyc === 'monthly') {
        let y = s.getFullYear(), m = s.getMonth(); const lim = endD.getFullYear() * 12 + endD.getMonth();
        for (let guard = 0; y * 12 + m <= lim && guard < 120; guard++) {
          const k = key(new Date(y, m, Math.min(s.getDate(), new Date(y, m + 1, 0).getDate())));
          if (k >= dateK && (!endK || k <= endK) && k !== dateK) occ.push(k);
          m++; if (m > 11) { m = 0; y++; }
        }
      } else {
        for (let d = add(s, 7), guard = 0; d <= endD && guard < 520; d = add(d, 7), guard++) { const k = key(d); if (!endK || k <= endK) occ.push(k); }
      }
      for (const k of occ) { outExp.push({ ...base, id: uid(), date: k, fixedId: f.id }); f.posted[k.slice(0, 7)] = true; }
      f.posted[dateK.slice(0, 7)] = true;
      base.fixedId = f.id;
      next.fixed.push(f);
    }
  }
  next.expenses = outExp;
  return next;
}

/* ---------- 입력 ---------- */
const actions = {
  tab(v, el) {
    if (deco) setDeco(false);
    tab = v; cursor = new Date(); openDay = null; todoAddCat = null; memoDraft = null; setUrlHash(v); render();
    const m = $('#main'); m.scrollTop = 0;
    const s = el?.dataset.s;
    if (s) requestAnimationFrame(() => document.getElementById(s)?.scrollIntoView({block:'start', behavior:'smooth'}));
  },
  back() {
    if (deco) setDeco(false);
    if (tab === 'day') { cursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1); tab = 'diary'; }
    else tab = 'home';
    openDay = null; setUrlHash(tab); render(); $('#main').scrollTop = 0;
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
    else if (tab === 'money') { cursor = new Date(cursor.getFullYear(), cursor.getMonth() + +v, 1); moneyCalSel = ''; }
    else cursor = add(cursor, +v);
    openDay = null; render();
  },
  today() { cursor = new Date(); openDay = null; moneyCalSel = ''; render(); },
  plan(v, el, e) {
    if (e && e.stopPropagation) e.stopPropagation();
    const p = S.plans.find(x => x.id === v); if (!p) return;
    const ci = Math.max(0, Math.min(COLORS.length - 1, +p.color || 0));
    showEvPop({ kind: 'plan', id: p.id, title: p.title, color: COLORS[ci], when: planWhen(p), memo: p.memo || '' }, el);
  },
  ev(v, el, e) {
    if (e && e.stopPropagation) e.stopPropagation();
    const a = (S.appleEvents || []).find(x => x.id === v); if (!a) return;
    const sp = appleSpan(a); if (!sp) return;
    showEvPop({ kind: 'apple', id: a.id, title: a.title, color: appleCalColor(a.calendar_name, appleCalNames()), when: appleWhenFull(a, sp), memo: '', cal: a.calendar_name || '' }, el);
  },
  planEdit(v) { hidePop(); showSheet(() => { const p = S.plans.find(x => x.id === v); return `${title('일정 수정', '<button data-a="close">닫기</button>')}${p ? planForm(p.start, p) : ''}`; }); },
  planDel(v) { S.plans = S.plans.filter(p => p.id !== v); save(); hidePop(); refresh(); },
  newText() { showSheet(textSheet(uid())); },
  editText() { showSheet(textSheet(sel)); },
  ink() { const s = curList().find(x => x.id === sel); if (!s) return; s.ink = ((s.ink || 0) + 1) % INKS.length; save(); place(s); },
  pickBg() { $('#fBg').click(); },
  async noBg() { await DB.del('bg'); await applyBg(); },
  open(v) { openDay = v || null; render(); if (openDay) document.querySelector('.entry.open')?.scrollIntoView({block:'nearest'}); },
  day(v) { showSheet(daySheet(v)); },
  settings() { if (deco) setDeco(false); showSheet(settingsSheet); },
  close() { closeSheet(); render(); },
  todo(v, el) { const t = S.todos[el.dataset.d].find(x => x.id === v); t.done = !t.done; save(); refresh(); },
  todoDel(v, el) {
    const k = el.dataset.d, arr = S.todos[k] || [], t = arr.find(x => x.id === v);
    if (t && t.photoId) delPhotoBlob(t.photoId);
    S.todos[k] = arr.filter(x => x.id !== v); save(); refresh();
  },
  /* 해빗 */
  hToggle(v, el) { const h = S.habits.find(x => x.id === v); if (!h) return; const k = el.dataset.d; h.marks ||= {}; h.marks[k] = h.marks[k] === 1 ? 0 : 1; save(); refresh(); },
  hView(v) { S.ui ||= {}; S.ui.habitView = v === 'week' ? 'week' : 'month'; save(); render(); },
  hNew() { showSheet(() => habFormSheet('')); },
  hMenu(v) { showSheet(() => habMenuSheet(v)); },
  hEdit(v) { showSheet(() => habFormSheet(v)); },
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
    const n = h.notes && h.notes[el.dataset.d];
    if (n && n.photoId) delPhotoBlob(n.photoId);
    if (h.notes) delete h.notes[el.dataset.d];
    save(); memoDraft = null; closeSheet(); render(); toast('기록을 지웠어요');
  },
  hStamp(v, el) { openMemo(el.dataset.h || v, el.dataset.d); },
  hPhotoPick(v, el) {
    const h = el.dataset.h || v, k = el.dataset.d; if (!h || !k) return;
    photoTarget = { kind: 'habit', h, k };
    const inp = $('#fPhoto'); if (inp) { try { inp.value = ''; } catch {} if (inp.click) inp.click(); }
  },
  hPhotoDel(v, el) {
    const h = S.habits.find(x => x.id === (el.dataset.h || v)); if (!h) return;
    const k = el.dataset.d, n = (h.notes || {})[k];
    if (n && n.photoId) { const pid = n.photoId; delPhotoBlob(pid); delete n.photoId; }
    if (n && !n.memo && n.val == null) delete h.notes[k];
    if (memoDraft && memoDraft.id === h.id && memoDraft.k === k) memoDraft.photoId = '';
    save(); refresh(); toast('사진을 지웠어요');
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
      row.style.opacity = fold ? '0' : '';
      row.toggleAttribute('inert', fold);
      if (fold) row.setAttribute('aria-hidden', 'true'); else row.removeAttribute('aria-hidden');
    });
    const cal = w.closest ? w.closest('.tcal') : null;
    if (cal) cal.classList.toggle('open', todoCalOpen);
    const tt = document.querySelector('#tTitle'); if (tt) tt.textContent = tTitleText();
    const mb = document.querySelector('.tmonth');
    if (mb) { mb.classList.toggle('on', todoCalOpen); mb.setAttribute('aria-expanded', String(todoCalOpen)); }
    const m = cursor.getMonth();
    document.querySelectorAll('.tcday').forEach(c => { if (c.classList) c.classList.toggle('out', todoCalOpen && date(c.dataset.v).getMonth() !== m); });
    document.querySelectorAll('.tbar-r [data-a="tNav"]').forEach(b => b.setAttribute('aria-label', (+b.dataset.v < 0 ? '이전 ' : '다음 ') + (todoCalOpen ? '달' : '주')));
  },
  tFilter(v) { todoFilter = v === 'left' ? 'left' : 'all'; render(); },
  tCatOpen(v) {
    if (S.todoCollapsed && S.todoCollapsed[v]) delete S.todoCollapsed[v];
    todoAddCat = todoAddCat === v ? null : v;
    render();
    // v40: iOS 가상 키보드 팝업 — 예전처럼 setTimeout(40ms) 뒤에 focus() 하면 사용자 제스처가 끝난 뒤라 키보드가 안 올라온다.
    // render()가 방금 DOM에 넣은 입력칸을 같은 click 스택 안에서 곧바로(동기로) focus() 해야 탭 한 번에 입력·키보드가 바로 뜬다.
    if (todoAddCat) {
      const i = $('#taddInput');
      if (i && i.focus) {
        try { i.focus({ preventScroll: true }); } catch { try { i.focus(); } catch {} }
        // 키보드가 올라온 뒤 입력칸이 보이도록 — focus 다음에 부드럽게 가까운 위치로만 스크롤
        if (i.scrollIntoView) { try { i.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch {} }
      }
    }
  },
  tCatToggle(v) {
    S.todoCollapsed ||= {};
    const col = !S.todoCollapsed[v];
    if (col) S.todoCollapsed[v] = true; else delete S.todoCollapsed[v];
    save();
    const sec = document.querySelector(`.tcat[data-c="${v}"]`);
    if (sec && sec.classList && sec.querySelector) {
      sec.classList.toggle('col', col);
      const btn = sec.querySelector('.tcat-toggle');
      if (btn) btn.setAttribute('aria-expanded', String(!col));
    } else render();
  },
  tCatAdd() { showSheet(() => catFormSheet(null)); },
  /* v47: 카테고리 편집 모달은 카테고리 이름 꾹 누르기(롱프레스)·우클릭으로, ⋯ 버튼은 리스트 메뉴로 */
  tCatEdit(v) { if (!v) return; showSheet(() => catFormSheet(v)); },
  tCatMenu(v) {
    const k = key(cursor), d = date(k);
    lmCtx = { k, catId: v, view: 'menu', mode: 'move', y: d.getFullYear(), m: d.getMonth(), sel: '' };
    showSheet(() => listMenuSheet(k, v));
  },
  /* v48: 리스트 메뉴 4종 — 1) 미완료 내일 이동 2) 미완료 다른 날 이동(달력) 3) 미완료 복사(달력) 4) 모든 할 일 복사(달력) */
  lmTomorrow() {
    if (!lmCtx) return;
    const { k, catId } = lmCtx;
    if (!lmUndone(k, catId)) return toast('옮길 미완료 할 일이 없어요');
    const nk = key(add(date(k), 1));
    const n = moveUndoneTodos(k, catId, nk);
    save(); closeSheet(); render();
    const nd = date(nk); toast(`미완료 ${n}개를 ${nd.getMonth() + 1}.${nd.getDate()}로 옮겼어요`);
  },
  lmCalOpen() {
    if (!lmCtx) return;
    if (!lmUndone(lmCtx.k, lmCtx.catId)) return toast('옮길 미완료 할 일이 없어요');
    lmCtx.mode = 'move'; lmCtx.view = 'cal'; lmCtx.sel = '';
    repaintPanel();
  },
  /* v48: 3) 미완료 할 일 복사 — 미니 달력을 열어 날짜를 고르면 미완료만 다른 날로 복사 */
  lmCopyUndoneOpen() {
    if (!lmCtx) return;
    if (!lmUndone(lmCtx.k, lmCtx.catId)) return toast('복사할 미완료 할 일이 없어요');
    lmCtx.mode = 'copyUndone'; lmCtx.view = 'cal'; lmCtx.sel = '';
    repaintPanel();
  },
  /* v48: 4) 모든 할 일 복사 — 미니 달력을 열어 날짜를 고르면 완료·미완료 모두(원래 순서) 다른 날로 복사 */
  lmCopyAllOpen() {
    if (!lmCtx) return;
    if (!lmItems(lmCtx.k, lmCtx.catId).length) return toast('복사할 할 일이 없어요');
    lmCtx.mode = 'copyAll'; lmCtx.view = 'cal'; lmCtx.sel = '';
    repaintPanel();
  },
  lmCalBack() { if (!lmCtx) return; lmCtx.view = 'menu'; lmCtx.mode = 'move'; lmCtx.sel = ''; repaintPanel(); },
  lmCalNav(v) {
    if (!lmCtx) return;
    lmCtx.m += (+v);
    if (lmCtx.m < 0) { lmCtx.m = 11; lmCtx.y--; }
    if (lmCtx.m > 11) { lmCtx.m = 0; lmCtx.y++; }
    repaintPanel();
  },
  lmCalPick(v) {
    if (!lmCtx || !v) return;
    lmCtx.sel = v;
    const d = date(v); lmCtx.y = d.getFullYear(); lmCtx.m = d.getMonth();
    repaintPanel();
  },
  lmCheck() {
    if (!lmCtx) return;
    const { k, catId, sel } = lmCtx;
    const mode = lmModeOf(lmCtx.mode), copy = mode !== 'move';
    if (!sel) return toast(copy ? '복사할 날짜를 골라 주세요' : '옮길 날짜를 골라 주세요');
    if (sel === k) return toast('지금 보고 있는 날짜예요 — 다른 날을 골라 주세요');
    if (copy) {
      const which = mode === 'copyAll' ? 'all' : 'undone';
      if (!lmCountFor(k, catId, mode)) return toast(which === 'all' ? '복사할 할 일이 없어요' : '복사할 미완료 할 일이 없어요');
      const n = copyTodos(k, catId, sel, which);
      save(); closeSheet(); render();
      toast(`${which === 'all' ? '할 일' : '미완료'} ${n}개를 ${lmDayLabel(sel)}로 복사했어요`);
      return;
    }
    if (!lmUndone(k, catId)) return toast('옮길 미완료 할 일이 없어요');
    const n = moveUndoneTodos(k, catId, sel);
    save(); closeSheet(); render();
    toast(`미완료 ${n}개를 ${lmDayLabel(sel)}로 옮겼어요`);
  },
  /* v48: 달력 시트 하단 '텍스트로 복사' 보조 버튼 — 미완료 복사는 미완료 제목만, 모든 할 일 복사는 완료 포함 전체 제목을 줄바꿈으로 클립보드에 */
  lmTextCopy() {
    if (!lmCtx) return;
    const { k, catId } = lmCtx;
    const all = lmModeOf(lmCtx.mode) === 'copyAll';
    const items = lmItems(k, catId).filter(t => all || !t.done);
    if (!items.length) return toast(all ? '복사할 할 일이 없어요' : '복사할 미완료 할 일이 없어요');
    const text = items.map(t => t.t).join('\n');
    return copyPlainText(text).then(ok => {
      if (ok) toast(`${items.length}개 할 일을 텍스트로 복사했어요`);
      else toast('복사하지 못했어요 — 다시 시도해 주세요');
      return ok;
    });
  },
  /* v46: 카테고리 보관·해제 — archived 플래그만 바꾸고 할 일은 하나도 건드리지 않는다 */
  tArchToggle() { tArchOpen = !tArchOpen; render(); },
  tCatArchive(v) {
    const c = S.todoCats.find(x => x.id === v); if (!c) return;
    c.archived = true; save(); closeSheet(); render();
    toast('카테고리를 보관했어요 · 할 일 기록은 그대로 남아요');
  },
  tCatUnarchive(v) {
    const c = S.todoCats.find(x => x.id === v); if (!c) return;
    c.archived = false; save(); closeSheet(); render();
    toast('보관을 해제했어요');
  },
  catDel(v) {
    if (S.todoCats.length <= 1) return toast('카테고리는 하나 이상 있어야 해요');
    const c = S.todoCats.find(x => x.id === v); if (!c) return;
    const n = Object.values(S.todos).flat().filter(t => catOf(t) === v).length;
    if (!confirm(`'${c.name}' 카테고리를 삭제하면 안에 있는 할 일 ${n}개도 함께 삭제돼요. 기록을 남기려면 '카테고리 보관'을 써 주세요.`)) return;
    for (const k of Object.keys(S.todos)) {
      for (const t of S.todos[k]) if (catOf(t) === v && t.photoId) delPhotoBlob(t.photoId);
      S.todos[k] = S.todos[k].filter(t => catOf(t) !== v);
    }
    S.todoCats = S.todoCats.filter(x => x.id !== v);
    if (S.todoCollapsed) delete S.todoCollapsed[v];
    save(); closeSheet(); render(); toast('카테고리를 삭제했어요');
  },
  tToggle(v, el) { cancelTodoTap(); const k = el.dataset.d, t = (S.todos[k] || []).find(x => x.id === v); if (!t) return; t.done = !t.done; save(); refresh(); },
  /* v44: 할 일 글씨 한 번 탭 → 250ms 뒤 상세 시트(tOpen과 동일), 두 번 탭(더블클릭·더블탭) → 그 자리에서 제목 인라인 편집.
     체크박스(tToggle)·⋯(tMenu)는 이 지연과 무관하게 즉시 동작한다. */
  tTap(v, el) {
    const d = (el && el.dataset && el.dataset.d) || '';
    if (tEdit) return;
    if (tTapT && tTapSig === d + '|' + v) { tInlineOpen(d, v); return; }
    cancelTodoTap();
    tTapSig = d + '|' + v;
    tTapT = setTimeout(() => { tTapT = 0; tTapSig = ''; subOpen = null; showSheet(() => todoDetailSheet(d, v)); }, TODO_TAP_DELAY);
  },
  /* v50: 홈 to do 카드의 할 일 글씨 두 번 탭/더블클릭 → 홈 카드 안에서 그 자리 인라인 편집. 한 번 탭은 아무 일도 하지 않는다. */
  hTTap(v, el) {
    const d = (el && el.dataset && el.dataset.d) || '';
    if (tEdit) return;
    const sig = d + '|' + v, now = Date.now();
    if (homeTapAt && homeTapSig === sig && now - homeTapAt <= HOME_TAP_DELAY) { cancelHomeTap(); tInlineOpen(d, v); return; }
    homeTapAt = now; homeTapSig = sig;
  },
  tOpen(v, el) { cancelTodoTap(); subOpen = null; showSheet(() => todoDetailSheet(el.dataset.d, v)); },
  tSubToggle(v, el) {
    const k = el.dataset.d, t = (S.todos[k] || []).find(x => x.id === el.dataset.t); if (!t) return;
    const s = tSubs(t).find(x => x.id === v); if (!s) return;
    s.done = !s.done; save(); refresh();
  },
  tSubOpen(v) { subOpen = subOpen === v ? null : v; refresh(); },
  tSubDel(v, el) {
    const k = el.dataset.d, t = (S.todos[k] || []).find(x => x.id === el.dataset.t); if (!t) return;
    t.subtasks = tSubs(t).filter(x => x.id !== v); if (subOpen === v) subOpen = null; save(); refresh();
  },
  tPhotoPick(v, el) {
    const k = el.dataset.d, id = v || el.dataset.v; if (!k || !id) return;
    photoTarget = { kind: 'todo', k, id };
    const inp = $('#fPhoto'); if (inp) { try { inp.value = ''; } catch {} if (inp.click) inp.click(); }
  },
  tPhotoDel(v, el) {
    const k = el.dataset.d, t = (S.todos[k] || []).find(x => x.id === v); if (!t) return;
    if (t.photoId) delPhotoBlob(t.photoId);
    t.photoId = ''; save(); refresh(); toast('사진을 지웠어요');
  },
  tMenu(v, el) { cancelTodoTap(); const k = el.dataset.d; showSheet(() => todoMenuSheet(k, v)); },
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
    const k = el.dataset.d, t = (S.todos[k] || []).find(x => x.id === v);
    if (t && t.photoId) delPhotoBlob(t.photoId);
    S.todos[k] = (S.todos[k] || []).filter(x => x.id !== v);
    save(); closeSheet(); render(); toast('삭제했어요');
  },
  /* 프로젝트 */
  projFilterSet(v) { projFilter = ['all', 'doing', 'todo', 'done'].includes(v) ? v : 'all'; render(); },
  projDoneToggle() { projDoneOpen = !projDoneOpen; render(); },
  projNew() { projStepOpen = null; projLogOpen = null; showSheet(() => projFormSheet('')); },
  projOpen(v) { projStepOpen = null; projLogOpen = null; projQuickAdd = true; showSheet(() => projDetailSheet(v)); },
  projEdit(v) { projStepOpen = null; projLogOpen = null; showSheet(() => projFormSheet(v)); },
  projDel(v) {
    const p = pFind(v); if (!p) return;
    if (!confirm(`'${p.title}' 프로젝트를 삭제할까요? 기록과 단계도 함께 지워져요.`)) return;
    S.projects = pAll().filter(x => x.id !== v); save(); closeSheet(); render(); toast('프로젝트를 삭제했어요');
  },
  projStatus(v, el) {
    const p = pFind(el.dataset.p); if (!p) return;
    pSetStatus(p, v); save(); refresh(); toast(`${P_STATUS[pStatus(p)]}으로 바꿨어요`);
  },
  projCycle(v) {
    const p = pFind(v); if (!p) return;
    const cur = pStatus(p), next = cur === 'todo' ? 'doing' : cur === 'doing' ? 'done' : 'todo';
    pSetStatus(p, next); save(); refresh(); toast(P_STATUS[next]);
  },
  projQuickMode(v) { projQuickAdd = v !== 'set'; repaintPanel(); },
  projStepToggle(v, el) {
    const p = pFind(el.dataset.p); if (!p) return;
    const s = pSteps(p).find(x => x.id === v); if (!s) return;
    s.done = !s.done;
    if (s.done) {
      projStepOpen = s.id;
      // 예전에 적어 둔 메모가 있는 단계를 다시 완료하면 그 메모를 타임라인에도 다시 한 줄 남긴다
      if (s.memo && !s.logId) {
        p.logs = pLogs(p);
        const lid = uid();
        p.logs.unshift({ id: lid, date: pTodayK(), text: `✓ ${s.text} · ${s.memo}` });
        s.logId = lid;
      }
    } else {
      if (projStepOpen === s.id) projStepOpen = null;
      if (s.logId) { p.logs = pLogs(p).filter(l => l.id !== s.logId); s.logId = null; }
    }
    save(); refresh();
    if (s.done) setTimeout(() => { const i = document.getElementById('pstepMemoInput'); if (i && i.focus) i.focus(); }, 40);
  },
  projStepOpen(v) {
    projStepOpen = projStepOpen === v ? null : v; repaintPanel();
    if (projStepOpen) setTimeout(() => { const i = document.getElementById('pstepMemoInput'); if (i && i.focus) i.focus(); }, 40);
  },
  projStepDel(v, el) {
    const p = pFind(el.dataset.p); if (!p) return;
    const s = pSteps(p).find(x => x.id === v); if (!s) return;
    if (s.logId) p.logs = pLogs(p).filter(l => l.id !== s.logId);
    p.steps = pSteps(p).filter(x => x.id !== v);
    if (projStepOpen === v) projStepOpen = null;
    save(); refresh();
  },
  projLogOpen(v) { projLogOpen = projLogOpen === v ? null : v; repaintPanel(); },
  projLogDel(v, el) {
    const p = pFind(el.dataset.p); if (!p) return;
    p.logs = pLogs(p).filter(l => l.id !== v); if (projLogOpen === v) projLogOpen = null; save(); refresh();
  },
  /* 애플 캘린더(Supabase) */
  async sbSync() {
    const form = document.querySelector('.sbset');
    if (form) sbCollect(form);
    todoPushSig = ''; todoPushNow(); // v40: '지금 불러오기'와 함께 위젯용 오늘의 할 일 스냅샷도 서명 캐시를 건너뛰고 바로 올린다
    await appleSync();
  },
  /* 가계부 */
  mTab(v) { S.ui ||= {}; S.ui.moneyTab = MONEY_TABS.some(([x]) => x === v) ? v : 'list'; save(); render(); },
  mCatF(v) { moneyCat = v || 'all'; render(); },
  mCalDate(v) { moneyCalSel = v; render(); },
  mAdd(v) { mDraft = { id: '', type: 'expense', amount: 0, memo: '', note: '', date: v || key(new Date()), cat: (mCatList('expense')[0] || {}).id || '', pay: '', recur: false, cycle: 'monthly' }; mPick = ''; mPickEdit = false; showSheet(mFormSheet); },
  mEdit(v) {
    const t = S.expenses.find(x => x.id === v); if (!t) return;
    mDraft = { id: t.id, type: mTypeOf(t.type), amount: t.amount, memo: t.memo || '', note: t.note || '', date: t.date, cat: t.cat || '', pay: t.pay || '', recur: false, cycle: 'monthly' };
    mPick = ''; mPickEdit = false; showSheet(mFormSheet);
  },
  mType(v) {
    if (!mDraft || mDraft.type === v) return;
    mDraft.type = v; mDraft.cat = v === 'transfer' ? '' : ((mCatList(v)[0] || {}).id || ''); mPick = ''; mPickEdit = false; repaintPanel();
  },
  mRecur() { if (!mDraft) return; mDraft.recur = !mDraft.recur; repaintPanel(); },
  mCycle(v) { if (!mDraft) return; mDraft.cycle = v; repaintPanel(); },
  mPickCat() { mPick = 'cat'; mPickEdit = false; repaintPanel(); },
  mPickPay() { mPick = 'pay'; mPickEdit = false; repaintPanel(); },
  fxPickCat() { mPick = 'fcat'; mPickEdit = false; repaintPanel(); },
  fxPickPay() { mPick = 'fpay'; mPickEdit = false; repaintPanel(); },
  mPickClose() { mPick = ''; mPickEdit = false; repaintPanel(); },
  mPickEdit() { mPickEdit = !mPickEdit; repaintPanel(); },
  mPickSel(v) {
    const tgt = mPickTarget(); if (!tgt) return;
    if (mPickIsPay()) tgt.pay = v; else tgt.cat = v;
    mPick = ''; mPickEdit = false; repaintPanel();
  },
  mPickAdd() { const list = mPickList(), isPay = mPickIsPay(); list.push({ id: uid(), name: isPay ? '새 자산' : '새 분류' }); save(); repaintPanel(); },
  mPickDel(v) {
    const list = mPickList(), i = +v; if (list.length <= 1) return toast('하나 이상은 있어야 해요');
    const [gone] = list.splice(i, 1), tgt = mPickTarget();
    if (tgt && !mPickIsPay() && tgt.cat === gone.id) tgt.cat = (list[0] || {}).id || '';
    if (tgt && mPickIsPay() && tgt.pay === gone.id) tgt.pay = '';
    save(); repaintPanel();
  },
  mPickUp(v) { const list = mPickList(), i = +v; if (i <= 0) return; [list[i - 1], list[i]] = [list[i], list[i - 1]]; save(); repaintPanel(); },
  mPickDown(v) { const list = mPickList(), i = +v; if (i >= list.length - 1) return; [list[i + 1], list[i]] = [list[i], list[i + 1]]; save(); repaintPanel(); },
  mTxDel(v) {
    if (!v) return;
    S.expenses = S.expenses.filter(x => x.id !== v); save(); closeSheet(); render(); toast('삭제했어요');
  },
  mBudget() {
    showSheet(() => `${title('월 예산', '<button data-a="close">닫기</button>')}<form class="mbsheet" data-f="mBudgetSave"><div class="mrow"><label for="mBudgetInput">예산</label><input id="mBudgetInput" name="budget" inputmode="numeric" autocomplete="off" placeholder="예: 500000" value="${S.budget ? Number(S.budget).toLocaleString('ko-KR') : ''}"><span class="munit">원</span></div><button type="submit" class="msave">${S.budget ? '저장' : '설정'}</button>${S.budget ? '<button type="button" class="mbudget-clear" data-a="mBudgetClear">예산 지우기</button>' : ''}</form>`);
  },
  mBudgetClear() { S.budget = 0; save(); closeSheet(); render(); toast('예산을 지웠어요'); },
  mPostFixed(v) { mPostFixed(v); },
  mFixAdd() { const d = new Date(); fxDraft = { id: '', name: '', amount: 0, cat: (mCatList('expense')[0] || {}).id || '', pay: '', cycle: 'monthly', day: d.getDate(), month: d.getMonth() + 1, memo: '' }; mPick = ''; mPickEdit = false; showSheet(fxFormSheet); },
  mFixEdit(v) {
    const f = fixedList().find(x => x.id === v); if (!f) return;
    fxDraft = { id: f.id, name: f.name, amount: f.amount, cat: f.cat || '', pay: f.pay || '', cycle: f.cycle || 'monthly', day: f.day || 1, month: f.month || 1, memo: f.memo || '' };
    mPick = ''; mPickEdit = false; showSheet(fxFormSheet);
  },
  fxCycle(v) { if (!fxDraft) return; fxDraft.cycle = v; repaintPanel(); },
  fxDay(v) { if (!fxDraft) return; fxDraft.day = +v; repaintPanel(); },
  mFixPause(v) { const f = fixedList().find(x => x.id === v); if (!f) return; f.paused = !f.paused; save(); render(); toast(f.paused ? '일시정지했어요' : '다시 시작했어요'); },
  mFixDel(v) {
    const f = fixedList().find(x => x.id === v); if (!f) return;
    if (!confirm(`'${f.name}' 고정지출을 삭제할까요?`)) return;
    S.fixed = fixedList().filter(x => x.id !== v); save(); render(); toast('삭제했어요');
  },
  theme(v) { S.theme = v === 'neu' ? 'neu' : 'flat'; applyTheme(); save(); refresh(); },
  bgMode(v) { S.bgMode = ['card', 'blur', 'full'].includes(v) ? v : 'card'; save(); paintBg(); refresh(); },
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
  import() { $('#fBackup').click(); },
  importDaygram() { $('#fDaygram').click(); },
  cloudRestore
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
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  if (el.dataset.a !== 'tTap') cancelTodoTap(); // v44: 다른 버튼을 누르면 대기 중인 할 일 단일 탭은 취소
  if (el.dataset.a !== 'hTTap') cancelHomeTap(); // v50: 다른 버튼을 누르면 대기 중인 홈 할 일 첫 탭은 취소
  actions[el.dataset.a](el.dataset.v, el, e);
});
/* v50: 마우스 더블클릭(OS 더블클릭 간격이 길 때)도 홈 할 일 인라인 편집으로 — 두 번 클릭이 이미 편집을 열었으면 다시 열지 않는다 */
document.addEventListener('dblclick', e => {
  const el = e.target && e.target.closest ? e.target.closest('[data-a="hTTap"]') : null; if (!el || tEdit) return;
  if (e.preventDefault) e.preventDefault();
  cancelHomeTap();
  tInlineOpen(el.dataset.d || '', el.dataset.v || '');
});
/* v44: 할 일 인라인 편집 입력칸 — Enter 저장 · Escape 취소 · 포커스가 벗어나면(blur) 저장
   v51: 입력칸이 textarea가 되어도 Enter(Shift+Enter 포함)는 줄바꿈 대신 저장, 단 한글 IME 조합 중(e.isComposing)에는 무시해 조합을 깨지 않는다 */
document.addEventListener('keydown', e => {
  const el = e.target;
  if (!el || !el.classList || !el.classList.contains('tinline')) return;
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); tInlineFinish(el, true); }
  else if (e.key === 'Escape' || e.key === 'Esc') { if (e.preventDefault) e.preventDefault(); tInlineFinish(el, false); }
});
document.addEventListener('focusout', e => {
  const el = e.target;
  if (el && el.classList && el.classList.contains('tinline') && tEdit) tInlineBlur(el);
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, k = f.dataset.d, v = Object.fromEntries(new FormData(f));
  if (f.dataset.f === 'todo' && (v.t || '').trim()) (S.todos[k] ||= []).push({id:uid(), t:v.t.trim(), done:false, cat:S.todoCats[0].id, memo:'', photoId:'', subtasks:[]});
  if (f.dataset.f === 'habit' && (v.t || '').trim()) {
    const name = v.t.trim();
    S.habits.push({id:uid(), name, emoji:guessEmoji(name, S.habits.length), start:key(new Date()), marks:{}, notes:{}, freq:{t:'daily'}, target:null, unit:'', hint:'', archived:false});
  }
  if (f.dataset.f === 'plan') {
    if (!v.t.trim()) return;
    const [start, end] = [v.start, v.end].sort();
    const style = PLAN_STYLES.some(([s]) => s === v.style) ? v.style : 'tape';
    const next = {title:v.t.trim(), memo:v.memo.trim(), start, end, color:Number(v.color), style};
    const old = S.plans.find(p => p.id === v.id);
    if (old) { Object.assign(old, next); save(); closeSheet(); render(); return; }
    S.plans.push({id:uid(), ...next});
  }
  if (f.dataset.f === 'text') {
    const old = curList().find(x => x.id === v.id);
    if (!v.t.trim()) return;
    if (old) old.text = v.t.trim();
    else { const pos = stickerDropPos(); curListW().push({id:v.id, text:v.t.trim(), x:pos.x, y:pos.y, w:.045, r:0, ink:0}); }
    sel = v.id; save(); closeSheet(); decoBar(); drawStickers(); return;
  }
  if (f.dataset.f === 'expense') {
    const amt = Number(String(v.amt || '').replace(/[^0-9]/g, ''));
    if (!amt) return;
    S.expenses.push({ id: uid(), type: 'expense', amount: amt, memo: String(v.memo || '').trim() || mCatName('expense', ''), note: '', date: k || key(new Date()), cat: mCat('expense', '').id, pay: '', fixedId: '' });
  }
  if (f.dataset.f === 'mSave') {
    if (!mDraft) return;
    const d = mDraft, amount = Math.max(0, Math.round(+d.amount || 0));
    if (!amount) { toast('금액을 입력해 주세요'); return; }
    const dateK = d.date || key(new Date()), type = mTypeOf(d.type);
    const cat = type === 'transfer' ? '' : (d.cat || mCat(type, '').id);
    const memo = String(d.memo || '').trim() || (type === 'transfer' ? '이체' : mCatName(type, cat));
    const note = String(d.note || '').trim();
    if (d.id) {
      const t = S.expenses.find(x => x.id === d.id);
      if (t) {
        Object.assign(t, { type, amount, memo, note, date: dateK, cat, pay: d.pay || '' });
        const fx = t.fixedId && fixedList().find(x => x.id === t.fixedId);
        if (fx) { fx.name = memo; fx.amount = amount; fx.cat = cat; fx.pay = d.pay || ''; fx.memo = note; }
      }
      save(); closeSheet(); render(); toast('저장했어요');
    } else {
      const tx = { id: uid(), type, amount, memo, note, date: dateK, cat, pay: d.pay || '', fixedId: '' };
      if (d.recur && type === 'expense') {
        const dd = date(dateK);
        const fx = { id: uid(), name: memo, amount, cat, pay: d.pay || '', cycle: d.cycle, day: d.cycle === 'weekly' ? dd.getDay() : dd.getDate(), month: dd.getMonth() + 1, start: dateK, end: '', memo: note, paused: false, posted: { [dateK.slice(0, 7)]: true } };
        fixedList().push(fx); tx.fixedId = fx.id;
      }
      S.expenses.push(tx);
      save(); closeSheet(); render(); toast(tx.fixedId ? '추가하고 고정지출에 등록했어요' : '추가했어요');
    }
    return;
  }
  if (f.dataset.f === 'mBudgetSave') {
    const n = Math.max(0, Math.round(Number(String(v.budget || '').replace(/[^0-9]/g, '')) || 0));
    S.budget = n; save(); closeSheet(); render(); toast(n ? '예산을 저장했어요' : '예산을 지웠어요');
    return;
  }
  if (f.dataset.f === 'mFixSave') {
    if (!fxDraft) return;
    const d = fxDraft, amount = Math.max(0, Math.round(+d.amount || 0)), name = String(d.name || '').trim();
    if (!name) { toast('항목명을 입력해 주세요'); return; }
    if (!amount) { toast('금액을 입력해 주세요'); return; }
    const cycle = ['monthly', 'weekly', 'yearly'].includes(d.cycle) ? d.cycle : 'monthly';
    const day = cycle === 'weekly' ? Math.max(0, Math.min(6, +d.day || 0)) : Math.max(1, Math.min(31, +d.day || 1));
    const nf = { name, amount, cat: d.cat || mCat('expense', '').id, pay: d.pay || '', cycle, day, month: Math.max(1, Math.min(12, +d.month || 1)), memo: String(d.memo || '').trim() };
    if (d.id) {
      const it = fixedList().find(x => x.id === d.id); if (it) Object.assign(it, nf);
      save(); closeSheet(); render(); toast('저장했어요');
    } else { fixedList().push({ id: uid(), ...nf, start: '', end: '', paused: false, posted: {} }); save(); closeSheet(); render(); toast('고정지출을 추가했어요'); }
    return;
  }
  if (f.dataset.f === 'habitSave') {
    const name = (v.name || '').trim(); if (!name) return;
    const old = v.id ? S.habits.find(x => x.id === v.id) : null;
    const emoji = lastEmojiOf(v.emoji) || guessEmoji(name, old ? S.habits.indexOf(old) : S.habits.length);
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
    const prev = h.notes[dk] || {};
    const photoId = prev.photoId || (memoDraft && memoDraft.id === h.id && memoDraft.k === dk ? memoDraft.photoId : '') || '';
    const valN = val > 0 ? val : null;
    if (memo || valN || photoId) {
      h.notes[dk] = { memo, val: valN, ...(photoId ? { photoId } : {}) };
      h.marks[dk] = 1; if (!h.start || dk < h.start) h.start = dk;
    } else delete h.notes[dk];
    save(); memoDraft = null; closeSheet(); render();
    if (memo || valN || photoId) toast('기록했어요');
    return;
  }
  if (f.dataset.f === 'todoAdd') {
    const txt = (v.t || '').trim(); if (!txt) return;
    (S.todos[k] ||= []).push({id:uid(), t:txt, done:false, cat:f.dataset.c, memo:'', photoId:'', subtasks:[]});
    save(); render(); const inp = $('#taddInput'); if (inp) { inp.value = ''; inp.focus(); }
    return;
  }
  if (f.dataset.f === 'todoEdit') {
    const t = (S.todos[k] || []).find(x => x.id === f.dataset.v); if (!t) return;
    const txt = (v.t || '').trim(); if (!txt) return;
    t.t = txt; save(); closeSheet(); render(); return;
  }
  if (f.dataset.f === 'todoSubAdd') {
    const t = (S.todos[k] || []).find(x => x.id === f.dataset.v); if (!t) return;
    const txt = String(v.text || '').trim(); if (!txt) return;
    t.subtasks = tSubs(t); t.subtasks.push({ id: uid(), text: txt, done: false });
    save(); refresh();
    // v40: iOS 키보드 유지 — 제출(추가·Done) 스택 안에서 하위 할 일 입력칸에 동기 focus (예전 40ms setTimeout은 제스처 밖)
    const si = document.getElementById('tSubAddInput');
    if (si && si.focus) { try { si.focus({ preventScroll: true }); } catch { try { si.focus(); } catch {} } }
    return;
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
  if (f.dataset.f === 'projSave') {
    const id = f.dataset.id || '';
    const old = id ? pFind(id) : null;
    const titleTxt = String(v.title || '').trim();
    if (!titleTxt) { toast('프로젝트 이름을 입력해 주세요'); return; }
    const mode = P_MODES.some(([k]) => k === v.mode) ? v.mode : 'check';
    const status = P_STATUS_KEYS.includes(v.status) ? v.status : 'todo';
    let startK = pIsDate(v.start) ? v.start : '', endK = pIsDate(v.end) ? v.end : '';
    if (startK && endK && startK > endK) [startK, endK] = [endK, startK];
    const emoji = lastEmojiOf(v.emoji) || guessProjectEmoji(titleTxt, old ? pAll().indexOf(old) : pAll().length);
    let metric = old ? {...pMetric(old)} : {startVal: null, current: 0, target: 0, unit: ''};
    if (mode === 'metric') {
      const tgt = pParseNum(v.target);
      if (tgt == null) { toast('목표값을 입력해 주세요'); return; }
      const sv = pParseNum(v.startVal), cur = pParseNum(v.current);
      metric = { startVal: sv, target: tgt, current: cur != null ? cur : (sv != null ? sv : 0), unit: String(v.unit || '').trim().slice(0, 10) };
    }
    const note = String(v.note || '').trim();
    if (old) {
      Object.assign(old, { title: titleTxt, emoji, start: startK, end: endK, mode, note, metric });
      pSetStatus(old, status);
      save(); closeSheet(); render(); toast('프로젝트를 저장했어요'); return;
    }
    const np = { id: uid(), title: titleTxt, emoji, status: 'todo', start: startK, end: endK, mode, steps: [], metric, note, logs: [], createdAt: Date.now(), completedAt: null };
    pSetStatus(np, status);
    pAll().push(np);
    save(); closeSheet(); render(); toast('새 프로젝트를 추가했어요'); return;
  }
  if (f.dataset.f === 'projQuick') {
    const p = pFind(f.dataset.p); if (!p) return;
    const val = pParseNum(v.val);
    if (val == null) { toast('값을 입력해 주세요'); return; }
    const memo = String(v.memo || '').trim(), add = f.dataset.k === 'add';
    const m = pMetric(p); m.unit = m.unit || '';
    m.current = pRound(add ? (+m.current || 0) + val : val);
    p.metric = m; p.logs ||= [];
    const txt = `${add ? (val > 0 ? '+' : '') : ''}${pNumFmt(val)}${m.unit || ''}`;
    p.logs.unshift({ id: uid(), date: pTodayK(), text: memo ? `${txt} · ${memo}` : txt });
    save(); refresh(); toast('기록했어요'); return;
  }
  if (f.dataset.f === 'projLog') {
    const p = pFind(f.dataset.p); if (!p) return;
    const text = String(v.text || '').trim(); if (!text) return;
    const dk = pIsDate(v.date) ? v.date : pTodayK();
    p.logs ||= [];
    p.logs.unshift({ id: uid(), date: dk, text });
    save(); refresh(); toast('기록했어요'); return;
  }
  if (f.dataset.f === 'projStepAdd') {
    const p = pFind(f.dataset.p); if (!p) return;
    const text = String(v.text || '').trim(); if (!text) return;
    p.steps = pSteps(p); p.steps.push({ id: uid(), text, done: false, memo: '', logId: null });
    save(); refresh();
    const inp = document.getElementById('pstepAddInput'); if (inp && inp.focus) inp.focus();
    return;
  }
  if (f.dataset.f === 'projStepEdit') {
    const p = pFind(f.dataset.p); if (!p) return;
    const s = pSteps(p).find(x => x.id === f.dataset.v); if (!s) return;
    const text = String(v.text || '').trim(); if (text) s.text = text;
    s.memo = String(v.memo || '').trim();
    // 완료한 단계에 메모가 있으면 타임라인에도 한 줄 남긴다(메모를 고치면 그 줄도 함께 바뀜)
    const logs = pLogs(p);
    if (s.done && s.memo) {
      const line = `✓ ${s.text} · ${s.memo}`;
      const ex = s.logId ? logs.find(l => l.id === s.logId) : null;
      if (ex) ex.text = line;
      else { const lid = uid(); p.logs = logs; p.logs.unshift({ id: lid, date: pTodayK(), text: line }); s.logId = lid; }
    } else if (s.logId) { p.logs = logs.filter(l => l.id !== s.logId); s.logId = null; }
    save(); projStepOpen = null; refresh(); toast('저장했어요'); return;
  }
  if (f.dataset.f === 'sbSave') { sbCollect(f); todoPushSig = ''; todoPushNow(); refresh(); toast('저장했어요'); return; } // v40: 키를 저장하면 위젯 스냅샷을 바로 올린다(서명 캐시 무시)
  save(); refresh();
});
document.addEventListener('input', e => {
  const el = e.target, type = el.dataset.i;
  if (el.classList && el.classList.contains('tinline')) { tInlineSize(el); return; } // v51: 인라인 textarea 자동 높이
  if (el.name === 'emoji' && el.classList && el.classList.contains('hfemo')) {
    const raw = el.value;
    if (!hasLoneSurrogate(raw) && hasEmoji(raw)) { const pick = lastEmojiOf(raw); if (pick && pick !== raw) el.value = pick; }
    return;
  }
  if (type === 'todoTitle') {
    const t = (S.todos[el.dataset.d] || []).find(x => x.id === el.dataset.v);
    if (t) { t.t = el.value; save(); if (el.style) { el.style.height = 'auto'; if (el.scrollHeight) el.style.height = el.scrollHeight + 'px'; } }
    return;
  }
  if (type === 'todoMemo') {
    const t = (S.todos[el.dataset.d] || []).find(x => x.id === el.dataset.v);
    if (t) { t.memo = el.value; save(); }
    return;
  }
  if (el.classList && el.classList.contains('hmemo') && memoDraft) { memoDraft.memo = el.value; return; }
  if (el.id === 'mAmt') { const n = el.value.replace(/[^0-9]/g, '').slice(0, 12); el.value = n ? Number(n).toLocaleString('ko-KR') : ''; if (mDraft) mDraft.amount = n ? Number(n) : 0; return; }
  if (el.id === 'fxAmt') { const n = el.value.replace(/[^0-9]/g, '').slice(0, 12); el.value = n ? Number(n).toLocaleString('ko-KR') : ''; if (fxDraft) fxDraft.amount = n ? Number(n) : 0; return; }
  if (el.id === 'mMemo') { if (mDraft) mDraft.memo = el.value; return; }
  if (el.id === 'mNote') { if (mDraft) mDraft.note = el.value; return; }
  if (el.id === 'mDate') { if (mDraft && el.value) mDraft.date = el.value; return; }
  if (el.id === 'fxName') { if (fxDraft) fxDraft.name = el.value; return; }
  if (el.id === 'fxMemo') { if (fxDraft) fxDraft.memo = el.value; return; }
  if (el.id === 'fxDay') { if (fxDraft) fxDraft.day = Math.max(1, Math.min(31, Number(el.value.replace(/[^0-9]/g, '')) || 1)); return; }
  if (el.id === 'fxMonth') { if (fxDraft) fxDraft.month = Math.max(1, Math.min(12, Number(el.value.replace(/[^0-9]/g, '')) || 12)); return; }
  if (el.id === 'mBudgetInput') { const n = el.value.replace(/[^0-9]/g, '').slice(0, 12); el.value = n ? Number(n).toLocaleString('ko-KR') : ''; return; }
  if (el.id === 'msearch') { moneyQ = el.value; const box = document.getElementById('mlist'); if (box) box.innerHTML = mListHtml(cursor.getFullYear(), cursor.getMonth()); return; }
  if (el.dataset.me !== undefined && mPickEdit) { const c = mPickList()[+el.dataset.me]; if (c) { c.name = el.value; save(); } return; }
  if (!type) return;
  if (type === 'bgBlur') { S.bgBlur = +el.value; save(); paintBg(); const p = $('#bgBlurPct'); if (p) p.textContent = el.value + 'px'; const h = document.querySelector('.bghint'); if (h) h.textContent = bgHint(); }
  else if (type === 'bgAlpha') { S.bgAlpha = +el.value; save(); paintBg(); const p = $('#bgAlphaPct'); if (p) p.textContent = el.value + '%'; }
  else if (type === 'dim') { S.dim = +el.value; paintBg(); $('#dimPct').textContent = el.value + '%'; }
  else if (type === 'scale') { S.scale = el.value / 100; document.documentElement.style.fontSize = 13.5 * S.scale + 'px'; $('#pct').textContent = el.value + '%'; }
  else if (el.value) S[type][el.dataset.d] = el.value;
  else { delete S[type][el.dataset.d]; if (type === 'diary' && S.diaryDg) delete S.diaryDg[el.dataset.d]; }
  save();
});
$('#fImg').onchange = e => { const f = e.target.files[0]; if (f) addSticker(f); e.target.value = ''; };
/* 할 일 상세 시트 · 해빗 우표 시트에서 고른 사진: storeImage 로 img:<id> Blob에 저장하고 대상에 photoId를 붙인다 */
$('#fPhoto').onchange = async e => {
  const f = e.target.files && e.target.files[0];
  try { e.target.value = ''; } catch {}
  const tgt = photoTarget; photoTarget = null;
  if (!f || !tgt) return;
  const img = await storeImage(f);
  if (!img) return;
  if (tgt.kind === 'todo') {
    const t = (S.todos[tgt.k] || []).find(x => x.id === tgt.id);
    if (!t) { delPhotoBlob(img.id); return; }
    if (t.photoId) delPhotoBlob(t.photoId);
    t.photoId = img.id;
    save(); refresh(); toast('사진을 넣었어요');
  } else if (tgt.kind === 'habit') {
    const h = S.habits.find(x => x.id === tgt.h);
    if (!h) { delPhotoBlob(img.id); return; }
    h.notes ||= {}; h.marks ||= {};
    const prev = h.notes[tgt.k] || {};
    const md = (memoDraft && memoDraft.id === tgt.h && memoDraft.k === tgt.k) ? memoDraft : null;
    if (prev.photoId) delPhotoBlob(prev.photoId);
    const memo = md ? (md.memo || '') : (prev.memo || '');
    const val = md ? md.val : prev.val;
    h.notes[tgt.k] = { memo, val: (val > 0 ? val : null), photoId: img.id };
    h.marks[tgt.k] = 1; if (!h.start || tgt.k < h.start) h.start = tgt.k;
    if (md) md.photoId = img.id;
    save(); refresh(); toast('사진 인증 우표를 붙였어요');
  }
};
$('#fBg').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const img = await shrink(f, 1600, 'image/jpeg');
  if (!img) return alert('사진을 읽지 못했어요.');
  await DB.set('bg', img.blob);
  await applyBg();
  reflowShortViewport(); // v37 보정: 사진 선택기에서 돌아온 직후 화면 높이를 다시 잰다
};
$('#fBackup').onchange = e => { const f = e.target.files[0]; if (f) importBackup(f); e.target.value = ''; };
$('#fDaygram').onchange = e => { const f = e.target.files[0]; if (f) importDaygramFile(f); e.target.value = ''; };
$('#fFont').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const old = await DB.get('font');
  await DB.set('font', f);
  if (await applyFont()) { S.fontName = f.name; save(); }
  else { if (old) await DB.set('font', old); else await DB.del('font'); await applyFont(); alert('글꼴 파일을 읽지 못했어요.'); }
  refresh();
};
addEventListener('resize', () => { markShortViewport(); curList().forEach(place); });
if (globalThis.visualViewport && globalThis.visualViewport.addEventListener) globalThis.visualViewport.addEventListener('resize', () => markShortViewport());
// v37 보정: 시트·파일 선택기에서 돌아온 직후 높이가 늦게 정해져도 다시 잡도록 지연 재확인
addEventListener('resize', () => { setTimeout(reflowShortViewport, 320); });
if (globalThis.visualViewport && globalThis.visualViewport.addEventListener) globalThis.visualViewport.addEventListener('resize', () => { setTimeout(reflowShortViewport, 320); });
document.addEventListener('change', e => {
  const el = e.target;
  if (el && el.name === 'emoji' && el.classList && el.classList.contains('hfemo')) { const pick = lastEmojiOf(el.value); if (pick !== el.value) el.value = pick; }
  if (el && el.name === 'mode') {
    const form = el.closest && el.closest('form');
    if (form) form.querySelectorAll('[data-for-mode]').forEach(n => { n.hidden = n.dataset.forMode !== el.value; });
  }
});
document.addEventListener('focusin', e => {
  const el = e.target;
  if (el && el.classList && el.classList.contains('hfemo')) { try { el.select(); } catch {} }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (shownDay !== key(new Date())) { cursor = new Date(); closeSheet(); render(); }
  appleSync({ silent: true }); // 앱으로 돌아오면 애플 캘린더를 조용히 다시 불러온다 (30초 스로틀)
  quickExpenseSync(); // v37: 단축어로 넣은 지출도 조용히 가져온다 (30초 스로틀)
  scheduleTodoPush(); // v37: 날짜가 넘어갔으면 오늘의 할 일 스냅샷을 새 날짜로 올린다
  todoPushNow(); // v40: 복귀할 때마다 서명 캐시(todoPushSig)와 무관하게 한 번 직접 올린다 — 키를 나중에 넣어도 막히지 않게
  cloudAutoBackup(); // v43: 복귀할 때 바뀐 내용이 있으면 클라우드 텍스트 백업을 조용히 올린다
  reflowShortViewport(); // v37 보정: 파일 선택기·시트에서 돌아오면 화면 높이(html.vshort)를 다시 잰다
});

(async () => {
  try { S = migrate(await DB.get('state')); }
  catch { $('#view').textContent = '저장소를 열지 못했어요. 앱을 완전히 닫았다가 다시 열어 주세요.'; return; }
  await applyFont(); await applyBg(); applyTheme(); markShortViewport(); render();
  applyHashRoute(); // v37: 위젯 링크의 #todo 같은 해시가 있으면 그 화면을 바로 연다
  // iOS 홈 화면 웹앱은 첫 레이아웃 뒤에 뷰포트 높이가 늦게 바뀐다(짧게 줄거나 화면 끝까지 늘어난다) → 한 번 더 확인
  [250, 900, 1800].forEach(ms => setTimeout(markShortViewport, ms));
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  // 첫 화면을 그린 뒤 조용히 애플 캘린더를 다시 불러온다 — 화면 그리기를 막지 않도록 다음 틱에
  setTimeout(() => appleSync({ silent: true }), 0);
  // v37: 단축어로 넣은 지출을 조용히 가져오고, 오늘의 할 일 스냅샷(위젯용)을 한 번 올린다
  setTimeout(() => { quickExpenseSync(); scheduleTodoPush(); }, 0);
  setTimeout(todoPushNow, 0); // v40: 부팅 때 설정이 유효하면 위의 디바운스 타이머를 취소하고(todoPushNow가 clearTimeout) 한 번 직접 올린다
  setTimeout(() => cloudAutoBackup(), 0); // v43: 부팅 때도 클라우드 텍스트 백업을 한 번 확인·전송한다
})();
