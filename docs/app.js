const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const date = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const weekStart = d => add(d, -((d.getDay() + 6) % 7)); // 월요일 시작
const DOW = '일월화수목금토';
const EN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const INKS = ['#1a1a1a','#ffffff','#8d8d8d','#c2708f','#5573a8','#6f8f5f'];
const COLORS = ['#cbb8ce','#f4eca8','#cdf0a8','#9db1da','#f29bd2','#cddadb','#dfd9c6'];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const won = n => Number(n).toLocaleString('ko-KR') + '원';
const fresh = () => ({diary:{}, plans:[], todos:{}, habits:[], expenses:[], highlight:{}, stickers:[], scale:1, dim:50, fontName:''});

let S = fresh(), tab = 'home', cursor = new Date(), openDay = null, deco = false, sel = null, shownDay = '';
const urls = {};
const save = () => DB.set('state', S).catch(() => alert('저장하지 못했어요. 저장 공간을 확인해 주세요.'));

/* ---------- 조각 ---------- */
const title = (t, r = '') => `<div class="title"><span>${t}</span>${r}</div>`;
const head = (t, r = '') => `<div class="head"><h2>${t}</h2><span>${r}</span></div>`;
const step = label => `<div class="step"><h2>${label}</h2><div><button data-a="move" data-v="-1" aria-label="이전">‹</button><button data-a="today" aria-label="오늘">•</button><button data-a="move" data-v="1" aria-label="다음">›</button></div></div>`;

