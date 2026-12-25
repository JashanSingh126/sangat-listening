// Sangat listening. Ids, answers and times only are sent; every pangti shown is the database text, set as text, never edited.
const $ = id => document.getElementById(id), HF = 'https://huggingface.co', bust = () => '?v=' + Date.now();
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const LS = { get: (k, d) => { try { const v = localStorage.getItem('sl:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('sl:' + k, JSON.stringify(v)); } catch (e) {} } };
const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => $('toast').classList.remove('on'), 1300); };
const PLAY = '▶ Play · <span class="pa" lang="pa" style="display:inline">ਸੁਣੋ</span>';
let CFG, D, BY = {}, OPEN = { order: [] }, PPS = 20;
let LID = LS.get('lid', null);
if (!LID) { LID = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); LS.set('lid', LID); }
const mix = s => { let h = 2166136261; for (const c of LID + s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };

// ---- sign-in with Hugging Face, only while there is no no-account server ----
let S = LS.get('session', null);
const hub = () => import('https://cdn.jsdelivr.net/npm/@huggingface/hub@2.18.1/+esm');
const HERE = location.origin + location.pathname.replace(/index\.html$/, '');
const canSend = () => { if (S && S.exp < Date.now() + 60000) { S = null; LS.set('session', null); } return !!CFG.api || !!S; };
async function finishSignIn() {
  if (!(location.search.includes('code=') && location.search.includes('state='))) return;
  try { const r = await (await hub()).oauthHandleRedirectIfPresent();
    if (r) { S = { token: r.accessToken, user: r.userInfo.preferred_username, exp: +new Date(r.accessTokenExpiresAt) }; LS.set('session', S); } } catch (e) { toast('Sign-in did not finish. Please try again.'); }
  history.replaceState(null, '', location.pathname);
}
const signIn = async () => { try { location.href = await (await hub()).oauthLoginUrl({ clientId: CFG.client_id, scopes: CFG.scopes, redirectUrl: HERE }); } catch (e) { toast('Sign-in could not open. Please try again.'); } };
const notice = () => { const n = OUT.length; $('notice').classList.toggle('hide', canSend() || !$('intro').classList.contains('hide'));
  $('notice').firstElementChild.textContent = n ? `${n} answer${n > 1 ? 's' : ''} not sent yet. Sign in with Hugging Face (free) to send.` : 'Sign in with Hugging Face (free) to send answers.'; };

// ---- state ----
let MINE = LS.get('mine', {}), OUT = LS.get('out', []), COUT = LS.get('cout', []), HIST = LS.get('hist', []), SENT = LS.get('sent', []), SKIP = new Set(), FRONT = null;
let cur = null, view = 'ask', T = null, pick = null, heard = 0, edges = { s: false, e: false }, stopAt = null, drag = null;
const day = () => new Date().toLocaleDateString('en-CA');
function today(d) { const t = LS.get('today', {}); if (t.day !== day()) { t.day = day(); t.n = 0; } t.n = Math.max(0, t.n + d); LS.set('today', t); $('today').textContent = t.n ? `${t.n} done today, thank you · ਧੰਨਵਾਦ ਜੀ` : ''; }

// ---- sound ----
const audio = new Audio(); audio.preload = 'auto'; const ahead = new Audio(); ahead.preload = 'auto'; ahead.muted = true;
let lastT = null, tok = 0;
function playFrom(t, end) {
  const my = ++tok; stopAt = end ?? null; lastT = null;
  const go = () => { if (my !== tok) return; audio.currentTime = Math.max(0, t); audio.play().catch(() => toast('Tap Play again')); };
  audio.readyState >= 1 ? go() : (audio.addEventListener('loadedmetadata', go, { once: true }), audio.load());
}
function halt() { tok++; audio.pause(); stopAt = null; }
function tick() {
  if (cur) {
    const t = audio.currentTime;
    if (!audio.paused) {
      if (lastT !== null && t > lastT && t - lastT < 1) heard += Math.max(0, Math.min(t, cur.b) - Math.max(lastT, cur.a));
      lastT = t; if (stopAt !== null && t >= stopAt) { halt(); audio.currentTime = stopAt ?? t; }
      gate(); draw();
    } else lastT = null;
  }
  requestAnimationFrame(tick);
}
for (const e of ['play', 'pause', 'ended', 'seeked']) audio.addEventListener(e, () => { $('play').innerHTML = audio.paused ? PLAY : '❚❚ Pause'; draw(); });
audio.addEventListener('error', () => { if (cur) $('hint').textContent = 'This clip did not load. Please tap Skip.'; });
const lo = () => view === 'time' ? T.s : cur.a, hi = () => view === 'time' ? T.e : cur.b;
function toggle() { if (!cur) return; if (!audio.paused) return halt(); const t = audio.currentTime;
  playFrom(view === 'time' ? lo() : t < .05 || t >= hi() - .1 ? Math.max(0, cur.a - 1.5) : t, view === 'time' ? hi() : null); }
function hear(k) { edges[k] = true; $('e' + k.toUpperCase()).classList.add('ok'); gate(); k === 's' ? playFrom(T.s, Math.min(T.e, T.s + 2.5)) : playFrom(Math.max(T.s, T.e - 2.5), T.e); }

// ---- the picture of the sound ----
const cv = $('wave'), cx = cv.getContext('2d'); let COL = {};
function colours() { const c = getComputedStyle(document.documentElement); for (const k of ['blue', 'wave', 'ink', 'bg']) COL[k] = c.getPropertyValue('--' + k).trim(); }
const PADX = 12, X = t => PADX + (cv.clientWidth - 2 * PADX) * t / cur.len, TT = x => Math.max(0, Math.min(cur.len, (x - PADX) / (cv.clientWidth - 2 * PADX) * cur.len));
function draw() {
  if (!cur || !cv.clientWidth) return; const r = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
  cx.setTransform(r, 0, 0, r, 0, 0); cx.clearRect(0, 0, w, h);
  const a = lo(), b = hi(), n = Math.floor((w - 2 * PADX) / 4), W = cur.w;
  cx.globalAlpha = .14; cx.fillStyle = COL.blue; cx.fillRect(X(a), 0, X(b) - X(a), h); cx.globalAlpha = 1;
  for (let i = 0; i < n; i++) { const t0 = i / n * cur.len, i0 = Math.floor(t0 * PPS), i1 = Math.max(i0 + 1, Math.floor((i + 1) / n * cur.len * PPS)); let m = 0; for (let j = i0; j < i1 && j < W.length; j++) m = Math.max(m, parseInt(W[j], 36) / 35);
    const H = Math.max(3, m * (h - 26)); cx.fillStyle = t0 >= a && t0 <= b ? COL.blue : COL.wave; cx.fillRect(PADX + i * 4, (h - H) / 2, 2.6, H); }
  if (view === 'time') for (const t of [a, b]) { cx.fillStyle = COL.ink; cx.fillRect(X(t) - 1.5, 0, 3, h); cx.beginPath(); cx.arc(X(t), t === a ? 12 : h - 12, 11, 0, 7); cx.fill(); cx.fillStyle = COL.bg; for (const d of [-3, 1]) cx.fillRect(X(t) + d, (t === a ? 12 : h - 12) - 5, 2, 10); }
  cx.fillStyle = '#dc2626'; cx.fillRect(X(Math.min(audio.currentTime || 0, cur.len)) - 1, 0, 2, h);
  $('tnow').textContent = (audio.currentTime || 0).toFixed(1) + ' s'; $('tblue').textContent = `blue ${a.toFixed(1)} – ${b.toFixed(1)} s`;
}
function setEdge(k, t) { t = Math.round(t * 20) / 20; T[k] = k === 's' ? Math.max(0, Math.min(t, T.e - .4)) : Math.min(cur.len, Math.max(t, T.s + .4)); edges[k] = false; $('e' + k.toUpperCase()).classList.remove('ok'); gate(); draw(); }
const ex = e => e.clientX - cv.getBoundingClientRect().left;
cv.addEventListener('pointerdown', e => { if (!cur) return; e.preventDefault(); const x = ex(e);
  if (view === 'time') { const ds = Math.abs(x - X(T.s)), de = Math.abs(x - X(T.e)); if (Math.min(ds, de) < 44) { halt(); drag = ds === de ? (x < X(T.s) ? 's' : 'e') : ds < de ? 's' : 'e'; drag = { k: drag, off: x - X(T[drag]) }; cv.setPointerCapture(e.pointerId); } return; }
  tok++; stopAt = null; lastT = null; const t = TT(x); audio.paused ? playFrom(t) : audio.currentTime = t; draw(); });
cv.addEventListener('pointermove', e => { if (drag) setEdge(drag.k, TT(ex(e) - drag.off)); });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { if (drag) { const k = drag.k; drag = null; hear(k); } });      // let go of a handle = hear that end
addEventListener('resize', draw); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { colours(); draw(); });

