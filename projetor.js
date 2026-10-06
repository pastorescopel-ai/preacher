const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = document.getElementById('s');
function draw(m) {
  if (!window.__authed) return;
  if (!m || m.type === 'black') { el.className = 'black'; el.innerHTML = ''; return; }
  el.className = '';
  if (m.type === 'verse') el.innerHTML = `<div class="ref">${esc(m.ref)}</div><div class="v">${esc(m.text)}</div>`;
  else el.innerHTML = `<div class="k">${esc(m.kicker)}</div><h1 class="t">${esc(m.title)}</h1>${m.sub ? `<div class="st">${esc(m.sub)}</div>` : ''}`;
}
const KEY = 'preacher_proj';
if ('BroadcastChannel' in window) new BroadcastChannel('preacher').onmessage = e => draw(e.data);
addEventListener('storage', e => { if (e.key === KEY) try { draw(JSON.parse(e.newValue)); } catch {} });
const fs = document.getElementById('fs');
fs.onclick = () => { document.documentElement.requestFullscreen?.(); fs.classList.add('gone'); };

/* nuvem: telão em outro aparelho */
const lg = document.getElementById('lg');
function login(msg) {
  lg.style.display = 'flex';
  lg.innerHTML = `<form id="f" style="display:grid;gap:10px;width:min(340px,86vw)"><b style="color:#ffd60a;font-size:20px">Preacher · Telão</b><small style="color:#9aa3c7">${msg || 'Entre com a mesma conta do tablet.'}</small>
  <input id="e" type="email" placeholder="e-mail" required style="padding:12px;border-radius:10px;border:0"><input id="p" type="password" placeholder="senha" required style="padding:12px;border-radius:10px;border:0">
  <div id="ts"></div><button style="padding:12px;border-radius:10px;border:0;background:#ffd60a;font-weight:800;cursor:pointer">Entrar</button></form>`;
  const cap = Cloud.captcha(document.getElementById('ts'));
  document.getElementById('f').onsubmit = async ev => { ev.preventDefault(); if (cap.on && !cap.token) return login('Conclua a verificação de segurança.'); const { error } = await Cloud.signIn(document.getElementById('e').value, document.getElementById('p').value, cap.token); if (error) login(error.message); };
}
async function startCloud() {
  if (!Cloud.available) return;
  Cloud.onauth = u => { if (u) { lg.style.display = 'none'; connect(); } else { window.__authed = false; el.className = 'black'; el.innerHTML = ''; login(); } };
  if (await Cloud.init()) connect(); else login();
}
let ch;
async function connect() { lg.style.display = 'none'; window.__authed = true; const s = await Cloud.getLive(); if (s) draw(s); ch && ch.unsubscribe?.(); ch = Cloud.watch(draw); }
startCloud();
