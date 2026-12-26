// Sangat listening. Ids, answers and times only are sent; every pangti shown is the database text, set as text, never edited.
const $ = id => document.getElementById(id), bust = () => '?v=' + Date.now();
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const LS = { get: (k, d) => { try { const v = localStorage.getItem('sl:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('sl:' + k, JSON.stringify(v)); } catch (e) {} } };
const toast = (t, ms = 1300) => { $('toast').textContent = t; $('toast').style.visibility = ''; $('toast').classList.remove('yay'); $('toast').classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => $('toast').classList.remove('on'), ms); };
const PLAY = '▶ Play · <span class="pa" lang="pa" style="display:inline">ਸੁਣੋ</span>';
let CFG, BY = {}, Q = [], PPS = 20, asking = null;
let LID = LS.get('lid', null);
if (!LID) { LID = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); LS.set('lid', LID); }
const mix = s => { let h = 2166136261; for (const c of LID + s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };

const notice = () => { const n = OUT.length + COUT.length, late = n && Date.now() - LS.get('okAt', Date.now()) > 20000; $('notice').classList.toggle('hide', !late);
  $('notice').textContent = `${n} answer${n > 1 ? 's' : ''} waiting on this device. They are sent by themselves when the connection is back.`; };

// ---- state ----
let MINE = LS.get('mine', {}), OUT = LS.get('out', []), COUT = LS.get('cout', []), HIST = LS.get('hist', []), SENT = LS.get('sent', []), SKIP = new Set(), FRONT = null;
let cur = null, view = 'ask', heard = 0, T = null, drag = null, stop = null, EDIT = false;          // T = the blue part as this person set it; null = as shown; EDIT = the handles are out
const day = () => new Date().toLocaleDateString('en-CA');
function today(d) { const t = LS.get('today', {}); if (t.day !== day()) { t.day = day(); t.n = 0; } t.n = Math.max(0, t.n + d); LS.set('today', t); $('cday').textContent = t.n.toLocaleString('en'); $('call').textContent = Object.keys(MINE).length.toLocaleString('en'); sangat(); }
const since = () => new Date().setHours(0, 0, 0, 0) / 1000;                    // this person's own midnight, so both "today" mean the same day
function sangat(n) {                                                          // everybody's answers today; own ones still on their way are never missing from it
  let t = LS.get('sangat', {}); if (Number.isInteger(n)) LS.set('sangat', t = { day: day(), n });
  if (t.day === day()) $('csangat').textContent = Math.max(t.n, LS.get('today', {}).n || 0).toLocaleString('en'); else $('csangat').textContent = '–';
}
let OF = LS.get('of', 0);
function left(n, of) { if (of) LS.set('of', OF = of); if (Number.isInteger(n)) { LS.set('left', n); $('cleft').textContent = $('cleftop').textContent = n.toLocaleString('en'); if (OF) { $('cdone').textContent = (OF - n).toLocaleString('en'); $('cof').textContent = OF.toLocaleString('en'); } if (OF) $('bar').firstElementChild.style.width = Math.max(.5, 100 * (OF - n) / OF) + '%'; } }

// ---- sound ----
const audio = new Audio(); audio.preload = 'auto'; const ahead = new Audio(); ahead.preload = 'auto'; ahead.muted = true;
let lastT = null, tok = 0;
function playFrom(t, quiet) {
  const my = ++tok; lastT = null; stop = null;
  const go = () => { if (my !== tok) return; audio.currentTime = Math.max(0, t); audio.play().catch(() => { if (!quiet) toast('Tap Play again'); }); };
  audio.readyState >= 1 ? go() : (audio.addEventListener('loadedmetadata', go, { once: true }), audio.load());
}
function halt() { tok++; audio.pause(); stop = null; }
function tick() {
  if (cur) {
    const t = audio.currentTime;
    if (!audio.paused) {
      if (lastT !== null && t > lastT && t - lastT < 1) heard += Math.max(0, Math.min(t, cur.b) - Math.max(lastT, cur.a));
      lastT = t; if (stop !== null && t >= stop) halt();
      gate(); draw();
    } else lastT = null;
  }
  requestAnimationFrame(tick);
}
for (const e of ['play', 'pause', 'ended', 'seeked']) audio.addEventListener(e, () => { $('play').innerHTML = audio.paused ? PLAY : '❚❚ Pause'; draw(); });
audio.addEventListener('error', () => { if (cur) $('hint').textContent = 'This clip did not load. Please tap Skip.'; });
function toggle() { if (!cur) return; if (!audio.paused) return halt(); const t = audio.currentTime; playFrom(T ? T.s : t < .05 || t >= cur.len - .2 ? Math.max(0, cur.a - 1.5) : t); if (T) stop = T.e; }

// ---- the picture of the sound ----
const cv = $('wave'), cx = cv.getContext('2d'); let COL = {};
function colours() { const c = getComputedStyle(document.documentElement); for (const k of ['blue', 'wave', 'ink', 'bg', 'head']) COL[k] = c.getPropertyValue('--' + k).trim(); }
const PADX = 12, X = t => PADX + (cv.clientWidth - 2 * PADX) * t / cur.len, TT = x => Math.max(0, Math.min(cur.len, (x - PADX) / (cv.clientWidth - 2 * PADX) * cur.len));
function draw() {
  if (!cur || !cv.clientWidth) return; const r = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
  cx.setTransform(r, 0, 0, r, 0, 0); cx.clearRect(0, 0, w, h);
  const a = T ? T.s : cur.a, b = T ? T.e : cur.b, P = T || !cur.p ? [[a, b]] : cur.p, n = Math.floor((w - 2 * PADX) / 4), W = cur.w;
  cx.globalAlpha = .24; cx.fillStyle = COL.blue; for (const [x, y] of P) cx.fillRect(X(x), 0, X(y) - X(x), h); cx.globalAlpha = 1;
  for (let i = 0; i < n; i++) { const t0 = i / n * cur.len, i0 = Math.floor(t0 * PPS), i1 = Math.max(i0 + 1, Math.floor((i + 1) / n * cur.len * PPS)); let m = 0; for (let j = i0; j < i1 && j < W.length; j++) m = Math.max(m, parseInt(W[j], 36) / 35);
    const H = Math.max(3, m * (h - 26)); cx.fillStyle = P.some(([x, y]) => t0 >= x && t0 <= y) ? COL.blue : COL.wave; cx.fillRect(PADX + i * 4, (h - H) / 2, 2.6, H); }
  if (T && EDIT) for (const t of [a, b]) { const y = t === a ? 12 : h - 12; cx.fillStyle = COL.ink; cx.fillRect(X(t) - 1.5, 0, 3, h); cx.beginPath(); cx.arc(X(t), y, 11, 0, 7); cx.fill(); cx.fillStyle = COL.bg; for (const d of [-3, 1]) cx.fillRect(X(t) + d, y - 5, 2, 10); }
  cx.fillStyle = COL.head; cx.fillRect(X(Math.min(audio.currentTime || 0, cur.len)) - 1, 0, 2, h);
  $('tnow').textContent = (audio.currentTime || 0).toFixed(1) + ' s'; 
}
// ---- optional: the blue part is off, so the person moves its ends ----
// open: handles out; "Use this timing" keeps the new blue part and says so; Cancel goes back to the blue part as it was shown
const moved = () => T && (T.s !== cur.a || T.e !== cur.b);
function fix(on) { T = on ? T || { s: cur.a, e: cur.b } : null; EDIT = on; paintFix(); }
function keep() { if (!EDIT) return; halt(); EDIT = false; if (!moved()) T = null; paintFix(); }
function paintFix() { drag = null; const ok = !EDIT && !!T; $('fixrow').classList.toggle('hide', !EDIT); $('fixed').classList.toggle('hide', !ok); $('fix').innerHTML = EDIT ? 'Cancel' : ok ? '✓ Timing<kbd>K</kbd>' : FIX; $('fix').classList.toggle('ok', ok); draw(); }
const FIX = 'Fix timing<kbd>K</kbd>';
function setEnd(k, t) { t = Math.round(t * 20) / 20; T[k] = k === 's' ? Math.max(0, Math.min(t, T.e - .4)) : Math.min(cur.len, Math.max(t, T.s + .4)); draw(); }
function hear(k) { playFrom(k === 's' ? T.s : Math.max(T.s, T.e - 2)); stop = k === 's' ? Math.min(T.e, T.s + 2.5) : T.e; }      // let go of an end = hear that end
$('fix').onclick = () => { if (cur) { halt(); fix(!EDIT); } }; $('fixok').onclick = keep;
let nudge; document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { if (!EDIT) return; const k = b.dataset.e, c = cur; halt(); setEnd(k, T[k] + +b.dataset.d); clearTimeout(nudge); nudge = setTimeout(() => { if (cur === c && T) hear(k); }, 450); });
cv.addEventListener('pointermove', e => { if (drag && T) setEnd(drag.k, TT(e.clientX - cv.getBoundingClientRect().left - drag.off)); });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { if (drag) { const k = drag.k; drag = null; if (T) hear(k); } });
cv.addEventListener('pointerdown', e => { if (!cur) return; e.preventDefault();
  if (EDIT) { const x = e.clientX - cv.getBoundingClientRect().left, ds = Math.abs(x - X(T.s)), de = Math.abs(x - X(T.e)); if (Math.min(ds, de) < 30) { halt(); const k = ds === de ? (x < X(T.s) ? 's' : 'e') : ds < de ? 's' : 'e'; drag = { k, off: x - X(T[k]) }; cv.setPointerCapture(e.pointerId); return; } }
  tok++; lastT = null; const t = TT(e.clientX - cv.getBoundingClientRect().left); audio.paused ? playFrom(t) : audio.currentTime = t; draw(); });
addEventListener('resize', draw); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { colours(); draw(); });