// ---- one question ----
const queue = () => OPEN.order.map((id, n) => [id === FRONT ? -1 : Math.floor(n / 20), mix(id), id]).filter(([, , id]) => BY[id] && !MINE[id] && !SKIP.has(id)).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]);
const need = () => Math.max(1, Math.min(20, .6 * (cur.b - cur.a)));          // seconds of the blue part to hear before Yes
function gate() {
  const some = heard >= Math.min(1.5, need()), full = heard >= need(); $('yes').disabled = !full; $('no').disabled = $('unsure').disabled = !some;
  const h = !some ? 'Listen first · ਪਹਿਲਾਂ ਸੁਣੋ' : !full ? 'Keep listening to say Yes' : ''; if ($('hint').textContent !== h && !audio.error) $('hint').textContent = h;
  $('save').disabled = !(edges.s && edges.e);
}
function go(v) { view = v; for (const [k, i] of Object.entries({ ask: 'vAsk', time: 'vTime', pick: 'vPick', find: 'vFind' })) $(i).classList.toggle('hide', k !== v); draw(); }
function show() {
  halt(); const q = queue(); $('intro').classList.add('hide'); notice();
  if (!q.length) { cur = null; $('item').classList.add('hide'); $('done').classList.remove('hide'); return; }
  $('done').classList.add('hide'); $('item').classList.remove('hide');
  cur = BY[q[0]]; heard = 0; lastT = null; T = null; pick = null; audio.src = CFG.data + cur.clip; $('play').innerHTML = PLAY;
  $('pangti').textContent = cur.text; $('ids').textContent = cur.where; $('ids').classList.add('hide'); $('info').setAttribute('aria-expanded', 'false');
  $('undo').disabled = !HIST.length; go('ask'); gate(); scrollTo(0, 0); if (q[1]) ahead.src = CFG.data + BY[q[1]].clip;
}
function timing(verse, text) {
  // on about one question in four one handle starts 1.5 to 2.5 s off, so that a tap without listening can be told from a real check
  const h = mix(cur.id + '#t'); let s = cur.a, e = cur.b;
  if (h % 4 === 0) { const d = 1.5 + ((h >>> 8) % 100) / 100, out = (h >>> 3) & 1; if ((h >>> 2) & 1) s = out && s >= d ? s - d : e - s > d + 2 ? s + d : s; else e = out && cur.len - e >= d ? e + d : e - s > d + 2 ? e - d : e; }
  s = Math.round(s * 100) / 100; e = Math.round(e * 100) / 100;
  halt(); pick = verse || null; T = { s, e, is: s, ie: e }; edges = { s: false, e: false }; $('eS').classList.remove('ok'); $('eE').classList.remove('ok');
  if (text) $('pangti').textContent = text; go('time'); gate(); scrollTo(0, 0); hear('s');
}
function answer(k, verse, t) {
  if (!cur) return; halt(); const id = cur.id, first = !MINE[id]; MINE[id] = k;
  OUT = OUT.filter(a => a[0] !== id); OUT.push([id, k, verse || null, t ? { s: +t.s.toFixed(2), e: +t.e.toFixed(2), is: t.is, ie: t.ie } : null]);
  HIST = [...HIST.filter(x => x !== id), id].slice(-20); FRONT = null; LS.set('mine', MINE); LS.set('out', OUT); LS.set('hist', HIST);
  if (first) today(1); toast('✓ ' + (canSend() ? 'Saved' : 'Kept on this device')); send(); show();
}
const pbtn = (id, text) => { const b = document.createElement('button'); b.className = 'pa pangti'; b.lang = 'pa'; b.textContent = text; b.onclick = () => timing(id, text); return b; };
const SH = {}, shard = (d, k) => SH[d + k] ||= get(`${CFG.data}g/${d}/${k}.json`).catch(e => { delete SH[d + k]; throw e; });
const textOf = async id => (await shard('t', Math.floor(id / 2000)))[id];
async function openPick() {
  if ($('no').disabled) return; halt(); const c = cur; go('pick'); const L = $('plist'); L.textContent = 'Loading…';
  try { const ids = (await shard('shabad', Math.floor(c.s / 500)))[c.s] || [], at = ids.indexOf(c.v), near = ids.filter(i => i !== c.v).sort((x, y) => Math.abs(ids.indexOf(x) - at) - Math.abs(ids.indexOf(y) - at));
    const b = await Promise.all(near.map(async i => pbtn(i, await textOf(i)))); if (cur === c) L.replaceChildren(...b); } catch (e) { L.textContent = 'Could not load. Please go back and try again.'; }
}
$('play').onclick = toggle; $('back3').onclick = () => { if (cur) playFrom((audio.currentTime || 0) - 3); };
$('info').onclick = () => $('info').setAttribute('aria-expanded', String(!$('ids').classList.toggle('hide')));
$('yes').onclick = () => { if (!$('yes').disabled) timing(); }; $('no').onclick = openPick; $('unsure').onclick = () => { if (!$('unsure').disabled) answer('cannot_tell'); };
document.querySelectorAll('[data-k]').forEach(b => b.onclick = () => answer(b.dataset.k));
document.querySelectorAll('[data-hear]').forEach(b => b.onclick = () => hear(b.dataset.hear));
let nudgeT; document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const k = b.dataset.e; halt(); setEdge(k, T[k] + +b.dataset.d); clearTimeout(nudgeT); const c = cur; nudgeT = setTimeout(() => { if (cur === c && view === 'time') hear(k); }, 450); });
$('save').onclick = () => { if (!$('save').disabled) answer(pick ? 'different' : 'same', pick, T); };
$('tcant').onclick = () => answer(pick ? 'different' : 'same', pick, null);
const home = () => { halt(); pick = null; $('pangti').textContent = cur.text; go('ask'); };
$('tback').onclick = $('pback').onclick = home; $('fback').onclick = () => go('pick');
$('undo').onclick = () => { const id = HIST.pop(); if (!id || !BY[id]) return; LS.set('hist', HIST); delete MINE[id]; LS.set('mine', MINE); today(-1); SKIP.delete(id); FRONT = id; if (!OPEN.order.includes(id)) OPEN.order.unshift(id); show(); };
$('skip').onclick = () => { if (cur) { SKIP.add(cur.id); FRONT = null; show(); } };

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
  try { const b = await Promise.all(hits.slice(0, 25).map(async ([, id]) => pbtn(id, await textOf(id)))); if (my === st) $('slist').replaceChildren(...b); } catch (e) { $('sinfo').textContent = 'Could not load. Please try again.'; }
}

