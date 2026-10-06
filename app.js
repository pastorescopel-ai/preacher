'use strict';
const APP_VERSION = '2026.10.06-1';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => crypto.randomUUID();
const isUuid = x => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const LS = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

/* ---------- formato de texto do esboço ---------- */
const LABELS = { 'ideia central': 'ideia', 'por que é verdade': 'porque', 'ilustração': 'ilus', 'aplicação': 'aplic', 'citação': 'cit', 'transição': 'trans' };
const LABEL_NAMES = Object.fromEntries(Object.entries(LABELS).map(([k, v]) => [v, k]));
function parseOutline(txt) {
  const topics = []; let t = null;
  for (const raw of txt.split('\n')) {
    const line = raw.trim(); if (!line) continue;
    if (line.startsWith('## ')) { t = { title: line.slice(3).trim(), sub: '', verse: null, blocks: [] }; topics.push(t); continue; }
    if (!t) { t = { title: 'Introdução', sub: '', verse: null, blocks: [] }; topics.push(t); }
    let m;
    if ((m = line.match(/^img:\s*(\d+)$/i))) t.img = +m[1];
    else if ((m = line.match(/^v:\s*(.+?)\s*\|\s*(.+)$/i))) t.verse = { ref: m[1], text: m[2] };
    else if ((m = line.match(/^slide:\s*(.+)$/i))) t.sub = m[1];
    else if (line.startsWith('- ')) t.blocks.push({ type: 'li', text: line.slice(2) });
    else if ((m = line.match(/^([^:]{3,22}):\s*(.+)$/)) && LABELS[m[1].toLowerCase()]) t.blocks.push({ type: LABELS[m[1].toLowerCase()], text: m[2] });
    else t.blocks.push({ type: 'p', text: line });
  }
  return topics;
}
function outlineText(topics) {
  return topics.map(t => ['## ' + t.title, t.sub && 'slide: ' + t.sub, t.img && 'img: ' + t.img, t.verse && `v: ${t.verse.ref} | ${t.verse.text}`,
    ...t.blocks.map(b => b.type === 'li' ? '- ' + b.text : b.type === 'p' ? b.text : `${LABEL_NAMES[b.type]}: ${b.text}`)].filter(Boolean).join('\n')).join('\n\n');
}

