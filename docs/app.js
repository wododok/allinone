const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const date = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const weekStart = d => add(d, -d.getDay());
const DOW = '일월화수목금토';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const won = n => Number(n).toLocaleString('ko-KR') + '원';
const fresh = () => ({diary:{}, events:{}, todos:{}, habits:[], expenses:[], highlight:{}, stickers:[], scale:1, fontName:''});

let S = fresh(), tab = 'home', cursor = new Date(), openDay = null, deco = false, sel = null, shownDay = '';
const urls = {};
const save = () => DB.set('state', S).catch(() => alert('저장하지 못했어요. 저장 공간을 확인해 주세요.'));

/* ---------- 조각 ---------- */
const title = (t, r = '') => `<div class="title"><span>${t}</span>${r}</div>`;
const step = label => `<div class="step"><button data-a="move" data-v="-1" aria-label="이전">‹</button><span>${label}</span><button data-a="move" data-v="1" aria-label="다음">›</button></div>`;

function calendar(start, count, month) {
  let h = '<div class="cal">' + [...DOW].map(d => `<div class="dow">${d}</div>`).join('') + '</div><div class="cal">';
  for (let i = 0; i < count; i++) {
    const d = add(start, i), k = key(d), ev = S.events[k];
    const has = S.diary[k] || (S.todos[k] || []).length;
    h += `<button class="day${k === key(new Date()) ? ' today' : ''}${month != null && d.getMonth() !== month ? ' out' : ''}" data-a="day" data-v="${k}"><b>${d.getDate()}</b>${ev ? `<small>${esc(ev)}</small>` : ''}${has ? '<span class="dot"></span>' : ''}</button>`;
  }
  return h + '</div>';
}

const todos = k => (S.todos[k] || []).map(t =>
  `<div class="row"><button class="check${t.done ? ' on' : ''}" data-a="todo" data-d="${k}" data-v="${esc(t.id)}" aria-label="완료">${t.done ? '✓' : ''}</button><span class="grow${t.done ? ' done' : ''}">${esc(t.t)}</span><button class="x" data-a="todoDel" data-d="${k}" data-v="${esc(t.id)}" aria-label="삭제">×</button></div>`).join('')
  + `<form class="add" data-f="todo" data-d="${k}"><input name="t" placeholder="+ 할 일" enterkeyhint="done" autocomplete="off"></form>`;

const MARK = ['', '○', '△', '×'];
function cycle(h, k) {
  const gap = Math.max(0, Math.round((date(k) - date(h.start)) / 864e5));
  const from = add(date(h.start), Math.floor(gap / 31) * 31);
  const marks = Array.from({length:31}, (_, i) => h.marks[key(add(from, i))] || 0);
  return {from, marks, rate: Math.round(marks.filter(m => m === 1).length / 31 * 100)};
}
const squares = m => `<div class="squares">${m.map(v => `<i class="m${v}"></i>`).join('')}</div>`;
const habitsSmall = k => S.habits.map(h => `<div class="row"><span class="grow">${esc(h.name)}<small>${cycle(h, k).rate}%</small></span><button class="mark m${h.marks[k] || 0}" data-a="mark" data-d="${k}" data-v="${esc(h.id)}" aria-label="${esc(h.name)} 상태 바꾸기">${MARK[h.marks[k] || 0]}</button></div>`).join('')
  + `<form class="add" data-f="habit"><input name="t" placeholder="+ 습관" enterkeyhint="done" autocomplete="off"></form>`;
