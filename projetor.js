'use strict';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stage = document.getElementById('stage');
let cur = null;

/* ---------- camadas ---------- */
function layer(m) {
  const d = document.createElement('div'); d.className = 'layer';
  if (!m || m.type === 'black') d.classList.add('black');
  else if (m.type === 'image') { d.classList.add('img'); const i = new Image(); i.src = m.url; i.alt = ''; d.appendChild(i); }
  else if (m.type === 'verse') d.innerHTML = `<div class="ref">${esc(m.ref)}</div><div class="v">${esc(m.text)}</div>`;
  else if (m.type === 'wait') d.innerHTML = `<div class="logo">${esc(m.title || 'PREACHER')}</div>${m.sub ? `<div class="st">${esc(m.sub)}</div>` : ''}`;
  else d.innerHTML = `<div class="k">${esc(m.kicker)}</div><h1 class="t">${esc(m.title)}</h1>${m.sub ? `<div class="st">${esc(m.sub)}</div>` : ''}`;
  return d;
}

/* ---------- transições (Web Animations) ---------- */
const E = 'cubic-bezier(.2,.8,.2,1)';
const TR = {
  none: () => [],
  fade: (n, o, D) => [[n, [{ opacity: 0 }, { opacity: 1 }], D]],
  fadeblack: (n, o, D) => [[o, [{ opacity: 1 }, { opacity: 0 }], D / 2], [n, [{ opacity: 0 }, { opacity: 1 }], D / 2, D / 2]],
  blur: (n, o, D) => [[n, [{ opacity: 0, filter: 'blur(30px)' }, { opacity: 1, filter: 'blur(0)' }], D], [o, [{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(30px)' }], D]],
  slideL: (n, o, D) => [[n, [{ transform: 'translateX(100%)' }, { transform: 'none' }], D]],
  slideR: (n, o, D) => [[n, [{ transform: 'translateX(-100%)' }, { transform: 'none' }], D]],
  slideU: (n, o, D) => [[n, [{ transform: 'translateY(100%)' }, { transform: 'none' }], D]],
  slideD: (n, o, D) => [[n, [{ transform: 'translateY(-100%)' }, { transform: 'none' }], D]],
  push: (n, o, D) => [[n, [{ transform: 'translateX(100%)' }, { transform: 'none' }], D], [o, [{ transform: 'none' }, { transform: 'translateX(-100%)' }], D]],
  zoomin: (n, o, D) => [[n, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], D]],
  zoomout: (n, o, D) => [[n, [{ opacity: 0, transform: 'scale(1.5)' }, { opacity: 1, transform: 'none' }], D]],
  kenburns: (n, o, D) => [[n, [{ opacity: 0 }, { opacity: 1 }], D], [n, [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }], 20000, 0, true]],
  wipe: (n, o, D) => [[n, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], D]],
  iris: (n, o, D) => [[n, [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }], D]],
  blinds: (n, o, D) => { n.style.webkitMaskImage = n.style.maskImage = 'linear-gradient(90deg,#000 var(--p),transparent var(--p))'; n.style.webkitMaskSize = n.style.maskSize = '12.5% 100%'; return [[n, [{ '--p': '0%' }, { '--p': '100%' }], D]]; },
  flip: (n, o, D) => [[o, [{ transform: 'rotateY(0)' }, { transform: 'rotateY(-90deg)' }], D / 2], [n, [{ transform: 'rotateY(90deg)' }, { transform: 'rotateY(0)' }], D / 2, D / 2]],
  cube: (n, o, D) => { n.style.transformOrigin = 'left center'; o.style.transformOrigin = 'right center'; return [[o, [{ transform: 'translateX(0) rotateY(0)' }, { transform: 'translateX(-100%) rotateY(-90deg)' }], D], [n, [{ transform: 'translateX(100%) rotateY(90deg)' }, { transform: 'none' }], D]]; }
};
function show(m) {
  const n = layer(m), o = cur, D = Math.max(100, +(m && m.dur) || 600), t = TR[m && m.tr] ? m.tr : 'fade';
  stage.appendChild(n); cur = n;
  if (!o || t === 'none') { [...stage.children].forEach(c => c !== cur && c.remove()); return; }
  let done = 0; const list = TR[t](n, o, D);
  list.forEach(([el, kf, dur, delay = 0, hold]) => {
    const a = el.animate(kf, { duration: dur, delay, easing: E, fill: hold ? 'forwards' : 'both' });
    if (!hold) a.onfinish = () => { if (++done >= list.filter(x => !x[4]).length) { n.style.maskImage = n.style.webkitMaskImage = ''; [...stage.children].forEach(c => c !== cur && c.remove()); } };
  });
  setTimeout(() => [...stage.children].forEach(c => c !== cur && c.remove()), D + 300);
}
const preload = urls => (urls || []).forEach(u => { const i = new Image(); i.src = u; });

/* ---------- conexão ---------- */
const bar = document.getElementById('cf'), dot = document.getElementById('dot'), st = document.getElementById('st');
function status(ok, t) { bar.classList.add('on'); dot.className = ok ? 'ok' : ''; st.textContent = t; if (ok) setTimeout(() => bar.classList.remove('on'), 4000); }
function ask(msg) {
  const f = document.getElementById('form'); f.style.display = 'flex';
  f.innerHTML = `<form id="f" style="display:grid;gap:10px;width:min(340px,86vw)"><b style="color:#ffd60a;font-size:20px">Preacher · Telão</b><small style="color:#9aa3c7">${esc(msg || 'Digite o código do telão (ou abra o link que o app enviou).')}</small>
  <input id="c" placeholder="código" required style="padding:12px;border-radius:10px;border:0"><button style="padding:12px;border-radius:10px;border:0;background:#ffd60a;font-weight:800;cursor:pointer">Conectar</button></form>`;
  document.getElementById('f').onsubmit = e => { e.preventDefault(); const c = document.getElementById('c').value.trim(); if (c) { history.replaceState(null, '', '?c=' + encodeURIComponent(c)); f.style.display = 'none'; connect(c); } };
}
let ch; const myId = Math.random().toString(36).slice(2);
function connect(code) {
  const cfg = window.PREACHER_CFG;
  if (!window.supabase || !cfg) return status(false, 'Sem conexão com a nuvem');
  const sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } });
  ch = sb.channel('tl-' + code, { config: { broadcast: { self: false } } });
  ch.on('broadcast', { event: 'state' }, ({ payload }) => show(payload))
    .on('broadcast', { event: 'preload' }, ({ payload }) => preload(payload.urls))
    .subscribe(s => {
      if (s === 'SUBSCRIBED') { status(true, 'Conectado ao pregador'); const hi = first => ch.send({ type: 'broadcast', event: 'hello', payload: { id: myId, first } }); hi(true); clearInterval(window.__hi); window.__hi = setInterval(() => hi(false), 8000); }
      else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') status(false, 'Reconectando...');
    });
  try { localStorage.setItem('preacher_screen_code', code); } catch {}
}
show({ type: 'wait', title: 'PREACHER', sub: 'Aguardando o pregador' });
if ('BroadcastChannel' in window) new BroadcastChannel('preacher').onmessage = e => show(e.data);
const fs = document.getElementById('fs');
fs.onclick = () => { document.documentElement.requestFullscreen?.(); fs.classList.add('gone'); };
const code = new URLSearchParams(location.search).get('c') || (() => { try { return localStorage.getItem('preacher_screen_code'); } catch { return null; } })();
code ? connect(code) : ask();