// ---- sending: right away; kept on the device and tried again until it is taken ----
let busy = false, wait = 0;
async function send() {
  if (busy || (!OUT.length && !COUT.length) || Date.now() < wait || !canSend()) return;
  busy = true; const A = OUT.slice(0, 50), C = COUT.slice(0, 5);
  try {
    if (CFG.api) {
      const r = await fetch(CFG.api + '/api/answers', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lid: LID, answers: A, comments: C }) }), j = await r.json().catch(() => ({}));
      if (r.status === 429 || r.status === 503) wait = Date.now() + 1000 * (j.retry_s || 15);
      if (!r.ok) throw 0; SENT = [...SENT.filter(x => Date.now() - x.t < 14 * 864e5), { t: Date.now(), boot: j.boot, a: A }].slice(-300); LS.set('sent', SENT);
    } else {
      const api = async (p, o = {}) => { const r = await fetch(HF + p, { ...o, headers: { Authorization: 'Bearer ' + S.token, 'Content-Type': 'application/json' } }); if (r.status === 401) { S = null; LS.set('session', null); } if (!r.ok) throw 0; return r.json(); };
      const base = `/api/datasets/${CFG.inbox}/discussions`; let n = LS.get('disc:' + S.user, null);
      if (!n) { const L = await api(`${base}?author=${encodeURIComponent(S.user)}&type=discussion&status=open`), d = (L.discussions || []).find(x => x.title === `Answers from ${S.user}` && x.author && x.author.name === S.user);
        n = d ? d.num : (await api(base, { method: 'POST', body: JSON.stringify({ title: `Answers from ${S.user}`, description: 'Listening answers: item ids, answers and times only.', pullRequest: false }) })).num; LS.set('disc:' + S.user, n); }
      await api(`${base}/${n}/comment`, { method: 'POST', body: JSON.stringify({ comment: 'Answers from the sangat listening page (item id, answer, verse ID, times).\n\n```json\n' + JSON.stringify({ v: 2, kind: 'sangat-answers', answers: A, comments: C }) + '\n```\n' }) });
    }
    OUT = OUT.filter(x => !A.includes(x)); COUT = COUT.filter(x => !C.includes(x)); LS.set('out', OUT); LS.set('cout', COUT);
  } catch (e) { wait = Math.max(wait, Date.now() + 8000); } finally { busy = false; notice(); if (OUT.length || COUT.length) setTimeout(send, Math.max(1000, wait - Date.now() + 200)); }
}
$('fsend').onclick = () => { const t = $('ftext').value.trim().slice(0, 500); if (!t) return; COUT.push([cur ? cur.id : '_page', t]); LS.set('cout', COUT); $('ftext').value = ''; toast('ਧੰਨਵਾਦ ਜੀ'); send(); };
$('signin').onclick = signIn;