const plansOn = k => S.plans.filter(p => p.start <= k && k <= p.end);
function calendar(start, weeks, month, max = 3) {
  let h = '<div class="dow">' + ['MON','TUE','WED','THU','FRI','SAT','SUN'].map(d => `<span>${d}</span>`).join('') + '</div>';
  for (let w = 0; w < weeks; w++) {
    const days = Array.from({length:7}, (_, i) => add(start, w * 7 + i)), keys = days.map(key);
    h += '<div class="week"><div class="days">' + days.map((d, i) => {
      const k = keys[i], has = S.diary[k] || (S.todos[k] || []).length;
      return `<button class="day${k === key(new Date()) ? ' today' : ''}${month != null && d.getMonth() !== month ? ' out' : ''}" data-a="day" data-v="${k}" aria-label="${long(d)}"><b>${pad(d.getDate())}</b>${has ? '<i class="dot"></i>' : ''}</button>`;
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
const expenseList = k => expensesOn(k).map(e => `<button class="row" data-a="expense" data-d="${k}" data-v="${esc(e.id)}"><span class="grow">${e.every ? `<span class="badge">${esc(e.every)}</span>` : ''}</span><span class="money">${won(e.amt)}<small>${esc(e.memo)}</small></span></button>`).join('');
const expenseForm = k => `<form class="expense" data-f="expense" data-d="${k}"><input class="amt" name="amt" inputmode="numeric" placeholder="금액" required autocomplete="off"><input class="memo" name="memo" placeholder="한 줄 메모" autocomplete="off"><select name="every"><option value="">반복 없음</option><option>매주</option><option>매월</option></select><button>추가</button></form>`;

const diaryBox = k => `<textarea class="diary" data-i="diary" data-d="${k}" placeholder="오늘은…">${esc(S.diary[k])}</textarea>`;
const long = d => `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;

/* ---------- 화면 ---------- */
const views = {
  home() {
    const now = new Date(), k = key(now), list = S.todos[k] || [];
    return `<section class="sec compact">${head(`${EN[now.getMonth()]}' ${now.getFullYear()}`, '2 weeks')}${calendar(weekStart(now), 2)}</section>
    <section class="blank"></section>
    <div class="cols"><section class="sec">${head('to do', `<b>${list.filter(t => t.done).length}</b> / ${list.length}`)}${todos(k)}</section><section class="sec">${head('habit')}${habitsSmall(k)}</section></div>
    <section class="sec">${head('diary', long(now))}${diaryBox(k)}</section>
    <section class="sec">${head('money', `<b>${won(sum(expensesOn(k)))}</b>`)}${expenseList(k)}${expenseForm(k)}</section>`;
  },
  diary() {
    const y = cursor.getFullYear(), m = cursor.getMonth(), today = key(new Date());
    let h = step(`${EN[m]}' ${y}`);
    for (let n = new Date(y, m + 1, 0).getDate(); n > 0; n--) {
      const d = new Date(y, m, n), k = key(d), t = S.diary[k];
      if (k > today) continue;
      const stamp = `<span class="date"><b>${n}</b><small>${DOW[d.getDay()]}</small></span>`;
      if (openDay === k) h += `<div class="entry open">${stamp}<div class="grow">${diaryBox(k)}<button class="muted" data-a="open" data-v="">접기</button></div></div>`;
      else if (t) h += `<button class="entry" data-a="open" data-v="${k}">${stamp}<span class="text">${esc(t)}</span></button>`;
      else h += `<button class="entry empty" data-a="open" data-v="${k}" aria-label="${n}일 일기 쓰기"><span class="dot"></span></button>`;
    }
    return h;
  },
  month() {
    const y = cursor.getFullYear(), m = cursor.getMonth(), first = new Date(y, m, 1);
    const weeks = Math.ceil(((first.getDay() + 6) % 7 + new Date(y, m + 1, 0).getDate()) / 7);
    return step(`${EN[m]}' ${y}`) + `<section class="sec full">${calendar(weekStart(first), weeks, m, weeks > 5 ? 3 : 4)}</section>`;
  },
  week() {
    const s = weekStart(cursor);
    let h = step(`${EN[s.getMonth()]} ${s.getDate()}`);
    for (let i = 0; i < 7; i++) {
      const d = add(s, i), k = key(d), spent = sum(expensesOn(k));
      h += `<section class="sec"><div class="head"><button data-a="day" data-v="${k}"><b>${long(d)}</b></button><span>${spent ? won(spent) : ''}</span></div>
      ${plansOn(k).map(p => `<div class="row"><span class="bar" style="background:${COLORS[p.color] || COLORS[0]}"></span><span class="grow">${esc(p.title)}${p.memo ? `<small>${esc(p.memo)}</small>` : ''}</span></div>`).join('')}${(S.todos[k] || []).map(t => `<div class="row"><span class="check${t.done ? ' on' : ''}">${t.done ? '✓' : ''}</span><span class="grow">${esc(t.t)}</span></div>`).join('')}</section>`;
    }
    return h;
  },
  todo() {
    const k = key(cursor);
    return step(`${EN[cursor.getMonth()]} ${cursor.getDate()}`) + `<section class="sec">${head('to do', long(cursor))}${todos(k)}</section><section class="sec">${head('habit')}${habitCards(k)}<form class="add" data-f="habit"><input name="t" placeholder="+ 새 습관" autocomplete="off"></form></section>`;
  },
  money() {
    const k = key(cursor), y = cursor.getFullYear(), m = cursor.getMonth();
    let total = 0;
    for (let n = 1; n <= new Date(y, m + 1, 0).getDate(); n++) total += sum(expensesOn(key(new Date(y, m, n))));
    return step(`${EN[cursor.getMonth()]} ${cursor.getDate()}`) + `<section class="sec">${head('money', `${m + 1}월 <b>${won(total)}</b>`)}${title(long(cursor), `<span>${won(sum(expensesOn(k)))}</span>`).replace('class="title"', 'class="row"')}${expenseList(k)}${expenseForm(k)}</section>`;
  }
};
const TABS = [['home','홈'],['diary','일기'],['month','먼슬리'],['week','위클리'],['todo','투두·해빗'],['money','가계부']];

function render() {
  hidePop();
  document.body.classList.toggle('month', tab === 'month');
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

const daySheet = k => () => `${title(long(date(k)), '<button data-a="close">닫기</button>')}${planRows(plansOn(k))}${planForm(k)}${title('to do')}<div class="sheetpad">${todos(k)}</div>${title('diary')}<div class="sheetpad">${diaryBox(k)}</div>`;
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
  ${title('백업')}<button class="wide" data-a="export">백업 파일 내보내기</button><button class="wide" data-a="import">백업 불러오기</button>`;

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
  const veil = `rgba(255,255,255,${S.dim / 100})`;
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
  const s = S.stickers.find(x => x.id === id);
  return `${title('글자', '<button data-a="close">닫기</button>')}<form class="plan" data-f="text"><input type="hidden" name="id" value="${esc(id)}"><textarea name="t" rows="3" placeholder="붙일 글자를 써 주세요">${esc(s?.text)}</textarea><button class="ok">${s ? '저장' : '붙이기'}</button></form>`;
};

/* ---------- 스티커 ---------- */
async function drawStickers() {
  const box = $('#stickers');
  if (tab !== 'home') { box.innerHTML = ''; return; }
  for (const s of S.stickers) if (s.text == null && !urls[s.id]) { const b = await DB.get('img:' + s.id); if (b) urls[s.id] = URL.createObjectURL(b); }
  if (tab !== 'home') return;
  box.innerHTML = S.stickers.map(s => `<div class="sticker${s.text != null ? ' word' : ''}${sel === s.id ? ' sel' : ''}" data-s="${esc(s.id)}">${s.text != null ? esc(s.text) : `<img src="${urls[s.id] || ''}" alt="스티커" draggable="false">`}</div>`).join('');
  S.stickers.forEach(place);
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
  S.stickers.push({id, x:.5, y:m.scrollTop + m.clientHeight / 2, w:Math.min(.4, img.width / W), r:0});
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
  const word = S.stickers.find(s => s.id === sel)?.text != null;
  $('#decoBar').innerHTML = `<button data-a="paste">붙여넣기</button><button data-a="file">사진</button><button data-a="newText">글자</button>${word ? '<button data-a="editText">글 수정</button><button data-a="ink">글자색</button>' : ''}${sel ? '<button data-a="front">앞으로</button><button data-a="backward">뒤로</button><button data-a="stickerDel">삭제</button>' : ''}<button data-a="deco">완료</button>`;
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

/* ---------- 백업 ---------- */
const toData = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
async function exportBackup() {
  const files = {};
  for (const k of [...S.stickers.map(s => 'img:' + s.id), 'font', 'bg']) { const b = await DB.get(k); if (b) files[k] = await toData(b); }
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
  for (const [k, t] of Object.entries(next.events || {})) next.plans.push({id:uid(), title:t, start:k, end:k, color:0});
  delete next.events;
  for (const [k, t] of Object.entries(next.highlight)) if (date(k).getDay() === 0) { next.highlight[key(add(date(k), 1))] ||= t; delete next.highlight[k]; }
  const wk = key(weekStart(new Date()));
  if (next.highlight[wk]) {
    next.stickers.push({id:uid(), text:next.highlight[wk], x:.5, y:280, w:.045, r:0, ink:0});
    delete next.highlight[wk];
  }
  return next;
}

/* ---------- 입력 ---------- */
const actions = {
  tab(v) { if (deco) setDeco(false); tab = v; cursor = new Date(); openDay = null; render(); $('#main').scrollTop = 0; },
  move(v) {
    if (tab === 'diary' || tab === 'month') cursor = new Date(cursor.getFullYear(), cursor.getMonth() + +v, 1);
    else cursor = add(cursor, tab === 'week' ? v * 7 : +v);
    openDay = null; render();
  },
  today() { cursor = new Date(); openDay = null; render(); },
  plan(v, el) { showPop(S.plans.find(p => p.id === v), el); },
  planEdit(v) { hidePop(); showSheet(() => { const p = S.plans.find(x => x.id === v); return `${title('일정 수정', '<button data-a="close">닫기</button>')}${p ? planForm(p.start, p) : ''}`; }); },
  planDel(v) { S.plans = S.plans.filter(p => p.id !== v); save(); hidePop(); refresh(); },
  newText() { showSheet(textSheet(uid())); },
  editText() { showSheet(textSheet(sel)); },
  ink() { const s = S.stickers.find(x => x.id === sel); s.ink = ((s.ink || 0) + 1) % INKS.length; save(); place(s); },
  pickBg() { $('#fBg').click(); },
  async noBg() { await DB.del('bg'); await applyBg(); },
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
  if (f.dataset.f === 'plan') {
    if (!v.t.trim()) return;
    const [start, end] = [v.start, v.end].sort();
    const next = {title:v.t.trim(), memo:v.memo.trim(), start, end, color:Number(v.color)};
    const old = S.plans.find(p => p.id === v.id);
    if (old) { Object.assign(old, next); save(); closeSheet(); render(); return; }
    S.plans.push({id:uid(), ...next});
  }
  if (f.dataset.f === 'text') {
    const old = S.stickers.find(x => x.id === v.id), m = $('#main');
    if (!v.t.trim()) return;
    if (old) old.text = v.t.trim();
    else S.stickers.push({id:v.id, text:v.t.trim(), x:.5, y:m.scrollTop + m.clientHeight / 2, w:.045, r:0, ink:0});
    sel = v.id; save(); closeSheet(); decoBar(); drawStickers(); return;
  }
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
addEventListener('resize', () => S.stickers.forEach(place));
document.addEventListener('visibilitychange', () => { if (!document.hidden && shownDay !== key(new Date())) { cursor = new Date(); closeSheet(); render(); } });

(async () => {
  try { S = migrate(await DB.get('state')); }
  catch { $('#view').textContent = '저장소를 열지 못했어요. 앱을 완전히 닫았다가 다시 열어 주세요.'; return; }
  await applyFont(); await applyBg(); render();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