/* ---------- dados ---------- */
const SEED = [{
  id: 'demo', title: 'Intimidade com Cristo', theme: 'Filipenses 3:7-11', minutes: 40, folder: 'Pregação', fav: true,
  baseRef: 'João 17:3', baseText: 'Esta é a vida eterna: que te conheçam, o único Deus verdadeiro, e a Jesus Cristo, a quem enviaste.',
  topics: parseOutline(`## Introdução
slide: Todo mundo quer intimidade, mas qual é o preço?
Todos falam em ter mais intimidade com Jesus, mas poucos perguntam o que isso custa.
Ideia central: Conhecer Cristo de forma íntima exige que abramos mão de tudo que colocamos no lugar dele.

## O que Paulo tinha
slide: O que você confia no lugar de Cristo?
v: Filipenses 3:4-6 | Embora eu mesmo tivesse razões para ter tal confiança. Se alguém pensa que tem razões para confiar na carne, eu ainda mais.
- Paulo lista credenciais religiosas reais: linhagem, zelo, irrepreensibilidade pela lei.
- Não eram coisas ruins, eram as melhores que um judeu poderia ter.
Por que é verdade: O perigo não é só o pecado óbvio, é confiar em coisas boas no lugar de Cristo.
Aplicação: Nós também temos nossa lista. Vale perguntar: no que estamos confiando de fato?
Transição: Mas Paulo não ficou na lista, ele tomou uma decisão.

## A decisão de Paulo
slide: Considerei perda
v: Filipenses 3:7-9 | Mas o que para mim era lucro, passei a considerar perda, por causa de Cristo. Mais do que isso, considero tudo como perda, comparado com a suprema grandeza do conhecimento de Cristo Jesus, meu Senhor.
- "Considerei perda" é uma decisão tomada, não sentimento flutuante.
Citação: Não é difícil sacrificar grandes coisas a Deus; mas sacrificar pequenas coisas, as coisas comuns, isso é o que nos é pedido. (Oswald Chambers)

## O que é conhecê-lo
slide: Conhecê-lo de verdade
- Poder da ressurreição e comunhão nos sofrimentos.`)
}];
let msgs = [];
const save = m => { LS.set('preacher_msgs', msgs); if (m && Cloud.on) Cloud.upsert(m).catch(e => toast('Erro ao salvar na nuvem: ' + e.message)); };
function toast(t, kind) { const d = document.createElement('div'); d.className = 'toast ' + (kind || ''); d.textContent = t; d.style.bottom = (88 + document.querySelectorAll('.toast').length * 66) + 'px'; document.body.appendChild(d); setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 320); }, 3800); }
function modal({ title, html = '', ok = 'OK', cancel = null, danger = false }) {
  return new Promise(res => {
    const b = document.createElement('div'); b.className = 'mback';
    b.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><h3>${esc(title)}</h3><div class="mut">${html}</div><div class="row">${cancel ? `<button class="btn ghost" data-r="0">${esc(cancel)}</button>` : ''}<button class="btn ${danger ? 'danger' : ''}" data-r="1">${esc(ok)}</button></div></div>`;
    const close = v => { b.classList.add('out'); setTimeout(() => b.remove(), 260); res(v); };
    b.onclick = e => { if (e.target === b) close(false); const r = e.target.closest('[data-r]'); if (r) close(r.dataset.r === '1'); };
    document.body.appendChild(b); b.querySelector('[data-r="1"]').focus();
  });
}
let syncing = null;
function syncFromCloud() { return syncing || (syncing = doSync().finally(() => { syncing = null; })); }
async function doSync() {
  try {
    let remote = await Cloud.list();
    const flag = 'preacher_seeded_' + Cloud.user.id;
    if (!remote.length && !LS.get(flag, false)) {
      const first = SEED.map(m => ({ ...m, id: uid() })); await Cloud.upsertMany(first); LS.set(flag, true); remote = first;
    }
    msgs = remote; LS.set('preacher_msgs', msgs);
  } catch (e) { msgs = LS.get('preacher_msgs', []); toast('Nuvem indisponível: ' + e.message); }
}
const find = id => msgs.find(m => m.id === id);

/* ---------- telão (sincronização) ---------- */
const bc = 'BroadcastChannel' in window ? new BroadcastChannel('preacher') : null;
function project(payload) { bc && bc.postMessage(payload); Screen.send(payload); }

/* ---------- telas ---------- */
let view = 'home';
const app = $('#app');
app.innerHTML = '<p class="mut">Carregando...</p>';
function go(v, arg) { if (!Cloud.on) { v = 'conta'; arg = undefined; } document.body.classList.toggle('locked', !Cloud.on); view = v; render(arg); app.classList.remove('anim'); void app.offsetWidth; app.classList.add('anim'); document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.go === v)); scrollTo(0, 0); }
document.querySelectorAll('nav button').forEach(b => b.onclick = () => go(b.dataset.go));

function render(arg) {
  if (view === 'home') return home();
  if (view === 'msgs') return list();
  if (view === 'edit') return edit(arg);
  if (view === 'proj') return projScreen();
  if (view === 'conta') return conta();
}
function home() {
  const next = msgs.find(m => m.fav) || msgs[0];
  const h = new Date().getHours();
  app.innerHTML = `<h1>${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}, <span class="y">Pregador</span></h1>
  <p class="mut">Prepare sua mensagem. Deus usa o que você prepara.</p>
  ${next ? `<div class="card hero"><small class="y"><b>SUA PRÓXIMA PREGAÇÃO</b></small><h2 style="margin:6px 0">${esc(next.title)}</h2>
   <div class="mut">${esc(next.theme)} · ${next.minutes} min · ${next.topics.length} tópicos</div>
   <div class="row" style="margin-top:12px"><button class="btn" id="go-preach">▶ Iniciar pregação</button><button class="btn ghost" id="go-edit">Editar</button></div></div>` : ''}
  <div class="card"><small class="mut"><b>RESUMO</b></small><div class="stats">
   <div><b>${msgs.length}</b>mensagens</div><div><b>${new Set(msgs.map(m => m.folder).filter(Boolean)).size}</b>pastas</div><div><b>${msgs.filter(m => m.fav).length}</b>favoritas</div></div></div>`;
  if (next) { $('#go-preach').onclick = () => preach(next.id); $('#go-edit').onclick = () => { edit.tab = 'esb'; go('edit', next.id); }; }
}
function list() {
  const q = (list.q || '').toLowerCase();
  const shown = msgs.filter(m => (m.title + m.theme + (m.folder || '')).toLowerCase().includes(q));
  app.innerHTML = `<div class="row"><h1>Mensagens</h1><span class="sp"></span><button class="btn ghost" id="imp0">Importar PPT/PDF</button><button class="btn" id="new">+ Nova</button></div>
  <small class="mut">Versão ${APP_VERSION}</small><input id="q" placeholder="Buscar mensagem..." value="${esc(list.q || '')}" style="margin:12px 0">
  <div class="grid">${shown.map(m => `<div class="msg"><h3>${m.fav ? '<span class="y">★</span> ' : ''}${esc(m.title)}</h3>
   <small>${esc(m.theme)}${m.folder ? ' · ' + esc(m.folder) : ''}</small><small>${m.minutes} min · ${m.topics.length} tópicos${(m.slides || []).length ? ' · ' + m.slides.length + ' slides' : ''}</small>
   <div class="row"><button class="btn sm" data-p="${m.id}">▶ ${(m.slides || []).length ? 'Apresentar' : 'Pregar'}</button><button class="btn ghost sm" data-e="${m.id}">Editar</button><button class="btn ghost sm" data-s="${m.id}">Slides</button><button class="btn ghost sm" data-f="${m.id}">${m.fav ? '★' : '☆'}</button><button class="btn ghost sm" data-x="${m.id}" aria-label="Excluir">🗑</button></div></div>`).join('') || '<p class="mut">Nenhuma mensagem.</p>'}</div>`;
  $('#q').oninput = e => { list.q = e.target.value; const p = e.target.selectionStart; list(); const i = $('#q'); i.focus(); i.setSelectionRange(p, p); };
  $('#imp0').onclick = importNew;
  app.querySelectorAll('[data-x]').forEach(b => b.onclick = () => removeMsg(find(b.dataset.x), true));
  $('#new').onclick = () => { const m = { id: uid(), title: 'Nova mensagem', theme: '', minutes: 30, folder: '', fav: false, baseRef: '', baseText: '', topics: [], slides: [], deck: { transition: 'fade', dur: 600 } }; msgs.unshift(m); save(m); go('edit', m.id); };
  app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => preach(b.dataset.p));
  app.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { edit.tab = 'esb'; go('edit', b.dataset.e); });
  app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { edit.tab = 'sld'; go('edit', b.dataset.s); });
  app.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const m = find(b.dataset.f); m.fav = !m.fav; save(m); list(); });
}
async function removeMsg(m, stay) {
  if (!m) return;
  if (!(await modal({ title: 'Excluir palestra?', html: `"${esc(m.title)}" e seus slides serão apagados de todos os seus aparelhos.`, ok: 'Excluir', cancel: 'Cancelar', danger: true }))) return;
  msgs = msgs.filter(x => x !== m); save();
  if (Cloud.on) { Deck.removeFiles(m); Cloud.remove(m.id).catch(e => toast('Erro ao excluir na nuvem: ' + e.message)); }
  toast('Palestra excluída.', 'ok'); go('msgs');
}
function edit(id, tab) {
  const m = find(id); if (!m) return go('msgs');
  tab = tab || edit.tab || 'esb'; edit.tab = tab;
  app.innerHTML = `<div class="row"><h1>Editar</h1><span class="sp"></span><button class="btn ghost sm" id="tlb">Telão</button><button class="btn ghost sm" id="del">Excluir</button></div>
  <div class="tabs" id="etabs"><button data-t="esb" class="${tab === 'esb' ? 'on' : ''}">Esboço</button><button data-t="sld" class="${tab === 'sld' ? 'on' : ''}">Slides${(m.slides || []).length ? ' (' + m.slides.length + ')' : ''}</button></div>
  <div id="tab-esb" class="${tab === 'esb' ? '' : 'hide'}">
  <label>Título</label><input id="t" value="${esc(m.title)}"><label>Tema / texto bíblico</label><input id="th" value="${esc(m.theme)}">
  <div class="row"><div class="sp"><label>Duração (min)</label><input id="mi" type="number" min="1" value="${m.minutes}"></div><div class="sp"><label>Pasta</label><input id="fo" value="${esc(m.folder || '')}"></div></div>
  <label>Versículo base (referência)</label><input id="br" value="${esc(m.baseRef)}"><label>Versículo base (texto)</label><textarea id="bt" style="min-height:70px;font-family:inherit">${esc(m.baseText)}</textarea>
  <label>Esboço · "## Tópico", "- item", "Ideia central:", "Aplicação:", "Ilustração:", "Citação:", "Transição:", "v: Ref | texto", "slide: subtítulo", "img: 3" (liga o slide 3 ao tópico)</label>
  <textarea id="ou">${esc(outlineText(m.topics))}</textarea></div>
  <div id="tab-sld" class="${tab === 'sld' ? '' : 'hide'}"><div id="deckhost"></div></div>
  <div style="height:110px"></div>
  <div class="actionbar"><button class="btn ghost" id="cn">Cancelar</button><button class="btn ghost" id="pr">Salvar e ${(m.slides || []).length ? 'apresentar' : 'pregar'}</button><button class="btn" id="ok">Salvar</button></div>`;
  const commit = () => { Object.assign(m, { title: $('#t').value || 'Sem título', theme: $('#th').value, minutes: +$('#mi').value || 30, folder: $('#fo').value, baseRef: $('#br').value, baseText: $('#bt').value, topics: parseOutline($('#ou').value) }); save(m); };
  app.querySelectorAll('#etabs button').forEach(b => b.onclick = () => { commit(); edit(id, b.dataset.t); });
  $('#cn').onclick = () => go('msgs');
  $('#tlb').onclick = connectModal;
  $('#ok').onclick = () => { commit(); go('msgs'); };
  $('#pr').onclick = () => { commit(); preach(m.id); };
  $('#del').onclick = () => removeMsg(m);
  if (tab === 'sld') deckPanel(m, $('#deckhost'), commit, () => edit(id, 'sld'));
}
function projScreen() {
  const n = Screen.count;
  app.innerHTML = `<h1>Telão</h1><p class="mut">Conecte o computador do datashow com um toque. O slide muda sozinho quando você avança no tablet.</p>
  <div class="card"><div class="row"><span class="chip ${n ? 'ok' : ''}" id="chip"><i></i><span id="ctx">${n ? n + ' telão conectado' : 'Nenhum telão conectado'}</span></span><span class="sp"></span><button class="btn" id="cn2">Conectar telão</button></div>
   <p class="mut" style="margin:12px 0 0">Toque em <b>Conectar telão</b> e envie o link por AirDrop (ou leia o QR). No Mac, o link abre o telão já conectado, sem login.</p></div>
  <div class="card"><b>Controle do telão</b><div class="row" style="margin-top:10px"><button class="btn ghost" id="wt">Tela de espera</button><button class="btn ghost" id="bl">Tela preta</button></div></div>
  <div class="card"><b>Espelhamento (alternativa)</b><p class="mut">AirPlay ou cabo mostram a tela inteira do tablet. Para projetar só o slide, use o telão conectado.</p></div>`;
  $('#cn2').onclick = connectModal;
  $('#bl').onclick = () => project({ type: 'black', tr: 'fade' });
  $('#wt').onclick = () => project({ type: 'wait', title: 'PREACHER', sub: 'Bem-vindos', tr: 'fade' });
  const off = Screen.on(c => { const e = $('#ctx'); if (!e) return off(); e.textContent = c ? c + ' telão conectado' : 'Nenhum telão conectado'; $('#chip').classList.toggle('ok', !!c); });
}

const PW = p => { let n = 0; if (p.length >= 8) n++; if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n++; if (/\d/.test(p)) n++; if (/[^A-Za-z0-9]/.test(p) || p.length >= 14) n++; return n; };
async function conta(msg, mode = 'in') {
  if (!Cloud.available) { app.innerHTML = '<h1>Conta</h1><p class="mut">Nuvem indisponível (sem internet ao carregar a biblioteca). Recarregue com internet.</p>'; return; }
  if (Cloud.on) {
    const p = (await Cloud.profile().catch(() => null)) || {};
    app.innerHTML = `<h1>Conta</h1>
    <div class="card"><b>Meus dados</b><form id="pf"><label>Nome completo</label><input id="pn" value="${esc(p.full_name)}" autocomplete="name">
     <div class="row"><div class="sp"><label>Igreja</label><input id="pc" value="${esc(p.church)}"></div><div class="sp"><label>Função</label><input id="pr" value="${esc(p.role)}" placeholder="pastor, ancião, diácono..."></div></div>
     <div class="row"><div class="sp"><label>Cidade</label><input id="pi" value="${esc(p.city)}"></div><div class="sp"><label>Telefone</label><input id="pp" type="tel" value="${esc(p.phone)}" autocomplete="tel"></div></div>
     <div class="row" style="margin-top:14px"><button class="btn" id="sv">Salvar meus dados</button></div></form></div>
    <div class="card"><b>E-mail</b><p class="mut" style="margin:4px 0 0">Atual: ${esc(Cloud.user.email)}</p><form id="ef"><label>Novo e-mail</label><input id="ne" type="email" autocomplete="email">
     <div class="row" style="margin-top:12px"><button class="btn ghost" id="se">Alterar e-mail</button></div></form></div>
    <div class="card"><b>Senha</b><form id="wf"><label>Nova senha (mín. 8, com letras e números)</label><input id="n1" type="password" autocomplete="new-password"><div class="meter"><i id="mt2"></i></div>
     <label>Repetir nova senha</label><input id="n2" type="password" autocomplete="new-password"><div class="row" style="margin-top:12px"><button class="btn ghost" id="sw">Alterar senha</button></div></form></div>
    <div class="card"><p class="mut" style="margin:0 0 10px">Sincronizado com a nuvem. Versão do app: <b>${APP_VERSION}</b></p><div class="row"><button class="btn ghost" id="upd">Buscar atualização</button><button class="btn ghost" id="out">Sair</button></div></div>`;
    $('#pf').onsubmit = async ev => { ev.preventDefault(); const b = $('#sv'); b.disabled = true; try { await Cloud.saveProfile({ full_name: $('#pn').value.trim(), church: $('#pc').value.trim(), role: $('#pr').value.trim(), city: $('#pi').value.trim(), phone: $('#pp').value.trim() }); toast('Dados salvos.', 'ok'); } catch (e) { toast('Erro: ' + e.message); } b.disabled = false; };
    $('#ef').onsubmit = async ev => { ev.preventDefault(); const e = $('#ne').value.trim(); if (!e) return toast('Informe o novo e-mail.'); try { await Cloud.changeEmail(e); await modal({ title: 'Confirme o novo e-mail', html: 'Enviamos um link de confirmação. A troca só vale depois de confirmar.' }); } catch (er) { toast('Erro: ' + er.message); } };
    $('#n1').oninput = e => { const n = PW(e.target.value), m = $('#mt2'); m.style.width = n * 25 + '%'; m.style.background = ['#ef4444', '#ef4444', '#fb923c', '#ffd60a', '#34d399'][n]; };
    $('#wf').onsubmit = async ev => { ev.preventDefault(); const a = $('#n1').value; if (a.length < 8 || PW(a) < 3) return toast('Senha fraca: use 8 ou mais caracteres, com letras e números.'); if (a !== $('#n2').value) return toast('As senhas não são iguais.'); try { await Cloud.changePassword(a); $('#n1').value = $('#n2').value = ''; toast('Senha alterada.', 'ok'); } catch (er) { toast('Erro: ' + er.message); } };
    $('#upd').onclick = async () => { try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); } catch {} location.reload(); };
    $('#out').onclick = async () => { await Cloud.signOut(); conta(); }; return;
  }
  const up = mode === 'up';
  setTimeout(() => { const f = $('#fm'); if (f) f.insertAdjacentHTML('afterend', `<p class="mut" style="font-size:12px;margin-top:18px">Versão ${APP_VERSION}</p>`); }, 0);
  app.innerHTML = `<h1>Conta</h1><div class="tabs"><button data-m="in" class="${up ? '' : 'on'}">Entrar</button><button data-m="up" class="${up ? 'on' : ''}">Criar conta</button></div>
  <p class="mut" id="msg">${esc(msg || (up ? 'Seus dados ficam protegidos e só você acessa suas mensagens.' : 'Entre para guardar tudo na nuvem e usar o telão em outro aparelho.'))}</p>
  <form id="fm" autocomplete="on"><div class="fld ${up ? '' : 'closed'}" style="max-height:${up ? 520 : 0}px"><label>Nome completo</label><input id="nm" autocomplete="name">
   <div class="row"><div class="sp"><label>Igreja</label><input id="ch"></div><div class="sp"><label>Função</label><input id="rl" placeholder="pastor, ancião, diácono..."></div></div>
   <div class="row"><div class="sp"><label>Cidade</label><input id="ci"></div><div class="sp"><label>Telefone (opcional)</label><input id="ph" type="tel" autocomplete="tel"></div></div></div>
  <label>E-mail</label><input id="em" type="email" autocomplete="email" required>
  <label>Senha${up ? ' (mín. 8, com letras e números)' : ''}</label><input id="pw" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" required>
  <div class="fld ${up ? '' : 'closed'}" style="max-height:${up ? 220 : 0}px"><div class="meter"><i id="mt"></i></div><label>Repetir senha</label><input id="pw2" type="password" autocomplete="new-password">
   <label style="display:flex;gap:8px;align-items:center;margin-top:14px"><input id="tm" type="checkbox" style="width:auto"> Uso pessoal e responsável; não compartilharei minha conta.</label></div>
  <input id="hp" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;width:1px;height:1px" aria-hidden="true">
  <div id="ts" style="margin-top:12px"></div>
  <div class="row" style="margin-top:14px"><button class="btn" id="go">${up ? 'Criar conta' : 'Entrar'}</button></div></form>`;
  app.querySelectorAll('.tabs button').forEach(b => b.onclick = () => conta('', b.dataset.m));
  const cap = Cloud.captcha($('#ts'));
  if (up) $('#pw').oninput = e => { const n = PW(e.target.value); const m = $('#mt'); m.style.width = n * 25 + '%'; m.style.background = ['#ef4444', '#ef4444', '#fb923c', '#ffd60a', '#34d399'][n]; };
  const fail = t => { $('#msg').textContent = t; $('#msg').style.color = 'var(--r)'; cap.reset(); };
  $('#fm').onsubmit = async ev => {
    ev.preventDefault(); if ($('#hp').value) return;
    const em = $('#em').value.trim(), pw = $('#pw').value;
    if (cap.on && !cap.token) return fail('Conclua a verificação de segurança.');
    const btn = $('#go'); btn.disabled = true;
    if (!up) { const { error } = await Cloud.signIn(em, pw, cap.token); if (error) { btn.disabled = false; fail(error.message); } return; }
    if (!$('#nm').value.trim()) { btn.disabled = false; return fail('Informe seu nome completo.'); }
    if (PW(pw) < 3 || pw.length < 8) { btn.disabled = false; return fail('Senha fraca: use 8 ou mais caracteres, com letras e números.'); }
    if (pw !== $('#pw2').value) { btn.disabled = false; return fail('As senhas não são iguais.'); }
    if (!$('#tm').checked) { btn.disabled = false; return fail('Confirme o termo de uso.'); }
    const data = { full_name: $('#nm').value.trim(), church: $('#ch').value.trim(), role: $('#rl').value.trim(), city: $('#ci').value.trim(), phone: $('#ph').value.trim() };
    const { data: r, error } = await Cloud.signUp(em, pw, data, cap.token); btn.disabled = false;
    if (error) return fail(error.message);
    if (!r.session) { await modal({ title: 'Confirme seu e-mail', html: 'Enviamos um link de confirmação. Depois de confirmar, volte e toque em Entrar.' }); conta('', 'in'); }
  };
}
Cloud.onauth = async u => {
  if (u) { Screen.connect(); await syncFromCloud(); go(view === 'conta' ? 'home' : view); return; }
  Screen.disconnect(); msgs = []; try { localStorage.removeItem('preacher_msgs'); localStorage.removeItem('preacher_proj'); } catch {}
  const pv = $('#preach'); pv.classList.add('hide'); document.body.style.overflow = ''; clearInterval(P.tick); go('conta');
};

/* ---------- modo pregação ---------- */
const P = { m: null, i: 0, run: false, acc: 0, t0: 0, verse: false, open: false, tick: null, wake: null, urls: {}, black: false };
const fmt = ms => { const s = Math.floor(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
async function preach(id) {
  const m = find(id); if (!m) return;
  Object.assign(P, { m, i: 0, run: false, acc: 0, verse: false, open: false, black: false, urls: {} });
  if (!m.topics.length) { modal({ title: 'Sem tópicos', html: 'Esta mensagem ainda não tem tópicos. Escreva o esboço primeiro.' }); return go('edit', id); }
  if ((m.slides || []).length) P.urls = await Deck.prepare(m);
  const pv = $('#preach'); pv.classList.remove('hide', 'leave'); pv.classList.add('enter'); document.body.style.overflow = 'hidden';
  navigator.wakeLock?.request('screen').then(w => P.wake = w).catch(() => {});
  drawPreach(); sendSlide();
  clearInterval(P.tick); P.tick = setInterval(tick, 250);
}
function leave() {
  clearInterval(P.tick); P.wake?.release?.(); const pv = $('#preach'); pv.classList.remove('enter'); pv.classList.add('leave'); setTimeout(() => { pv.classList.add('hide'); pv.classList.remove('leave'); }, 300); document.body.style.overflow = ''; project({ type: 'black' });
}
const topic = () => P.m.topics[P.i];
const verseOf = () => topic().verse || (P.m.baseRef ? { ref: P.m.baseRef, text: P.m.baseText } : null);
const deckOf = () => ({ tr: (P.m.deck && P.m.deck.transition) || 'fade', dur: (P.m.deck && P.m.deck.dur) || 600 });
const slideOf = t => { const s = t.img && (P.m.slides || [])[t.img - 1], u = s && P.urls[s.path]; return u ? { s, u } : null; };
function sendSlide() {
  const t = topic(), d = deckOf(), im = slideOf(t); P.verse = false; P.black = false;
  project(im ? { type: 'image', url: im.u, tr: im.s.tr || d.tr, dur: d.dur } : { type: 'slide', kicker: P.m.title, title: (t.sub || t.title), sub: t.sub ? t.title : '', ...d });
  const next = P.m.topics.slice(P.i + 1, P.i + 4).map(slideOf).filter(Boolean).map(x => x.u); if (next.length) Screen.preload(next);
}
function blockHtml(blocks) {
  let out = '', ul = false;
  for (const b of blocks) {
    if (b.type !== 'li' && ul) { out += '</ul>'; ul = false; }
    if (b.type === 'li') { if (!ul) { out += '<ul>'; ul = true; } out += `<li>${esc(b.text)}</li>`; }
    else if (b.type === 'p') out += `<p>${esc(b.text)}</p>`;
    else if (b.type === 'trans') out += `<p class="trans">→ ${esc(b.text)}</p>`;
    else out += `<div class="blk ${b.type === 'cit' ? 'cit' : ''}"><i>${LABEL_NAMES[b.type]}</i>${esc(b.text)}</div>`;
  }
  return out + (ul ? '</ul>' : '');
}
const thumbOf = t => { const im = t && slideOf(t); return im ? `<img src="${esc(im.u)}" alt="">` : `<div class="stxt">${esc(t ? t.title : '')}</div>`; };
function stageHtml() {
  if (!(P.m.slides || []).length) return '';
  const nx = P.m.topics[P.i + 1];
  return `<div class="stage"><div class="sbox big"><i>AGORA · ${P.i + 1}/${P.m.topics.length}</i>${thumbOf(topic())}</div>
   <div class="sbox"><i>PRÓXIMO</i>${nx ? thumbOf(nx) : '<div class="stxt end">Fim</div>'}</div></div>
   <div class="film">${P.m.topics.map((x, k) => `<button data-k="${k}" class="${k === P.i ? 'cur' : ''}">${thumbOf(x)}<b>${k + 1}</b></button>`).join('')}</div>`;
}
function drawPreach(dir) {
  const prevFilm = $('#preach .film'), keepScroll = prevFilm ? prevFilm.scrollLeft : null;
  const t = topic(), v = verseOf(), n = P.m.topics.length;
  $('#preach').innerHTML = `<div class="bar"><button class="btn ghost sm" id="x">←</button><span class="sp"></span>
   <div class="clock"><small>HORA ATUAL</small><b id="now">--:--</b></div><div class="clock" id="tmr"><small>TEMPO DE MENSAGEM</small><b id="el">00:00</b></div>
   <button class="btn ghost sm" id="pp">${P.run ? '⏸' : '▶'}</button><span class="sp"></span></div>
  <div class="pbar"><small class="mut">TÓPICO ${P.i + 1} DE ${n}</small><span class="sp"></span><button class="chip" id="tl"><i></i>Telão</button><button class="btn ghost sm" id="bk">${P.black ? 'Mostrar' : 'Preto'}</button>
   <select id="jump">${P.m.topics.map((x, k) => `<option value="${k}" ${k === P.i ? 'selected' : ''}>${k + 1}. ${esc(x.title)}</option>`).join('')}</select></div>
  ${stageHtml()}
  <div class="body ${dir || ''}"><h1>${esc(P.m.title)}</h1><h2>${P.i + 1}. ${esc(t.title)}</h2>${blockHtml(t.blocks)}
   <div class="row" style="margin-top:20px"><button class="btn ghost" id="pv" ${P.i ? '' : 'disabled'}>← Anterior</button><button class="btn" id="nx" ${P.i < n - 1 ? '' : 'disabled'}>Próximo →</button></div></div>
  ${v ? `<button class="fab ${P.verse ? 'on' : ''}" id="fab" title="Projetar versículo">📖</button>
  <div id="drawer" class="${P.open ? 'open' : ''}"><small>VERSÍCULO${topic().verse ? '' : ' BASE'} · ${esc(v.ref)}</small><p>${esc(v.text)}</p></div>` : ''}`;
  $('#x').onclick = leave;
  $('#preach').querySelectorAll('.film button').forEach(b => b.onclick = () => { const k = +b.dataset.k; if (k === P.i) return; const d = k > P.i ? 'next' : 'prev'; P.i = k; drawPreach(d); sendSlide(); });
  const film = $('#preach .film');
  if (film) {
    const cur = film.querySelector('.cur'), goal = cur ? cur.offsetLeft - (film.clientWidth - cur.offsetWidth) / 2 : 0;
    film.style.scrollBehavior = 'auto';
    if (keepScroll == null) film.scrollLeft = Math.max(0, goal);          // primeira vez: já abre no slide atual
    else {
      film.scrollLeft = keepScroll;                                        // mantém onde estava (sem voltar ao início)
      if (cur && (cur.offsetLeft < keepScroll + 8 || cur.offsetLeft + cur.offsetWidth > keepScroll + film.clientWidth - 8)) {
        film.style.scrollBehavior = 'smooth'; film.scrollTo({ left: Math.max(0, goal) });  // só o trecho necessário, a partir de onde estava
      }
    }
  }
  $('#tl').onclick = connectModal;
  $('#bk').onclick = () => { if (P.black) sendSlide(); else { project({ type: 'black', tr: 'fade', dur: 400 }); P.black = true; } drawPreach(); };
  $('#pp').onclick = toggle;
  $('#jump').onchange = e => { const k = +e.target.value; const d = k > P.i ? 'next' : 'prev'; P.i = k; drawPreach(d); sendSlide(); };
  $('#pv').onclick = () => step(-1); $('#nx').onclick = () => step(1);
  if (v) { $('#drawer').onclick = () => { P.open = !P.open; $('#drawer').classList.toggle('open', P.open); };
    $('#fab').onclick = () => { if (P.verse) sendSlide(); else { project({ type: 'verse', ref: v.ref, text: v.text, ...deckOf() }); P.verse = true; } drawPreach(); }; }
  tick();
}
function step(d) { const k = P.i + d; if (k < 0 || k >= P.m.topics.length) return; P.i = k; drawPreach(d > 0 ? 'next' : 'prev'); sendSlide(); }
function toggle() { if (P.run) { P.acc += Date.now() - P.t0; P.run = false; } else { P.t0 = Date.now(); P.run = true; } drawPreach(); }
function tick() {
  const now = $('#now'); if (!now) return;
  const tl = $('#tl'); if (tl) tl.classList.toggle('ok', Screen.count > 0);
  const d = new Date(); now.textContent = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const ms = P.acc + (P.run ? Date.now() - P.t0 : 0), goal = P.m.minutes * 60000, pct = ms / goal;
  $('#el').textContent = fmt(ms);
  $('#tmr').className = 'clock ' + (pct >= 1 ? 'red' : pct >= .9 ? 'hot' : pct >= .75 ? 'warn' : '');
  $('#preach').classList.toggle('over', pct >= 1);
}
let swipeX = null;
$('#preach').addEventListener('touchstart', e => { swipeX = e.target.closest('.film') ? null : e.touches[0].clientX; }, { passive: true });
$('#preach').addEventListener('touchend', e => { if (swipeX == null) return; const dx = e.changedTouches[0].clientX - swipeX; swipeX = null; if (Math.abs(dx) > 70) step(dx < 0 ? 1 : -1); }, { passive: true });
addEventListener('keydown', e => { if ($('#preach').classList.contains('hide')) return;
  if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === ' ') { e.preventDefault(); toggle(); } else if (e.key === 'Escape') leave(); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
fetch('version.json', { cache: 'no-store' }).then(r => r.json()).then(async j => {
  if (j.v !== APP_VERSION && !sessionStorage.getItem('healed')) { sessionStorage.setItem('healed', '1'); try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); } catch {} location.reload(); }
}).catch(() => {});
document.body.classList.add('locked'); Cloud.init().then(async u => { if (u) { Screen.connect(); await syncFromCloud(); } go('home'); });