// ---- one question ----
// the server hands out a few questions at a time and keeps two people off the same one
function more() {
  const have = [...new Set([...Q, ...SKIP, ...OUT.map(a => a[0])])].slice(-1500);
  return asking ||= fetch(CFG.api + '/api/next', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lid: LID, have, since: since() }) })
    .then(r => { if (!r.ok) throw new Error('next ' + r.status); return r.json(); })
    .then(j => { PPS = j.pps; left(j.left, j.of); sangat(j.today); for (const x of j.items) { if (x.clip[0] === '/') x.clip = CFG.api + x.clip; BY[x.id] = x; if (!MINE[x.id] && !SKIP.has(x.id) && !Q.includes(x.id)) Q.push(x.id); } }).finally(() => { asking = null; });
}
const need = () => Math.min(1, .8 * (cur.b - cur.a));          // about one second of the blue part opens every answer (owner, Dec 24 2026)
function gate() {
  const ok = heard >= need(); for (const b of document.querySelectorAll('.ans button')) b.disabled = !ok;
  const h = ok ? '' : 'Play a second of the blue part to answer · ਪਹਿਲਾਂ ਸੁਣੋ'; if ($('hint').textContent !== h && !audio.error) $('hint').textContent = h;
}
// everything stays on one screen: the pangtis open under the button, nothing else goes away
function go(v) { view = v; if (v !== 'ask') hush(); $('vPick').classList.toggle('hide', v !== 'pick'); $('vFind').classList.toggle('hide', v !== 'find'); $('no').setAttribute('aria-expanded', String(v !== 'ask')); draw(); }
// the next clip plays by itself after an answer (one tap less per clip); the person can turn that off
let AUTO = LS.get('auto', true); const autoText = () => { $('auto').textContent = 'Auto-play: ' + (AUTO ? 'on' : 'off'); $('auto').setAttribute('aria-pressed', String(AUTO)); }; autoText();
$('auto').onclick = () => { AUTO = !AUTO; LS.set('auto', AUTO); autoText(); };
async function show(play) {
  if (update()) return; await FONT; if (!GA) { halt(); $('intro').classList.add('hide'); $('item').classList.add('hide'); $('fail').classList.remove('hide'); return; }
  halt(); $('lb').classList.remove('hide'); $('intro').classList.add('hide'); notice(); Q = Q.filter(id => id !== FRONT && !MINE[id] && !SKIP.has(id)); if (FRONT) Q.unshift(FRONT);
  if (!Q.length) { cur = null; try { await more(); } catch (e) { $('item').classList.add('hide'); $('fail').classList.remove('hide'); return; } }
  else if (Q.length < 3) more().then(() => { if (Q[1]) ahead.src = BY[Q[1]].clip; }).catch(() => {});
  const q = Q;
  if (!q.length) { cur = null; $('ds').textContent = ''; $('item').classList.add('hide'); $('done').classList.remove('hide'); return; }
  $('done').classList.add('hide'); $('item').classList.remove('hide');
  cur = BY[q[0]]; $('ds').textContent = cur.ds ? 'Goes into: ' + cur.ds : ''; heard = 0; lastT = null; fix(false); audio.src = cur.clip; $('play').innerHTML = PLAY;
  pangti($('pangti'), cur.g, cur.text); $('ids').textContent = cur.where; $('ids').classList.add('hide'); $('info').setAttribute('aria-expanded', 'false');
  $('undo').disabled = !BY[HIST.at(-1)]; go('ask'); gate(); scrollTo(0, 0); if (q[1]) ahead.src = BY[q[1]].clip; if (play && AUTO && !document.hidden) playFrom(Math.max(0, cur.a - 1.5), true);
}
// a small thank-you for each new answer: "Saved +1" pops up at the very bottom of the screen with a burst around it, about two seconds. It stays below all
// Gurbani: on a screen too low for that only the count moves, and it goes away at once when a list of pangtis opens. It never takes a tap or holds up the next clip.
function hush() { document.querySelectorAll('.fx').forEach(e => e.remove()); const t = $('toast'); t.classList.remove('on', 'yay'); t.style.visibility = 'hidden'; }
function cheer(text) {
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches || !document.body.animate, t = $('toast'); hush();
  if (!calm) $('cday').animate([{ scale: 1 }, { scale: 1.55, offset: .35 }, { scale: 1 }], { duration: 700, easing: 'ease-out' });
  requestAnimationFrame(() => {
    if (view !== 'ask' || $('pangti').getBoundingClientRect().bottom > innerHeight - 150) return;
    toast(text + ' · +1', 2200); if (calm) return; t.classList.add('yay');
    t.animate([{ scale: .5 }, { scale: 1.14, offset: .5 }, { scale: 1 }], { duration: 450, easing: 'ease-out' });
    const x = innerWidth / 2, y = innerHeight - parseFloat(getComputedStyle(t).bottom) - t.offsetHeight / 2;
    for (let i = 0; i < 18; i++) { const a = Math.PI * (i + .5) / 18, R = i % 2 ? 1 : .72, dx = -Math.cos(a) * R * Math.min(150, innerWidth / 2 - 12), dy = -Math.sin(a) * R * 84, e = document.createElement('i'), at = (p, s) => `translate(-50%,-50%) translate(${dx * p}px,${dy * p}px) scale(${s})`;
      e.className = 'fx ' + ['', 'navy', 'green'][i % 3]; e.setAttribute('aria-hidden', 'true'); e.style.left = x + 'px'; e.style.top = y + 'px'; document.body.append(e);
      e.animate([{ transform: at(.1, .6), opacity: 1 }, { transform: at(.9, 1.1), opacity: 1, offset: .35 }, { transform: at(1, 1), opacity: 1, offset: .65 }, { transform: at(1.03, .2), opacity: 0 }], { duration: 1500 + 25 * (i % 5), easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' }).onfinish = () => e.remove(); }
  });
}
function answer(k, verse) {
  if (!cur) return; halt(); const id = cur.id, first = !MINE[id]; MINE[id] = k;
  const timed = moved() && (k === 'same' || verse);
  OUT = OUT.filter(a => a[0] !== id); OUT.push(timed ? [id, k, verse || null, { s: T.s, e: T.e, is: cur.a, ie: cur.b }] : [id, k, verse || null]);
  HIST = [...HIST.filter(x => x !== id), id].slice(-20); FRONT = null; LS.set('mine', MINE); LS.set('out', OUT); LS.set('hist', HIST);
  const said = timed ? '✓ Saved with your timing' : '✓ Saved'; send(); show(true); if (first) { today(1); cheer(said); } else toast(said);
}
// Bani is shown the way SikhiToTheMax Web does it: BaniDB's `gurmukhi` text, looked up by verse ID and never changed, in Gurbani Akhar Heavy.
// Never in a device's own font (those can draw some marks wrongly): without this font no pangti is shown and the page asks to try again.
let GA = false; const FONT = Promise.race([document.fonts.load('30px "Gurbani Akhar Heavy"').then(f => { GA = f.length > 0; }).catch(() => {}), new Promise(r => setTimeout(r, 20000))]);
function pangti(el, g, label) {
  el.classList.add('ga'); el.setAttribute('aria-label', label); el.replaceChildren(...g.split(' ').flatMap((x, i) => { const s = document.createElement('span'); s.textContent = x; return i ? [' ', s] : [s]; }));      // a word stays whole on its line
}
const pbtn = (id, g) => { const b = document.createElement('button'); b.className = 'pa pangti'; b.lang = 'pa'; b.translate = false; pangti(b, g, 'Pangti, verse ' + id); b.onclick = () => answer('different', id); return b; };
const SH = {}, shard = (d, k) => SH[d + k] ||= get(`${CFG.data}g/${d}/${k}.json`).catch(e => { delete SH[d + k]; throw e; });
const bani = k => SH['b' + k] ||= get(`b/${k}.json`).catch(e => { delete SH['b' + k]; throw e; });
const load = async id => pbtn(id, (await bani(Math.floor(id / 2000)))[id]);
// first the few pangtis closest to what was heard in the blue part (ready at once); the rest of the Shabad is one tap away
function openPick() {
  if ($('no').disabled) return; if (view !== 'ask') return go('ask'); go('pick'); const l = cur.l || []; $('plist').scrollTop = 0; $('plist').replaceChildren(...l.map(x => pbtn(...x)));
  $('moreSh').classList.toggle('hide', !l.length); if (!l.length) shabad();
}
async function shabad() {
  const c = cur, L = $('plist'), l = c.l || [], w = document.createElement('p'); w.textContent = 'Loading…'; L.append(w); $('moreSh').classList.add('hide');
  try { const ids = (await shard('shabad', Math.floor(c.s / 500)))[c.s] || [], at = ids.indexOf(c.v), near = ids.filter(i => i !== c.v && !l.some(x => x[0] === i)).sort((x, y) => Math.abs(ids.indexOf(x) - at) - Math.abs(ids.indexOf(y) - at));
    const b = await Promise.all(near.map(load)); if (cur === c) w.replaceWith(...b); } catch (e) { w.textContent = 'Could not load. Please go back and try again.'; }
}
$('moreSh').onclick = shabad;
$('play').onclick = toggle; $('back3').onclick = () => { if (cur) playFrom((audio.currentTime || 0) - 3); };
$('info').onclick = () => $('info').setAttribute('aria-expanded', String(!$('ids').classList.toggle('hide')));
$('yes').onclick = () => { if (!$('yes').disabled) answer('same'); }; $('no').onclick = openPick; $('unsure').onclick = () => { if (!$('unsure').disabled) answer('cannot_tell'); };
document.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { if (!b.disabled) answer(b.dataset.k); });
$('fback').onclick = () => go('pick');
$('undo').onclick = () => { const id = HIST.pop(); if (!id || !BY[id]) return; LS.set('hist', HIST); delete MINE[id]; LS.set('mine', MINE); today(-1); SKIP.delete(id); FRONT = id; show(); };
$('skip').onclick = () => { if (cur) { SKIP.add(cur.id); FRONT = null; show(true); } };

// ---- first-letter search: only the typed side is lenient; the database letters are never changed ----
const KEYS = 'ੳਅੲਸਹਕਖਗਘਙਚਛਜਝਞਟਠਡਢਣਤਥਦਧਨਪਫਬਭਮਯਰਲਵੜ', CODE = 'aAeshkKgG|cCjJ\\tTfFxqQdDnpPbBmXrlvV', ALSO = { s: 'S', K: '^', g: 'Z', j: 'z', P: '&', l: 'L', a: 'E<' };
let FL = null, typed = '', st = 0;
$('keys').innerHTML = [...KEYS].map((k, i) => `<button data-c="${i}">${k}</button>`).join('');
$('other').onclick = async () => { go('find'); typed = ''; paint(); if (!FL) { $('sinfo').textContent = 'Loading…'; try { FL = await get(CFG.data + 'g/fl.json'); } catch (e) { $('sinfo').textContent = 'Could not load. Please go back and try again.'; return; } } paint(); };
$('keys').onclick = e => { const b = e.target.closest('button'); if (b) { typed += CODE[+b.dataset.c]; paint(); } }; $('bk').onclick = () => { typed = typed.slice(0, -1); paint(); };
async function paint() {
  $('typed').textContent = [...typed].map(c => KEYS[CODE.indexOf(c)]).join(''); $('slist').textContent = ''; const my = ++st; if (!FL) return;
  if (typed.length < 3) { $('sinfo').textContent = 'Tap 3 or more letters'; return; }
  const re = new RegExp([...typed].map(c => '[' + (c + (ALSO[c] || '')).replace(/[\\\]^|<-]/g, '\\$&') + ']').join('')), hits = [];
  for (const [id, fl] of FL) { const m = fl.search(re); if (m >= 0) hits.push([m ? 1 : 0, id]); if (hits.length > 400) break; }
  hits.sort((x, y) => x[0] - y[0] || x[1] - y[1]); $('sinfo').textContent = hits.length ? '' : 'No match';
  try { const b = await Promise.all(hits.slice(0, 25).map(async ([, id]) => load(id))); if (my === st) $('slist').replaceChildren(...b); } catch (e) { $('sinfo').textContent = 'Could not load. Please try again.'; }
}

// ---- sending: right away; kept on the device and tried again until it is taken ----
let busy = false, wait = 0, few = 50;
function again() {                                                             // answers the server refused are offered again after every new version of the page
  if (!CFG.version || LS.get('refusedV', '') === CFG.version) return; const R = LS.get('refused', []); LS.set('refusedV', CFG.version); if (!R.length) return;
  for (const x of R) { OUT.push(...x.a.filter(a => !OUT.some(o => o[0] === a[0]))); COUT.push(...x.c); } LS.set('out', OUT); LS.set('cout', COUT); LS.set('refused', []);
}
async function send() {
  if (busy || (!OUT.length && !COUT.length) || Date.now() < wait) return;
  busy = true; if (!LS.get('okAt', 0)) LS.set('okAt', Date.now()); const A = OUT.slice(0, few), C = few > 1 ? COUT.slice(0, 5) : A.length ? [] : COUT.slice(0, 1);
  try {
    const r = await fetch(CFG.api + '/api/answers', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lid: LID, answers: A, comments: C, since: since() }) }), j = await r.json().catch(() => ({}));
    if (r.status === 429 || r.status === 503) wait = Date.now() + 1000 * (j.retry_s || 15);
    // refused (not busy, not down): send one at a time, so one answer the server does not take never holds up the others; that one stays on the device
    if (r.status === 400 && A.length + C.length > 1) { few = 1; return; }
    if (r.status === 400) { LS.set('refused', [...LS.get('refused', []), { t: Date.now(), a: A, c: C }].slice(-200)); OUT = OUT.filter(x => !A.includes(x)); COUT = COUT.filter(x => !C.includes(x)); LS.set('out', OUT); LS.set('cout', COUT); return; }
    if (!r.ok) throw 0; if (OUT.length <= A.length) few = 50; left(j.left); sangat(j.today); LS.set('okAt', Date.now()); SENT = [...SENT.filter(x => Date.now() - x.t < 14 * 864e5), { t: Date.now(), boot: j.boot, a: A }].slice(-300); LS.set('sent', SENT);
    OUT = OUT.filter(x => !A.includes(x)); COUT = COUT.filter(x => !C.includes(x)); LS.set('out', OUT); LS.set('cout', COUT); fresh();
  } catch (e) { wait = Math.max(wait, Date.now() + 8000); } finally { busy = false; notice(); if (OUT.length || COUT.length) setTimeout(send, Math.max(1000, wait - Date.now() + 200)); }
}
$('fsend').onclick = () => { const t = $('ftext').value.trim().slice(0, 500); if (!t) return; COUT.push([cur ? cur.id : '_page', t]); LS.set('cout', COUT); $('ftext').value = ''; toast('ਧੰਨਵਾਦ ਜੀ'); send(); };

