'use strict';
/* Slides vindos do PowerPoint: PDF (visual) + PPTX (texto e notas), guardados no Supabase Storage. */
const TRANS = [['fade', 'Esmaecer'], ['fadeblack', 'Esmaecer pelo preto'], ['blur', 'Desfoque'], ['slideL', 'Deslizar (da direita)'], ['slideR', 'Deslizar (da esquerda)'], ['slideU', 'Deslizar (de baixo)'], ['slideD', 'Deslizar (de cima)'], ['push', 'Empurrar'], ['zoomin', 'Zoom para dentro'], ['zoomout', 'Zoom para fora'], ['kenburns', 'Ken Burns (zoom lento)'], ['wipe', 'Cortina'], ['iris', 'Círculo (íris)'], ['blinds', 'Persiana'], ['flip', 'Virar'], ['cube', 'Cubo 3D'], ['none', 'Instantânea (para etapas)']];
const transOpts = (sel, withDefault) => (withDefault ? `<option value="">Padrão da mensagem</option>` : '') + TRANS.map(([v, n]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${n}</option>`).join('');

const Deck = {
  libs: {},
  load(src) { return this.libs[src] || (this.libs[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Falha ao carregar biblioteca')); document.head.appendChild(s); })); },
  async pdfPages(file, onp) {
    await this.load('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise, out = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const pg = await pdf.getPage(i), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: Math.min(4, 2560 / v0.width) });
      const c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
      const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: cx, viewport: v, background: 'rgb(255,255,255)' }).promise;
      out.push(await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92))); onp && onp(i, pdf.numPages);
    }
    return out;
  },
  async pptxInfo(file) {
    await this.load('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    const zip = await JSZip.loadAsync(await file.arrayBuffer()), P = new DOMParser();
    const xml = async p => { const f = zip.file(p); return f ? P.parseFromString(await f.async('string'), 'application/xml') : null; };
    const paras = el => [...el.getElementsByTagName('a:p')].map(p => [...p.getElementsByTagName('a:t')].map(t => t.textContent).join('')).map(x => x.trim()).filter(Boolean);
    const pres = await xml('ppt/presentation.xml'), rels = await xml('ppt/_rels/presentation.xml.rels');
    const map = {}; [...rels.getElementsByTagName('Relationship')].forEach(r => map[r.getAttribute('Id')] = r.getAttribute('Target'));
    const ids = [...pres.getElementsByTagName('p:sldId')].map(e => e.getAttribute('r:id')), out = [], sz = pres.getElementsByTagName('p:sldSz')[0];
    out.size = sz ? { cx: +sz.getAttribute('cx'), cy: +sz.getAttribute('cy') } : null;
    for (const id of ids) {
      const target = (map[id] || '').replace(/^\/?(ppt\/)?/, ''), name = target.split('/').pop(), doc = await xml('ppt/' + target); if (!doc) continue;
      let title = '', body = [];
      for (const sp of doc.getElementsByTagName('p:sp')) {
        const ph = sp.getElementsByTagName('p:ph')[0], t = ph && ph.getAttribute('type'), ps = paras(sp);
        if (t === 'title' || t === 'ctrTitle') title = title || ps.join(' '); else if (t !== 'sldNum' && t !== 'ftr' && t !== 'dt') body.push(...ps);
      }
      if (!title && body.length) title = body.shift();
      let notes = []; const rd = await xml('ppt/slides/_rels/' + name + '.rels');
      const nr = rd && [...rd.getElementsByTagName('Relationship')].find(r => /notesSlide$/.test(r.getAttribute('Type')));
      if (nr) { const nd = await xml('ppt/notesSlides/' + nr.getAttribute('Target').split('/').pop()); if (nd) for (const sp of nd.getElementsByTagName('p:sp')) { const ph = sp.getElementsByTagName('p:ph')[0]; if (ph && ph.getAttribute('type') === 'body') notes.push(...paras(sp)); } }
      out.push({ title, body, notes });
    }
    return out;
  },
  // desenha os slides direto do .pptx (aproximado): usado quando não há PDF nem imagens
  async pptxRender(file, info, onp) {
    await this.load('https://cdn.jsdelivr.net/npm/pptx-preview@1.0.5/dist/pptx-preview.umd.js');
    await this.load('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
    const W = 1280, H = Math.round(W * (info && info.size ? info.size.cy / info.size.cx : 9 / 16));
    const host = document.createElement('div'); host.style.cssText = `position:fixed;left:-20000px;top:0;width:${W}px;pointer-events:none`; document.body.appendChild(host);
    try {
      await pptxPreview.init(host, { width: W, height: H, mode: 'list' }).preview(await file.arrayBuffer());
      await Promise.all([...host.querySelectorAll('img')].map(i => (i.decode ? i.decode().catch(() => {}) : 0)));
      await new Promise(r => setTimeout(r, 500));
      const ws = [...host.querySelectorAll('.pptx-preview-slide-wrapper')], out = [];
      for (let i = 0; i < ws.length; i++) {
        const c = await html2canvas(ws[i], { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false });
        out.push(await new Promise(r => c.toBlob(r, 'image/jpeg', 0.93))); onp && onp(i + 1, ws.length);
        await new Promise(r => setTimeout(r));
      }
      return out;
    } finally { host.remove(); }
  },
  async upload(m, blobs, onp) {
    const uid0 = Cloud.user.id, stamp = Date.now(), slides = [];
    for (let i = 0; i < blobs.length; i++) {
      const path = `${uid0}/${m.id}/${stamp}-${String(i + 1).padStart(3, '0')}.jpg`;
      const { error } = await Cloud.client.storage.from('slides').upload(path, blobs[i], { contentType: 'image/jpeg', upsert: true });
      if (error) throw error; slides.push({ path, tr: '' }); onp && onp(i + 1, blobs.length);
    }
    return slides;
  },
  async uploadFiles(m, files, onp) {
    const uid0 = Cloud.user.id, stamp = Date.now(), out = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i], ext = ({ 'image/png': 'png', 'image/webp': 'webp' })[f.type] || 'jpg', path = `${uid0}/${m.id}/${stamp}-a${String(i + 1).padStart(3, '0')}.${ext}`;
      const { error } = await Cloud.client.storage.from('slides').upload(path, f, { contentType: f.type || 'image/jpeg', upsert: true });
      if (error) throw error; out.push({ path, tr: '' }); onp && onp(i + 1, files.length);
    }
    return out;
  },
  async urls(paths) {
    if (!paths.length || !Cloud.client) return {};
    const { data, error } = await Cloud.client.storage.from('slides').createSignedUrls(paths, 43200); if (error) throw error;
    const o = {}; data.forEach(d => { if (d.signedUrl) o[d.path] = d.signedUrl; }); return o;
  },
  async prepare(m) { try { const o = await this.urls((m.slides || []).map(s => s.path)); if ((m.slides || []).length && !Object.keys(o).length) toast('Não consegui abrir as imagens dos slides. Entre de novo na Conta.'); return o; } catch (e) { toast('Erro ao carregar slides: ' + (e.message || e)); return {}; } },
  async runImport(m, fp, fx, pr, imgs) {
    const natural = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
    let info = null, blobs = null, direct = null;
    if (fx) { pr.textContent = 'Lendo o PowerPoint...'; info = await Deck.pptxInfo(fx); }
    if (imgs && imgs.length) direct = [...imgs].sort(natural);
    else if (fp) blobs = await Deck.pdfPages(fp, (i, n) => pr.textContent = `Convertendo página ${i} de ${n}...`);
    else if (fx) { blobs = await Deck.pptxRender(fx, info, (i, n) => pr.textContent = `Desenhando slide ${i} de ${n}...`); if (blobs.length) toast('Slides desenhados a partir do .pptx. Para ficar 100% idêntico, envie também o PDF ou as imagens.', 'ok'); }
    const count = direct ? direct.length : blobs ? blobs.length : 0;
    if (info && count && info.length !== count) toast(`Atenção: o .pptx tem ${info.length} slides e as imagens/PDF têm ${count}.`);
    if (count) await Deck.removeFiles(m);
    if (direct) m.slides = await Deck.uploadFiles(m, direct, (i, n) => pr.textContent = `Enviando ${i} de ${n}...`);
    else if (blobs) m.slides = await Deck.upload(m, blobs, (i, n) => pr.textContent = `Enviando ${i} de ${n}...`);
    const n = Math.max(info ? info.length : 0, count);
    m.topics = Array.from({ length: n }, (_, i) => {
      const x = info && info[i], paragraphs = x ? (x.notes.length ? x.notes : x.body) : [];
      return { title: (x && x.title) || `Slide ${i + 1}`, sub: '', verse: null, img: count ? i + 1 : 0, blocks: paragraphs.map(t => ({ type: x.notes.length ? 'p' : 'li', text: t })) };
    });
    return info;
  },
  async removeFiles(m) { const p = (m.slides || []).map(s => s.path); if (p.length && Cloud.client) await Cloud.client.storage.from('slides').remove(p).catch(() => {}); }
};

/* painel dentro do editor (aba Slides) */
async function deckPanel(m, host, commit, reload) {
  m.slides = m.slides || []; const d = m.deck = m.deck || { transition: 'fade', dur: 600 }, urls = await Deck.prepare(m);
  const topicsOf = i => m.topics.map((t, k) => t.img === i + 1 ? `${k + 1}. ${t.title}` : '').filter(Boolean).join(', ');
  // reordena/remove e corrige as ligações tópico → slide
  const remap = fn => { m.topics.forEach(t => { if (t.img) { const k = fn(t.img - 1); t.img = k >= 0 ? k + 1 : 0; } }); };
  const finish = () => { save(m); reload(); };
  host.innerHTML = `${m.slides.length ? '<div class="card hero"><div class="row"><div class="sp"><b>Pronto para apresentar</b><div class="mut">' + m.slides.length + ' slides · ' + m.topics.length + ' tópicos. Conecte o telão e toque em Apresentar.</div></div><button class="btn ghost" id="hc">Telão</button><button class="btn" id="ha">▶ Apresentar</button></div></div>' : ''}<div class="card"><b>Importar do PowerPoint</b><p class="mut" style="margin:4px 0 6px"><b>Para o slide ficar idêntico ao original</b> (imagens, fontes, cores), use uma destas opções:</p>
   <p class="mut" style="margin:0 0 6px;font-size:13px">• <b>Imagens (melhor qualidade):</b> PowerPoint, <i>Arquivo, Exportar, Alterar tipo de arquivo, PNG, Todos os slides</i>. Envie todas as imagens da pasta.<br>• <b>PDF:</b> <i>Arquivo, Exportar, PDF</i>, em <i>Padrão (publicação online e impressão)</i>, não em "tamanho mínimo".<br>• <b>Só o .pptx:</b> o app desenha os slides a partir do arquivo (fica bem parecido, mas fontes que o aparelho não tem são trocadas).<br>• Envie o <b>.pptx</b> junto com as imagens ou o PDF para trazer também o texto e as notas.</p>
   <label>Imagens dos slides (PNG/JPG, várias)</label><input id="fimg" type="file" accept="image/*" multiple>
   <div class="row"><div class="sp"><label>ou PDF</label><input id="fpdf" type="file" accept="application/pdf"></div><div class="sp"><label>PowerPoint (.pptx)</label><input id="fppt" type="file" accept=".pptx"></div></div>
   <div class="row" style="margin-top:12px"><button class="btn" id="imp">Importar slides</button><span class="mut" id="ipr"></span></div></div>
  <div class="card"><b>Transição</b><div class="row"><div class="sp"><label>Padrão da mensagem</label><select id="dtr">${transOpts(d.transition)}</select></div><div class="sp"><label>Duração (ms)</label><input id="ddu" type="number" min="100" max="3000" step="100" value="${d.dur}"></div></div></div>
  <div class="card"><div class="row"><b>Slides (${m.slides.length})</b><span class="sp"></span><label class="btn ghost sm" style="margin:0;cursor:pointer">+ Adicionar imagens<input id="fadd" type="file" accept="image/*" multiple hidden></label></div>
   ${m.slides.length ? '' : '<p class="mut">Nenhum slide ainda. Importe acima ou adicione imagens.</p>'}
   <div class="thumbs">${m.slides.map((s, i) => `<div class="th"><img loading="lazy" src="${esc(urls[s.path] || '')}" alt=""><b>${i + 1}</b>
    <div class="thm"><small>${esc(topicsOf(i) || 'sem tópico')}</small><select data-i="${i}">${transOpts(s.tr, true)}</select>
    <div class="row" style="gap:4px"><button class="btn ghost sm" data-mv="${i}:-1" ${i ? '' : 'disabled'}>↑</button><button class="btn ghost sm" data-mv="${i}:1" ${i < m.slides.length - 1 ? '' : 'disabled'}>↓</button>
    <label class="btn ghost sm" style="margin:0;cursor:pointer">Trocar<input type="file" accept="image/*" data-rp="${i}" hidden></label><button class="btn ghost sm" data-rm="${i}">🗑</button></div></div></div>`).join('')}</div></div>`;
  const ha = $('#ha', host); if (ha) { ha.onclick = () => { commit(); preach(m.id); }; $('#hc', host).onclick = connectModal; }
  $('#dtr', host).onchange = e => { d.transition = e.target.value; commit(); };
  $('#ddu', host).onchange = e => { d.dur = Math.min(3000, Math.max(100, +e.target.value || 600)); commit(); };
  host.querySelectorAll('.th select').forEach(sel => sel.onchange = () => { m.slides[+sel.dataset.i].tr = sel.value; commit(); });
  host.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { commit(); const [i, dir] = b.dataset.mv.split(':').map(Number), j = i + dir; const a = m.slides.map((_, k) => k); [a[i], a[j]] = [a[j], a[i]]; m.slides = a.map(k => m.slides[k]); remap(o => a.indexOf(o)); finish(); });
  host.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { const i = +b.dataset.rm; if (!(await modal({ title: `Remover o slide ${i + 1}?`, html: 'A imagem será apagada. O tópico ligado a ela continua, sem slide.', ok: 'Remover', cancel: 'Cancelar', danger: true }))) return; commit(); const p = m.slides[i].path; Cloud.client.storage.from('slides').remove([p]).catch(() => {}); m.slides.splice(i, 1); remap(o => o === i ? -1 : o > i ? o - 1 : o); finish(); });
  host.querySelectorAll('[data-rp]').forEach(inp => inp.onchange = async () => { const f = inp.files[0]; if (!f) return; commit(); const i = +inp.dataset.rp; try { const [ns] = await Deck.uploadFiles(m, [f]); Cloud.client.storage.from('slides').remove([m.slides[i].path]).catch(() => {}); m.slides[i].path = ns.path; toast('Slide substituído.', 'ok'); finish(); } catch (e) { toast('Erro: ' + e.message); } });
  $('#fadd', host).onchange = async e => { const fs = [...e.target.files]; if (!fs.length) return; commit(); try { const add = await Deck.uploadFiles(m, fs); m.slides.push(...add); toast(`${add.length} imagem(ns) adicionada(s).`, 'ok'); finish(); } catch (er) { toast('Erro: ' + er.message); } };
  $('#imp', host).onclick = async () => {
    const fp = $('#fpdf', host).files[0], fx = $('#fppt', host).files[0], im = [...$('#fimg', host).files], pr = $('#ipr', host), btn = $('#imp', host);
    if (!fp && !fx && !im.length) return toast('Escolha as imagens, o PDF e/ou o .pptx.');
    if (m.topics.length && !(await modal({ title: 'Substituir o esboço?', html: 'Importar vai criar os tópicos a partir dos slides e substituir o esboço atual.', ok: 'Importar', cancel: 'Cancelar', danger: true }))) return;
    btn.disabled = true;
    try {
      commit();
      await Deck.runImport(m, fp, fx, pr, im);
      toast('Slides importados.', 'ok'); finish();
    } catch (e) { toast('Erro na importação: ' + (e.message || e)); btn.disabled = false; pr.textContent = ''; }
  };
}

/* importar direto da lista de mensagens: cria a palestra a partir do PDF/pptx */
function importNew() {
  const b = document.createElement('div'); b.className = 'mback';
  b.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><h3>Importar do PowerPoint</h3>
   <p class="mut" style="margin:0 0 6px">Crie uma palestra nova a partir dos slides. No PowerPoint: <i>Arquivo, Exportar, PDF</i>.</p>
   <label>Título (opcional)</label><input id="nt" placeholder="usa o título do primeiro slide">
   <p class="mut" style="margin:6px 0;font-size:13px">Melhor fidelidade: no PowerPoint, <i>Arquivo, Exportar, Alterar tipo de arquivo, PNG, Todos os slides</i> e envie as imagens. Ou use o PDF (em <i>Padrão</i>, não "tamanho mínimo"). Só o <b>.pptx</b> também funciona: o app desenha os slides (fica bem parecido; fontes que o aparelho não tem são trocadas).</p>
   <label>1. Imagens dos slides (PNG/JPG, várias)</label><input id="ni2" type="file" accept="image/*" multiple>
   <label>ou PDF</label><input id="np" type="file" accept="application/pdf">
   <label>2. PowerPoint .pptx (texto e notas)</label><input id="nx" type="file" accept=".pptx">
   <p class="mut" id="npr" style="min-height:20px;margin:10px 0 0"></p>
   <div class="row"><button class="btn ghost" id="nc">Cancelar</button><button class="btn" id="ni">Importar</button></div></div>`;
  const close = () => { b.classList.add('out'); setTimeout(() => b.remove(), 260); };
  document.body.appendChild(b); b.querySelector('#nc').onclick = close;
  b.querySelector('#ni').onclick = async () => {
    const fp = b.querySelector('#np').files[0], fx = b.querySelector('#nx').files[0], im = [...b.querySelector('#ni2').files], pr = b.querySelector('#npr'), btn = b.querySelector('#ni');
    if (!fp && !fx && !im.length) { pr.textContent = 'Escolha as imagens, o PDF e/ou o .pptx.'; return; }
    btn.disabled = true; b.querySelector('#nc').disabled = true;
    const m = { id: uid(), title: b.querySelector('#nt').value.trim() || 'Nova palestra', theme: '', minutes: 30, folder: '', fav: false, baseRef: '', baseText: '', topics: [], slides: [], deck: { transition: 'fade', dur: 600 } };
    try {
      const info = await Deck.runImport(m, fp, fx, pr, im);
      if (!b.querySelector('#nt').value.trim()) m.title = (info && info[0] && info[0].title) || (fx || fp || im[0]).name.replace(/\.[^.]+$/, '');
      msgs.unshift(m); save(m); close(); toast('Palestra criada com os slides.', 'ok'); edit.tab = 'sld'; go('edit', m.id);
    } catch (e) { pr.textContent = 'Erro: ' + (e.message || e); btn.disabled = false; b.querySelector('#nc').disabled = false; }
  };
}