function habitCards(k) {
  return S.habits.map(h => {
    const c = cycle(h, k), n = v => c.marks.filter(m => m === v).length;
    return `<div class="habit"><div><b class="grow">${esc(h.name)}</b><span class="badge">${c.rate}%</span></div>${squares(c.marks)}
    <div><p class="grow">${c.from.getMonth() + 1}/${c.from.getDate()}부터 31일 · ○ ${n(1)} △ ${n(2)} × ${n(3)}</p>${[1,2,3].map(v => `<button class="mark${h.marks[k] === v ? ' m' + v : ''}" data-a="set" data-d="${k}" data-v="${esc(h.id)}" data-m="${v}">${MARK[v]}</button>`).join('')}<button class="x" data-a="habitDel" data-v="${esc(h.id)}" aria-label="습관 삭제">삭제</button></div></div>`;
  }).join('');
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
const expenseList = k => expensesOn(k).map(e => `<button class="row wide" data-a="expense" data-d="${k}" data-v="${esc(e.id)}"><span class="grow">${e.every ? `<span class="badge">${esc(e.every)}</span>` : ''}</span><span class="money">${won(e.amt)}<small>${esc(e.memo)}</small></span></button>`).join('');
const expenseForm = k => `<form class="expense" data-f="expense" data-d="${k}"><input class="amt" name="amt" inputmode="numeric" placeholder="금액" required autocomplete="off"><input class="memo" name="memo" placeholder="한 줄 메모" autocomplete="off"><select name="every"><option value="">반복 없음</option><option>매주</option><option>매월</option></select><button>추가</button></form>`;

const diaryBox = k => `<textarea class="diary" data-i="diary" data-d="${k}" placeholder="오늘은…">${esc(S.diary[k])}</textarea>`;
const long = d => `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;

/* ---------- 화면 ---------- */
const views = {
  home() {
    const now = new Date(), k = key(now), wk = key(weekStart(now)), list = S.todos[k] || [];
    return `<section class="sec two-weeks">${title(`${now.getFullYear()}년 ${long(now)}`, '<span class="badge">2주</span>')}${calendar(weekStart(now), 14)}</section>
    <section class="sec highlight"><textarea data-i="highlight" data-d="${wk}" placeholder="이번 주 한마디">${esc(S.highlight[wk])}</textarea></section>
    <section class="sec cols"><div>${title('오늘의 투두', `<span class="badge">${list.filter(t => t.done).length}/${list.length}</span>`)}${todos(k)}</div><div>${title('해빗')}${habitsSmall(k)}</div></section>
    <section class="sec">${title('오늘의 일기')}${diaryBox(k)}</section>
    <section class="sec">${title('가계부', `<span>${won(sum(expensesOn(k)))}</span>`)}${expenseList(k)}${expenseForm(k)}</section>`;
  },
  diary() {
    const y = cursor.getFullYear(), m = cursor.getMonth(), today = key(new Date());
    let h = step(`${y}년 ${m + 1}월`);
    for (let n = new Date(y, m + 1, 0).getDate(); n > 0; n--) {
      const d = new Date(y, m, n), k = key(d), t = S.diary[k];
      if (k > today) continue;
      const stamp = `<span class="date"><b>${n}</b><small>${DOW[d.getDay()]}</small></span>`;
      if (openDay === k) h += `<div class="entry open">${stamp}<div class="grow">${diaryBox(k)}<button class="wide" data-a="open" data-v="">접기</button></div></div>`;
      else if (t) h += `<button class="entry" data-a="open" data-v="${k}">${stamp}<span class="text">${esc(t)}</span></button>`;
      else h += `<button class="entry empty" data-a="open" data-v="${k}" aria-label="${n}일 일기 쓰기"><span class="dot"></span></button>`;
    }
    return h;
  },
  month() {
    const y = cursor.getFullYear(), m = cursor.getMonth(), first = new Date(y, m, 1);
    const cells = Math.ceil((first.getDay() + new Date(y, m + 1, 0).getDate()) / 7) * 7;
    return step(`${y}년 ${m + 1}월`) + `<section class="sec">${calendar(weekStart(first), cells, m)}</section>`;
  },
  week() {
    const s = weekStart(cursor);
    let h = step(`${s.getMonth() + 1}월 ${s.getDate()}일 주`);
    for (let i = 0; i < 7; i++) {
      const d = add(s, i), k = key(d), spent = sum(expensesOn(k));
      h += `<section class="sec">${title(`<button data-a="day" data-v="${k}">${long(d)}</button>`, spent ? `<span class="badge">${won(spent)}</span>` : '')}
      <button class="wide" data-a="day" data-v="${k}">${esc(S.events[k]) || '<span style="color:var(--mid)">일정</span>'}</button>${(S.todos[k] || []).map(t => `<div class="row"><span class="check${t.done ? ' on' : ''}">${t.done ? '✓' : ''}</span><span class="grow">${esc(t.t)}</span></div>`).join('')}</section>`;
    }
    return h;
  },
  todo() {
    const k = key(cursor);
    return step(long(cursor)) + `<section class="sec">${title('투두')}${todos(k)}</section><section class="sec">${title('해빗 트래커')}${habitCards(k)}<form class="add" data-f="habit"><input name="t" placeholder="+ 새 습관" autocomplete="off"></form></section>`;
  },
  money() {
    const k = key(cursor), y = cursor.getFullYear(), m = cursor.getMonth();
    let total = 0;
    for (let n = 1; n <= new Date(y, m + 1, 0).getDate(); n++) total += sum(expensesOn(key(new Date(y, m, n))));
    return step(long(cursor)) + `<section class="sec">${title(`${m + 1}월 지출 (예정 포함)`, `<span>${won(total)}</span>`)}</section><section class="sec">${title('이 날의 지출', `<span>${won(sum(expensesOn(k)))}</span>`)}${expenseList(k)}${expenseForm(k)}</section>`;
  }
};
const TABS = [['home','홈'],['diary','일기'],['month','먼슬리'],['week','위클리'],['todo','투두·해빗'],['money','가계부']];

function render() {
  shownDay = key(new Date());
  $('#view').innerHTML = views[tab]();
  $('#nav').innerHTML = TABS.map(([v, l]) => `<button class="${v === tab ? 'on' : ''}" data-a="tab" data-v="${v}">${l}</button>`).join('');
  drawStickers();
}

/* ---------- 시트 ---------- */
let sheet = null;
function showSheet(fn) { sheet = fn; $('#panel').innerHTML = fn(); $('#sheet').hidden = false; }
function closeSheet() { sheet = null; $('#sheet').hidden = true; $('#panel').innerHTML = ''; }
function refresh() { render(); if (sheet) $('#panel').innerHTML = sheet(); }

const daySheet = k => () => `${title(long(date(k)), '<button data-a="close">닫기</button>')}<div class="add"><input data-i="events" data-d="${k}" placeholder="일정" value="${esc(S.events[k])}"></div>${title('투두')}${todos(k)}${title('일기')}${diaryBox(k)}`;
const quickSheet = () => { const k = key(new Date()); return `${title('오늘에 추가', '<button data-a="close">닫기</button>')}${todos(k)}${title('습관')}<form class="add" data-f="habit"><input name="t" placeholder="+ 새 습관" autocomplete="off"></form>${title('지출')}${expenseForm(k)}`; };
const settingsSheet = () => `${title('설정', '<button data-a="close">닫기</button>')}
  ${title('글꼴', `<span class="badge">${esc(S.fontName || '기본')}</span>`)}
  <div class="row">가나다라 마바사 오늘의 일기 123</div>
  <button class="wide" data-a="pickFont">TTF · OTF 파일 올리기</button>
  <button class="wide" data-a="noFont">기본 글꼴로</button>
  <div class="row"><span>글자 크기</span><span class="grow" id="pct">${Math.round(S.scale * 100)}%</span></div>
  <div class="row"><input type="range" min="60" max="120" step="5" value="${Math.round(S.scale * 100)}" data-i="scale" aria-label="글자 크기"></div>
  ${title('백업')}<button class="wide" data-a="export">백업 파일 내보내기</button><button class="wide" data-a="import">백업 불러오기</button>`;

/* ---------- 글꼴 ---------- */
let face = null;
async function applyFont() {
  document.documentElement.style.fontSize = 16 * S.scale + 'px';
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

/* ---------- 스티커 ---------- */
async function drawStickers() {
  const box = $('#stickers');
  if (tab !== 'home') { box.innerHTML = ''; return; }
  for (const s of S.stickers) if (!urls[s.id]) { const b = await DB.get('img:' + s.id); if (b) urls[s.id] = URL.createObjectURL(b); }
  if (tab !== 'home') return;
  box.innerHTML = S.stickers.map(s => `<div class="sticker${sel === s.id ? ' sel' : ''}" data-s="${esc(s.id)}"><img src="${urls[s.id] || ''}" alt="스티커" draggable="false"></div>`).join('');
  S.stickers.forEach(place);
}
function place(s) {
  const el = [...document.querySelectorAll('.sticker')].find(e => e.dataset.s === s.id);
  if (!el) return;
  const W = $('#page').clientWidth;
  Object.assign(el.style, {width: s.w * W + 'px', left: s.x * W + 'px', top: s.y + 'px', transform: `translate(-50%,-50%) rotate(${s.r}rad)`});
}
const toBlob = (c, type) => new Promise(ok => c.toBlob(ok, type, .85));
async function addSticker(file) {
  const img = new Image(), src = URL.createObjectURL(file);
  img.src = src;
  try { await img.decode(); } catch { URL.revokeObjectURL(src); return alert('이미지를 읽지 못했어요.'); }
  const r = Math.min(1, 700 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(src);
  let out = await toBlob(c, 'image/webp');
  if (out.type !== 'image/webp') out = await toBlob(c, 'image/png'); // 아이폰 Safari는 WebP 저장이 안 될 수 있음
  const id = uid(), m = $('#main'), W = $('#page').clientWidth;
  await DB.set('img:' + id, out);
  S.stickers.push({id, x:.5, y:m.scrollTop + m.clientHeight / 2, w:Math.min(.4, c.width / W), r:0});
  sel = id; save(); drawStickers();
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
  $('#decoBar').innerHTML = `<button data-a="paste">스티커 붙여넣기</button><button data-a="file">파일</button>${sel ? '<button data-a="front">앞으로</button><button data-a="backward">뒤로</button><button data-a="stickerDel">삭제</button>' : ''}<button data-a="deco">완료</button>`;
}
function setDeco(on) {
  deco = on; sel = null;
  document.body.classList.toggle('deco', on);
  $('#decoBtn').classList.toggle('on', on);
  if (on) { tab = 'home'; document.activeElement?.blur(); }
  decoBar(); render();
}
// 한 손가락: 스티커 이동(빈 곳은 스크롤), 두 손가락: 선택한 스티커 확대·회전
const fingers = new Map();
let gesture = null;
function begin() {
  const p = [...fingers.values()], s = S.stickers.find(x => x.id === sel);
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
    g.s.y = Math.max(0, Math.min($('#view').offsetHeight, g.y + p[0].y - g.py));
    place(g.s);
  } else if (p.length >= 2) {
    g.s.w = Math.min(2, Math.max(.06, g.w * Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) / g.d));
    g.s.r = g.r + Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x) - g.a;
    place(g.s);
  }
});
const end = e => { if (!fingers.delete(e.pointerId)) return; if (gesture && gesture.type !== 'scroll') save(); begin(); };
addEventListener('pointerup', end);
addEventListener('pointercancel', end);
document.addEventListener('gesturestart', e => e.preventDefault());

/* ---------- 백업 ---------- */
const toData = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
async function exportBackup() {
  const files = {};
  for (const k of [...S.stickers.map(s => 'img:' + s.id), 'font']) { const b = await DB.get(k); if (b) files[k] = await toData(b); }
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
    await DB.del('font');
    for (const [k, b] of blobs) await DB.set(k, b);
    S = {...fresh(), ...data.state};
    await save(); await applyFont(); closeSheet(); render();
  } catch { alert('백업 파일을 읽지 못했어요.'); }
}

/* ---------- 입력 ---------- */
const actions = {
  tab(v) { if (deco) setDeco(false); tab = v; cursor = new Date(); openDay = null; render(); $('#main').scrollTop = 0; },
  move(v) {
    if (tab === 'diary' || tab === 'month') cursor = new Date(cursor.getFullYear(), cursor.getMonth() + +v, 1);
    else cursor = add(cursor, tab === 'week' ? v * 7 : +v);
    openDay = null; render();
  },
  open(v) { openDay = v || null; render(); },
  day(v) { showSheet(daySheet(v)); },
  quick() { if (deco) setDeco(false); showSheet(quickSheet); },
  settings() { if (deco) setDeco(false); showSheet(settingsSheet); },
  close() { closeSheet(); render(); },
  todo(v, el) { const t = S.todos[el.dataset.d].find(x => x.id === v); t.done = !t.done; save(); refresh(); },
  todoDel(v, el) { S.todos[el.dataset.d] = S.todos[el.dataset.d].filter(x => x.id !== v); save(); refresh(); },
  mark(v, el) { const h = S.habits.find(x => x.id === v), k = el.dataset.d; h.marks[k] = ((h.marks[k] || 0) + 1) % 4; save(); refresh(); },
  set(v, el) { const h = S.habits.find(x => x.id === v), k = el.dataset.d, m = +el.dataset.m; h.marks[k] = h.marks[k] === m ? 0 : m; save(); refresh(); },
  habitDel(v) { if (confirm('이 습관과 기록을 모두 삭제할까요?')) { S.habits = S.habits.filter(x => x.id !== v); save(); refresh(); } },
  expense(v, el) {
    const k = el.dataset.d, e = S.expenses.find(x => x.id === v);
    showSheet(() => `${title(`${won(e.amt)} ${esc(e.memo)}`, '<button data-a="close">닫기</button>')}${e.every ? `<button class="wide" data-a="stop" data-d="${k}" data-v="${esc(v)}">이 날부터 반복 중단</button>` : ''}<button class="wide" data-a="expenseDel" data-v="${esc(v)}">${e.every ? '반복 전체 삭제' : '삭제'}</button>`);
  },
  stop(v, el) { S.expenses.find(x => x.id === v).end = key(add(date(el.dataset.d), -1)); save(); closeSheet(); render(); },
  expenseDel(v) { S.expenses = S.expenses.filter(x => x.id !== v); save(); closeSheet(); render(); },
  deco() { closeSheet(); setDeco(!deco); },
  paste, file() { $('#fImg').click(); },
  async stickerDel() { S.stickers = S.stickers.filter(s => s.id !== sel); await DB.del('img:' + sel); URL.revokeObjectURL(urls[sel]); delete urls[sel]; sel = null; save(); decoBar(); drawStickers(); },
  front() { order(1); }, backward() { order(-1); },
  pickFont() { $('#fFont').click(); },
  async noFont() { await DB.del('font'); S.fontName = ''; save(); await applyFont(); refresh(); },
  export: exportBackup,
  import() { $('#fBackup').click(); }
};
function order(dir) {
  const i = S.stickers.findIndex(s => s.id === sel), j = i + dir;
  if (i < 0 || j < 0 || j >= S.stickers.length) return;
  [S.stickers[i], S.stickers[j]] = [S.stickers[j], S.stickers[i]];
  save(); drawStickers();
}
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el) actions[el.dataset.a](el.dataset.v, el); });
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, k = f.dataset.d, v = Object.fromEntries(new FormData(f));
  if (f.dataset.f === 'todo' && v.t.trim()) (S.todos[k] ||= []).push({id:uid(), t:v.t.trim(), done:false});
  if (f.dataset.f === 'habit' && v.t.trim()) S.habits.push({id:uid(), name:v.t.trim(), start:key(new Date()), marks:{}});
  if (f.dataset.f === 'expense') {
    const amt = Number(v.amt.replace(/[^0-9]/g, ''));
    if (!amt) return;
    S.expenses.push({id:uid(), day:k, amt, memo:v.memo.trim(), every:v.every});
  }
  save(); refresh();
});
document.addEventListener('input', e => {
  const el = e.target, type = el.dataset.i;
  if (!type) return;
  if (type === 'scale') { S.scale = el.value / 100; document.documentElement.style.fontSize = 16 * S.scale + 'px'; $('#pct').textContent = el.value + '%'; }
  else if (el.value) S[type][el.dataset.d] = el.value;
  else delete S[type][el.dataset.d];
  save();
});
$('#fImg').onchange = e => { const f = e.target.files[0]; if (f) addSticker(f); e.target.value = ''; };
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
addEventListener('resize', () => S.stickers.forEach(place));
document.addEventListener('visibilitychange', () => { if (!document.hidden && shownDay !== key(new Date())) { cursor = new Date(); closeSheet(); render(); } });

(async () => {
  try { S = {...fresh(), ...(await DB.get('state'))}; }
  catch { $('#view').textContent = '저장소를 열지 못했어요. 앱을 완전히 닫았다가 다시 열어 주세요.'; return; }
  await applyFont(); render();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