// ---- leaderboard: opens in place; a name is optional and only sent when the person saves one ----
let B = null, btab = 'today', bh = 0; const NOTE = $('bnote').textContent;
function rows() {
  if (!B) return; const t = B[btab]; $('bday').setAttribute('aria-pressed', String(btab === 'today')); $('ball').setAttribute('aria-pressed', String(btab === 'all'));
  $('blist').replaceChildren(...t.top.map(x => { const li = document.createElement('li'), r = document.createElement('i'), n = document.createElement('span'), c = document.createElement('b'); r.textContent = x.rank; n.textContent = x.name + (x.me ? ' (you)' : ''); c.textContent = x.n.toLocaleString('en'); li.append(r, n, c); if (x.me) li.className = 'me'; return li; }));
  $('brest').textContent = t.top.length ? '' : 'Nobody yet. Be the first!'; $('bname').placeholder = B.auto ? 'Use your own name (optional)' : 'Your name (optional)';
}
async function board(name) {
  try {
    const r = await fetch(CFG.api + '/api/board', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lid: LID, since: since(), ...(name === undefined ? {} : { name }) }) }), j = await r.json().catch(() => ({}));
    if (!r.ok) { $('bnote').textContent = j.error === 'name' ? 'Please use 2 to 24 letters, no numbers or links.' : j.error === 'answer first' ? 'Answer one clip first, then add your name.' : 'Could not save just now. Please try again in a while.'; return; }
    B = j; if (name !== undefined || document.activeElement !== $('bname')) $('bname').value = j.name; if (name !== undefined) { $('bnote').textContent = NOTE; toast(j.name ? '✓ Saved' : 'Name removed'); } rows();
  } catch (e) { $('bnote').textContent = 'The leaderboard could not be loaded. Your answers are safe.'; }
}
// the guide and the board open under their buttons, one at a time
function box(id) { for (const [b, x] of [['gopen', 'guide'], ['bopen', 'board']]) { const on = x === id && $(x).classList.contains('hide'); $(x).classList.toggle('hide', !on); $(b).setAttribute('aria-expanded', String(on)); if (on) $(x).scrollIntoView({ block: 'nearest' }); } }
$('gopen').onclick = () => box('guide');
$('bopen').onclick = () => { box('board'); if (!$('board').classList.contains('hide')) { $('bnote').textContent = NOTE; board().then(() => $('board').scrollIntoView({ block: 'nearest' })); } };
$('bday').onclick = () => { btab = 'today'; rows(); }; $('ball').onclick = () => { btab = 'all'; rows(); };
$('bform').onsubmit = e => { e.preventDefault(); $('bname').blur(); board($('bname').value.trim()); };
const fresh = () => { if (!$('board').classList.contains('hide')) { clearTimeout(bh); bh = setTimeout(() => board(), 1500); } };      // open: keeps up with each answer