// ---- status: is the collecting side alive? ----
async function live() {
  let L = null, ok = !!S; try { L = await get(CFG.data + 'live.json' + bust()); } catch (e) {}
  if (CFG.api) try { const h = await get(CFG.api + '/api/health'); ok = h.ok; const lost = SENT.filter(x => x.boot !== h.boot);     // the server restarted: send what it may have lost once more
    if (lost.length) { SENT = SENT.filter(x => x.boot === h.boot); LS.set('sent', SENT); const have = new Set(OUT.map(a => a[0])); for (const x of lost) for (const a of x.a) if (!have.has(a[0]) && MINE[a[0]] === a[1]) { OUT.push(a); have.add(a[0]); } LS.set('out', OUT); send(); } } catch (e) { ok = false; }
  const c = L && L.state === 'paused' ? '' : ok ? 'g' : 'a'; $('stat').firstElementChild.className = c; $('stat').lastElementChild.textContent = L && L.state === 'paused' ? 'Paused' : ok ? 'Live' : CFG.api ? 'Answers wait on this device' : '';
}
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || !cur || e.target.tagName === 'TEXTAREA') return; const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); if (!e.repeat) toggle(); return; } if (e.repeat) return;
  if (view === 'ask') ({ 1: $('yes'), 2: $('no'), 3: $('unsure'), z: $('undo'), arrowright: $('skip') })[k]?.click();
  else if (view === 'time' && k === 'enter' && e.target.tagName !== 'BUTTON') $('save').click();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { halt(); send(); } });

