'use strict';
const Cloud = (() => {
  const cfg = window.PREACHER_CFG;
  const sb = window.supabase && cfg ? window.supabase.createClient(cfg.url, cfg.key) : null;
  let user = null;
  const toRow = m => ({ id: m.id, title: m.title, theme: m.theme || '', minutes: m.minutes, folder: m.folder || '', fav: !!m.fav, base_ref: m.baseRef || '', base_text: m.baseText || '', topics: m.topics, slides: m.slides || [], deck: m.deck || { transition: 'fade', dur: 600 }, updated_at: new Date().toISOString() });
  const fromRow = r => ({ id: r.id, title: r.title, theme: r.theme, minutes: r.minutes, folder: r.folder, fav: r.fav, baseRef: r.base_ref, baseText: r.base_text, topics: r.topics, slides: r.slides || [], deck: r.deck || { transition: 'fade', dur: 600 } });
  const must = ({ error, data }) => { if (error) throw error; return data; };
  const api = {
    available: !!sb, onauth: null, get client() { return sb; },
    get on() { return !!user; }, get user() { return user; },
    async init() {
      if (!sb) return null;
      const { data } = await sb.auth.getSession(); user = data.session?.user || null;
      sb.auth.onAuthStateChange((_e, s) => { user = s?.user || null; api.onauth && api.onauth(user); });
      return user;
    },
    signIn: (email, password, captchaToken) => sb.auth.signInWithPassword({ email, password, options: captchaToken ? { captchaToken } : undefined }),
    signUp: (email, password, data, captchaToken) => sb.auth.signUp({ email, password, options: { data, ...(captchaToken ? { captchaToken } : {}) } }),
    async saveProfile(d) { must(await sb.from('profiles').upsert({ user_id: user.id, ...d })); },
    async changeEmail(email) { must(await sb.auth.updateUser({ email })); },
    async changePassword(password) { must(await sb.auth.updateUser({ password })); },
    async profile() { const r = await sb.from('profiles').select('*').maybeSingle(); return r.data; },
    // Cloudflare Turnstile (ligado só quando config.turnstile tem a site key)
    captcha(el) {
      const key = cfg && cfg.turnstile; const h = { token: null, on: !!key, reset() { this.token = null; window.turnstile && this.id != null && window.turnstile.reset(this.id); } };
      if (!key || !el) return h;
      const mount = () => { h.id = window.turnstile.render(el, { sitekey: key, theme: 'dark', callback: t => { h.token = t; }, 'expired-callback': () => { h.token = null; } }); };
      if (window.turnstile) mount(); else { const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = mount; document.head.appendChild(s); }
      return h;
    },
    signOut: () => sb.auth.signOut(),
    async list() { return must(await sb.from('messages').select('*').order('updated_at', { ascending: false })).map(fromRow); },
    async upsert(m) { must(await sb.from('messages').upsert(toRow(m))); },
    async upsertMany(ms) { if (ms.length) must(await sb.from('messages').upsert(ms.map(toRow))); },
    async remove(id) { must(await sb.from('messages').delete().eq('id', id)); },
    async push(state) { if (user) await sb.from('live_state').upsert({ user_id: user.id, state, updated_at: new Date().toISOString() }); },
    async getLive() { const r = await sb.from('live_state').select('state').maybeSingle(); return r.data?.state || null; },
    watch(cb) { return sb.channel('live-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: '*', schema: 'public', table: 'live_state' }, p => p.new && cb(p.new.state)).subscribe(); }
  };
  return api;
})();