// ---- a new version of this page: everybody gets it without doing anything ----
let NEW = null;
async function versions() { try { const c = await get('config.json' + bust()); if (c.version && c.version !== CFG.version) { NEW = c.version; if (idle()) update(); } } catch (e) {} }
const idle = () => !cur || (audio.paused && !heard && !T && view === 'ask' && $('board').classList.contains('hide') && !$('ftext').value);
function update() {                                                       // only between two questions, and only once per version; answers still on this device stay on it
  if (!NEW || FRONT || $('ftext').value || document.activeElement === $('bname')) return false; try { if (sessionStorage.getItem('sl:upd') === NEW) return false; sessionStorage.setItem('sl:upd', NEW); } catch (e) { return false; }
  halt(); location.replace(location.pathname + '?v=' + encodeURIComponent(NEW)); return true;
}

// ---- status: is the collecting side alive? ----
async function live() {
  let L = null, ok = false; try { L = await get(CFG.data + 'live.json' + bust()); } catch (e) {}
  try { const h = await get(CFG.api + '/api/health?since=' + since()); ok = h.ok; left(h.left, h.of); sangat(h.today); fresh(); const lost = SENT.filter(x => x.boot !== h.boot);     // the server restarted: send what it may have lost once more
    if (lost.length) { SENT = SENT.filter(x => x.boot === h.boot); LS.set('sent', SENT); const have = new Set(OUT.map(a => a[0])); for (const x of lost) for (const a of x.a) if (!have.has(a[0]) && MINE[a[0]] === a[1]) { OUT.push(a); have.add(a[0]); } LS.set('out', OUT); send(); } } catch (e) { ok = false; }
  const c = L && L.state === 'paused' ? '' : ok ? 'g' : 'a'; $('stat').firstElementChild.className = c; $('stat').lastElementChild.textContent = L && L.state === 'paused' ? 'Paused' : ok ? '' : 'Answers wait on this device';
}
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || !cur || /^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return; const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); if (!e.repeat) toggle(); return; } if (e.repeat) return;
  if (view === 'pick' && k >= '1' && k <= '9') return $('plist').children[k - 1]?.click();
  if (view !== 'find') ({ a: $('yes'), s: $('no'), d: $('simran'), f: $('katha'), g: $('instruments'), h: $('silence'), j: $('unsure'), k: EDIT ? $('fixok') : $('fix'), z: $('undo'), arrowright: $('skip') })[k]?.click();
  if (k === 'escape') go(view === 'find' ? 'pick' : 'ask');
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { halt(); send(); } else versions(); });

// ---- start ----
try {
  CFG = await get('config.json' + bust());
  again(); send(); setInterval(send, 30000);                                   // waiting answers first, also when no new clips can be loaded
  try { await more(); } catch (e) { await new Promise(r => setTimeout(r, 3000)); await more(); }
  colours(); today(0); left(LS.get('left', null)); $('ver').textContent = 'Version ' + CFG.version;
  const begin = () => { LS.set('seen', 1); show(); };
  $('start').onclick = begin;
  if (LS.get('seen', 0)) show(); else $('intro').classList.remove('hide');
  notice(); send(); live(); setInterval(live, 60000); setInterval(versions, 60000); requestAnimationFrame(tick);
} catch (e) { console.error(e); $('fail').classList.remove('hide'); }
window.__sl = { versions, audio, cur: () => cur, view: () => view, out: () => OUT, heard: v => { if (v !== undefined) { heard = v; gate(); } return heard; }, mix, setLid: v => { LID = v; } };