// ---- start ----
try {
  CFG = await get('config.json' + bust()); await finishSignIn();
  [D, OPEN] = await Promise.all([get(CFG.data + 'items2.json' + bust()), get(CFG.data + 'open.json' + bust())]);
  PPS = D.pps; for (const x of D.items) BY[x.id] = x; colours(); today(0); $('ver').textContent = 'Version ' + CFG.version;
  $('who').textContent = CFG.api ? 'with a random id made by this device; your network address is never kept, only a scrambled form of it' : 'under your Hugging Face username';
  const begin = () => { LS.set('seen', 1); show(); };
  if (!canSend()) { $('start').firstChild.textContent = 'Sign in and start · '; $('tryit').classList.remove('hide'); }
  $('tryit').onclick = begin; $('start').onclick = () => { if (canSend()) begin(); else { LS.set('seen', 1); signIn(); } };
  if (LS.get('seen', 0)) show(); else $('intro').classList.remove('hide');
  notice(); send(); live(); setInterval(live, 60000); setInterval(send, 30000); setInterval(async () => { try { OPEN = await get(CFG.data + 'open.json' + bust()); } catch (e) {} }, 180000); requestAnimationFrame(tick);
} catch (e) { console.error(e); $('fail').classList.remove('hide'); }
window.__sl = { audio, cur: () => cur, T: () => T, view: () => view, out: () => OUT, heard: v => { if (v !== undefined) { heard = v; gate(); } return heard; }, mix, setLid: v => { LID = v; } };
