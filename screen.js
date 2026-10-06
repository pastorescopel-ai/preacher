'use strict';
/* Conexão com o telão: canal Realtime Broadcast com código secreto (sem login no computador do datashow). */
const Screen = (() => {
  const KEY = 'preacher_code';
  const rnd = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join(''); };
  let code = (() => { try { return localStorage.getItem(KEY); } catch { return null; } })();
  if (!code) { code = rnd(); try { localStorage.setItem(KEY, code); } catch {} }
  let ch = null, last = null, count = 0, timer = null; const subs = new Set(), seen = {};
  const recount = () => { const n = Object.values(seen).filter(t => Date.now() - t < 22000).length; if (n !== count) { count = n; notify(); } };
  const notify = () => subs.forEach(f => f(count));
  const api = {
    get code() { return code; }, get count() { return count; },
    link() { return new URL('projetor.html?c=' + code, location.href).href; },
    on(f) { subs.add(f); return () => subs.delete(f); },
    connect() {
      if (ch || !Cloud.client) return;
      ch = Cloud.client.channel('tl-' + code, { config: { broadcast: { self: false } } });
      ch.on('broadcast', { event: 'hello' }, ({ payload }) => {
        const id = (payload && payload.id) || 'x', fresh = !seen[id] || (payload && payload.first); seen[id] = Date.now();
        if (fresh && last) ch.send({ type: 'broadcast', event: 'state', payload: last });
        recount();
      }).subscribe();
      timer = setInterval(recount, 4000);
    },
    disconnect() { if (ch) { ch.unsubscribe(); ch = null; } clearInterval(timer); for (const k in seen) delete seen[k]; count = 0; last = null; notify(); },
    send(payload) { last = payload; ch && ch.send({ type: 'broadcast', event: 'state', payload }); },
    preload(urls) { ch && ch.send({ type: 'broadcast', event: 'preload', payload: { urls } }); },
    renew() { api.disconnect(); code = rnd(); try { localStorage.setItem(KEY, code); } catch {} api.connect(); }
  };
  return api;
})();

/* janela "Conectar telão": QR, link, AirDrop (folha de compartilhamento), copiar, abrir */
function connectModal() {
  const b = document.createElement('div'); b.className = 'mback';
  const link = Screen.link();
  let qr = '';
  try { const q = qrcode(0, 'M'); q.addData(link); q.make(); qr = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); } catch {}
  b.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><h3>Conectar telão</h3>
   <p class="mut" style="margin:0 0 10px">Abra este link no computador ligado ao datashow. Ele conecta sozinho, sem login.</p>
   <div class="qr">${qr || ''}</div>
   <p class="conn" id="cs"></p>
   <input readonly value="${esc(link)}" onclick="this.select()" style="font-size:13px">
   <div class="row" style="justify-content:flex-start">
    ${navigator.share ? '<button class="btn" id="sh">Enviar (AirDrop)</button>' : ''}<button class="btn ghost" id="cp">Copiar link</button><button class="btn ghost" id="op">Abrir aqui</button></div>
   <div class="row"><button class="btn ghost sm" id="nw">Gerar novo código</button><span class="sp"></span><button class="btn" id="cl">Fechar</button></div></div>`;
  const upd = n => { const e = b.querySelector('#cs'); if (e) { e.textContent = n ? `● ${n} telão conectado` : '○ Nenhum telão conectado ainda'; e.className = 'conn' + (n ? ' ok' : ''); } };
  upd(Screen.count); const off = Screen.on(upd);
  const close = () => { off(); b.classList.add('out'); setTimeout(() => b.remove(), 260); };
  b.onclick = e => { if (e.target === b) close(); };
  document.body.appendChild(b);
  b.querySelector('#cl').onclick = close;
  b.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copiado', 'ok'); } catch { b.querySelector('input').select(); } };
  b.querySelector('#op').onclick = () => open(link, 'preacher_telao', 'width=1280,height=720');
  const sh = b.querySelector('#sh'); if (sh) sh.onclick = () => navigator.share({ title: 'Telão do Preacher', text: 'Abra no computador do datashow:', url: link }).catch(() => {});
  b.querySelector('#nw').onclick = async () => { if (await modal({ title: 'Gerar novo código?', html: 'O link atual deixa de funcionar. Você terá de abrir o novo link no telão.', ok: 'Gerar', cancel: 'Cancelar' })) { Screen.renew(); close(); connectModal(); } };
}
