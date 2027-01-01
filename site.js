// موقع مجموعة مِراس + لوحة التحكم (/admin) — تطبيق مستقل، بدون مكتبات خارجية
// البيانات والصور تنحفظ برّا مجلد الكود (MERAS_DATA أو ~/.meras-site) حتى ما تنمسح ويا التحديث.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');

const HERE = __dirname;
const DATA_DIR = process.env.MERAS_DATA || path.join(os.homedir(), '.meras-site');
const UP_DIR = path.join(DATA_DIR, 'uploads'), BK_DIR = path.join(DATA_DIR, 'backups');
const HOSTS = [String(process.env.SITE_HOST || 'meras.group').trim().toLowerCase()];
for (const d of [DATA_DIR, UP_DIR, BK_DIR]) { try { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); } catch (e) {} }

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => crypto.randomBytes(6).toString('hex');
const now = () => new Date().toISOString();

// ---------- التخزين ----------
function readJ(f, d) { try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8')); } catch (e) { return d; } }
function writeJ(f, v) { const p = path.join(DATA_DIR, f), t = p + '.' + uid() + '.tmp'; fs.writeFileSync(t, JSON.stringify(v, null, 1), { mode: 0o600 }); fs.renameSync(t, p); }

let DB = readJ('data.json', null);
if (!DB) {
  DB = JSON.parse(fs.readFileSync(path.join(HERE, 'seed', 'seed.json'), 'utf8'));
  const sd = path.join(HERE, 'seed', 'img');
  try { for (const f of fs.readdirSync(sd)) { const to = path.join(UP_DIR, f); if (!fs.existsSync(to)) fs.copyFileSync(path.join(sd, f), to); } } catch (e) {}
  DB.updatedAt = now(); writeJ('data.json', DB);
}
let USERS = readJ('users.json', []);
let MSGS = readJ('messages.json', []);
let LOG = readJ('log.json', []);
function save() { DB.updatedAt = now(); writeJ('data.json', DB); backupDaily(); }
function backupDaily() {
  const day = new Date().toISOString().slice(0, 10), f = path.join(BK_DIR, `data-${day}.json`);
  if (!fs.existsSync(f)) { try { fs.writeFileSync(f, JSON.stringify(DB), { mode: 0o600 }); const all = fs.readdirSync(BK_DIR).filter(x => /^data-\d{4}-\d\d-\d\d\.json$/.test(x)).sort(); for (const x of all.slice(0, Math.max(0, all.length - 30))) fs.unlinkSync(path.join(BK_DIR, x)); } catch (e) {} }
}
function log(u, what) { LOG.unshift({ at: now(), by: u ? u.name || u.user : '-', what: String(what).slice(0, 200) }); LOG = LOG.slice(0, 300); writeJ('log.json', LOG); }

// ---------- الحقول المسموحة لكل نوع ----------
// t = نص بلغتين {ar,en} ، s = نص ، b = صح/خطأ ، img = رابط صورة ، imgs = قائمة صور ، n = رقم
const SCHEMA = {
  divisions: { name: 't', label: 's', desc: 't', tags: 't', image: 'img', url: 's', items: 'items', visible: 'b' },
  brands: { name: 't', logo: 'img', url: 's', visible: 'b' },
  projects: { slug: 'slug', title: 't', division: 's', category: 't', location: 't', year: 's', summary: 't', body: 'tl', cover: 'img', gallery: 'imgs', featured: 'b', visible: 'b' },
  news: { slug: 'slug', title: 't', date: 's', summary: 't', body: 'tl', image: 'img', visible: 'b' },
  milestones: { year: 's', text: 't', visible: 'b' },
};
const PERMS = { owner: ['*'], editor: ['content', 'divisions', 'brands', 'projects', 'news', 'milestones', 'messages'], writer: ['projects', 'news'], inbox: ['messages'] };
const can = (u, area) => !!u && u.active !== false && ((PERMS[u.role] || []).includes('*') || (PERMS[u.role] || []).includes(area));
const txt = (v, max) => String(v == null ? '' : v).slice(0, max || 400);
const bi = (v, max) => ({ ar: txt(v && v.ar, max), en: txt(v && v.en, max) });
const okImg = v => { const s = txt(v, 500); return /^\/u\/[a-z0-9]+\.(jpg|png|webp|gif|svg)$/.test(s) || /^https:\/\/[^\s"'<>]+$/.test(s) ? s : ''; };
const okUrl = v => { const s = txt(v, 500).trim(); return !s || /^(https?:\/\/|\/|#|mailto:|tel:)[^\s"'<>]*$/.test(s) ? s : ''; };
function slugify(s) { return String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || uid(); }
function clean(col, inp, old) {
  const S = SCHEMA[col], o = Object.assign({}, old || {});
  for (const k in S) {
    if (!(k in inp)) continue; const v = inp[k];
    switch (S[k]) {
      case 't': o[k] = bi(v, 600); break;
      case 'tl': o[k] = bi(v, 20000); break;
      case 's': o[k] = k === 'url' ? okUrl(v) : txt(v, 200); break;
      case 'b': o[k] = !!v; break;
      case 'img': o[k] = okImg(v); break;
      case 'imgs': o[k] = (Array.isArray(v) ? v : []).map(okImg).filter(Boolean).slice(0, 40); break;
      case 'items': o[k] = (Array.isArray(v) ? v : []).slice(0, 20).map(x => ({ name: bi(x && x.name, 120), desc: bi(x && x.desc, 200), url: okUrl(x && x.url) })); break;
      case 'slug': o[k] = String(v || '').trim() ? slugify(v) : ''; break;
    }
  }
  if ('slug' in S) {
    if (!o.slug) o.slug = slugify((o.title && (o.title.en || o.title.ar)) || '');
    let base = o.slug, i = 2; while (DB[col].some(x => x.slug === o.slug && x.id !== o.id)) o.slug = `${base}-${i++}`;
  }
  if (o.visible === undefined) o.visible = true;
  return o;
}
function cleanSettings(inp, old) {
  const o = JSON.parse(JSON.stringify(old || {}));
  const T = (k, max) => { if (inp[k] !== undefined) o[k] = bi(inp[k], max); };
  if (inp.hero) o.hero = { title: bi(inp.hero.title, 200), sub: bi(inp.hero.sub, 600), button: bi(inp.hero.button, 60), image: okImg(inp.hero.image) };
  if (inp.about) o.about = { lead: bi(inp.about.lead, 800), body: bi(inp.about.body, 3000) };
  if (inp.stats) o.stats = (Array.isArray(inp.stats) ? inp.stats : []).slice(0, 8).map(x => ({ num: txt(x && x.num, 20), label: bi(x && x.label, 120) }));
  if (inp.ceo) o.ceo = { name: bi(inp.ceo.name, 120), title: bi(inp.ceo.title, 160), quote: bi(inp.ceo.quote, 300), body: bi(inp.ceo.body, 6000), photo: okImg(inp.ceo.photo) };
  if (inp.contact) o.contact = { phones: (Array.isArray(inp.contact.phones) ? inp.contact.phones : []).map(p => txt(p, 30)).filter(Boolean).slice(0, 4), email: txt(inp.contact.email, 120), address: bi(inp.contact.address, 200), whatsapp: txt(inp.contact.whatsapp, 30), note: bi(inp.contact.note, 200) };
  if (inp.social) { o.social = {}; for (const k of ['instagram', 'facebook', 'linkedin', 'tiktok', 'x', 'youtube']) o.social[k] = okUrl(inp.social[k]); }
  if (inp.seo) o.seo = { title: bi(inp.seo.title, 120), desc: bi(inp.seo.desc, 300), image: okImg(inp.seo.image) };
  if (inp.show) { o.show = {}; for (const k of ['about', 'stats', 'divisions', 'brands', 'ceo', 'projects', 'news', 'milestones', 'contact']) o.show[k] = inp.show[k] !== false; }
  if (inp.colorPhotos !== undefined) o.colorPhotos = !!inp.colorPhotos;
  T('footer', 300);
  return o;
}

// ---------- المستخدمين والجلسات ----------
const hashPw = (p, salt) => crypto.scryptSync(String(p), salt, 32).toString('hex');
const SESS = new Map();
const fails = new Map();
const blocked = ip => { const f = fails.get(ip); return f && f.n >= 8 && Date.now() - f.t < 15 * 60e3; };
const fail = ip => { const f = fails.get(ip); if (!f || Date.now() - f.t > 15 * 60e3) fails.set(ip, { n: 1, t: Date.now() }); else f.n++; };
const pubUser = u => ({ id: u.id, user: u.user, name: u.name, role: u.role, active: u.active !== false, created: u.created, last: u.last || null });
function userOf(req) {
  const m = /(?:^|;\s*)ms=([a-f0-9]{48})/.exec(req.headers.cookie || ''); if (!m) return null;
  const s = SESS.get(m[1]); if (!s || s.exp < Date.now()) { SESS.delete(m[1]); return null; }
  const u = USERS.find(x => x.id === s.uid); if (!u || u.active === false) return null; return u;
}
function newSession(res, u, secure) {
  const t = crypto.randomBytes(24).toString('hex'); SESS.set(t, { uid: u.id, exp: Date.now() + 7 * 864e5 });
  res.setHeader('Set-Cookie', `ms=${t}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${7 * 86400}${secure ? '; Secure' : ''}`);
}
function checkPw(p) { p = String(p || ''); if (p.length < 8) throw new Error('كلمة السر لازم 8 أحرف أو أكثر'); return p; }

// ---------- أدوات HTTP ----------
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' };
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.html': 'text/html; charset=utf-8' };
function send(res, code, body, type, extra) { res.writeHead(code, Object.assign({ 'Content-Type': type || 'text/plain; charset=utf-8' }, SEC, extra || {})); res.end(body); }
const json = (res, code, v) => send(res, code, JSON.stringify(v), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store' });
function body(req, max) { return new Promise((ok, no) => { const ch = []; let n = 0; req.on('data', d => { n += d.length; if (n > max) { no(Object.assign(new Error('الملف أو الطلب كبير هواية'), { code: 413 })); req.destroy(); } else ch.push(d); }); req.on('end', () => ok(Buffer.concat(ch))); req.on('error', no); }); }
const sameSite = req => { const s = String(req.headers['sec-fetch-site'] || ''); if (s) return s === 'same-origin'; const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch (e) { return false; } };
const ipOf = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
function serveFile(req, res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'not found');
    const ext = path.extname(file).toLowerCase(), extra = { 'Content-Length': st.size, 'Cache-Control': cache || 'no-cache' };
    if (file.startsWith(UP_DIR)) extra['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
    res.writeHead(200, Object.assign({ 'Content-Type': TYPES[ext] || 'application/octet-stream' }, SEC, extra));
    if (req.method === 'HEAD') return res.end(); fs.createReadStream(file).pipe(res);
  });
}
function sniff(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'webp';
  if (buf.slice(0, 3).toString() === 'GIF') return 'gif';
  const head = buf.slice(0, 400).toString('utf8').trim().toLowerCase();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'svg';
  return null;
}

// ---------- لوحة التحكم: API ----------
const COLS = Object.keys(SCHEMA);
async function api(req, res, p) {
  if (req.method !== 'GET' && (!sameSite(req) || req.headers['x-meras'] !== '1')) return json(res, 403, { error: 'forbidden' });
  const ip = ipOf(req), secure = String(req.headers['x-forwarded-proto'] || '').startsWith('https') || !!req.socket.encrypted;
  const r = p.slice('/admin/api'.length) || '/';
  const J = async () => { const b = await body(req, 2e6); try { return JSON.parse(b.toString('utf8') || '{}'); } catch (e) { throw new Error('طلب غير صالح'); } };
  try {
    if (r === '/state' && req.method === 'GET') { const u = userOf(req); return json(res, 200, { setup: !USERS.length, user: u ? Object.assign(pubUser(u), { perms: PERMS[u.role] }) : null }); }
    if (r === '/setup' && req.method === 'POST') {
      if (USERS.length) return json(res, 403, { error: 'الحساب الأول موجود' });
      const b = await J(), user = txt(b.user, 40).trim().toLowerCase(); if (!/^[a-z0-9._-]{3,40}$/.test(user)) throw new Error('اسم الدخول: أحرف إنكليزية وأرقام بس (3 أو أكثر)');
      const salt = crypto.randomBytes(16).toString('hex'), u = { id: uid(), user, name: txt(b.name, 80) || user, role: 'owner', salt, hash: hashPw(checkPw(b.pass), salt), active: true, created: now() };
      USERS.push(u); writeJ('users.json', USERS); newSession(res, u, secure); log(u, 'أنشأ حساب المدير'); return json(res, 200, { ok: true });
    }
    if (r === '/login' && req.method === 'POST') {
      if (blocked(ip)) return json(res, 429, { error: 'محاولات كثيرة، انتظر ربع ساعة' });
      const b = await J(), u = USERS.find(x => x.user === txt(b.user, 40).trim().toLowerCase());
      const okp = u && u.active !== false && crypto.timingSafeEqual(Buffer.from(hashPw(txt(b.pass, 200), u.salt), 'hex'), Buffer.from(u.hash, 'hex'));
      if (!okp) { fail(ip); return json(res, 401, { error: 'اسم الدخول أو كلمة السر غلط' }); }
      fails.delete(ip); u.last = now(); writeJ('users.json', USERS); newSession(res, u, secure); return json(res, 200, { ok: true });
    }
    const u = userOf(req); if (!u) return json(res, 401, { error: 'سجّل دخول' });
    if (r === '/logout' && req.method === 'POST') { const m = /(?:^|;\s*)ms=([a-f0-9]{48})/.exec(req.headers.cookie || ''); if (m) SESS.delete(m[1]); res.setHeader('Set-Cookie', 'ms=; Path=/; Max-Age=0'); return json(res, 200, { ok: true }); }
    if (r === '/password' && req.method === 'POST') {
      const b = await J(); if (!crypto.timingSafeEqual(Buffer.from(hashPw(txt(b.old, 200), u.salt), 'hex'), Buffer.from(u.hash, 'hex'))) throw new Error('كلمة السر الحالية غلط');
      u.salt = crypto.randomBytes(16).toString('hex'); u.hash = hashPw(checkPw(b.pass), u.salt); writeJ('users.json', USERS);
      for (const [t, s] of SESS) if (s.uid === u.id) SESS.delete(t); newSession(res, u, secure); return json(res, 200, { ok: true });
    }
    if (r === '/data' && req.method === 'GET') {
      const out = { settings: DB.settings, updatedAt: DB.updatedAt }; for (const c of COLS) out[c] = DB[c];
      out.unread = can(u, 'messages') ? MSGS.filter(m => !m.read).length : 0; return json(res, 200, out);
    }
    if (r === '/settings' && req.method === 'PUT') { if (!can(u, 'content')) return json(res, 403, { error: 'ما عندك صلاحية' }); DB.settings = cleanSettings(await J(), DB.settings); save(); log(u, 'عدّل محتوى الصفحة'); return json(res, 200, { ok: true, settings: DB.settings }); }
    let m;
    if ((m = /^\/(divisions|brands|projects|news|milestones)(?:\/([a-f0-9]{12}|order))?$/.exec(r))) {
      const col = m[1], id = m[2]; if (!can(u, col)) return json(res, 403, { error: 'ما عندك صلاحية' });
      const L = DB[col], nm = x => (x.name || x.title || x.text || {}).ar || x.year || '';
      if (id === 'order' && req.method === 'POST') { const ids = (await J()).ids || []; L.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); save(); return json(res, 200, { ok: true }); }
      if (!id && req.method === 'POST') { const it = clean(col, await J(), { id: uid(), created: now() }); it.by = u.name; it.updated = now(); L.unshift(it); save(); log(u, `أضاف ${col}: ${nm(it)}`); return json(res, 200, it); }
      const i = L.findIndex(x => x.id === id); if (i < 0) return json(res, 404, { error: 'مو موجود' });
      if (req.method === 'PUT') { const it = clean(col, await J(), L[i]); it.updated = now(); it.by = u.name; L[i] = it; save(); log(u, `عدّل ${col}: ${nm(it)}`); return json(res, 200, it); }
      if (req.method === 'DELETE') { const [it] = L.splice(i, 1); save(); log(u, `حذف ${col}: ${nm(it)}`); return json(res, 200, { ok: true }); }
    }
    if (r === '/messages' && req.method === 'GET') { if (!can(u, 'messages')) return json(res, 403, { error: 'ما عندك صلاحية' }); return json(res, 200, MSGS); }
    if ((m = /^\/messages\/([a-f0-9]{12})$/.exec(r))) {
      if (!can(u, 'messages')) return json(res, 403, { error: 'ما عندك صلاحية' });
      const i = MSGS.findIndex(x => x.id === m[1]); if (i < 0) return json(res, 404, { error: 'مو موجود' });
      if (req.method === 'PUT') { const b = await J(); MSGS[i].read = !!b.read; if (b.note !== undefined) MSGS[i].note = txt(b.note, 500); writeJ('messages.json', MSGS); return json(res, 200, MSGS[i]); }
      if (req.method === 'DELETE') { MSGS.splice(i, 1); writeJ('messages.json', MSGS); log(u, 'حذف رسالة'); return json(res, 200, { ok: true }); }
    }
    if (r === '/upload' && req.method === 'POST') {
      if (!['content', 'divisions', 'brands', 'projects', 'news'].some(a => can(u, a))) return json(res, 403, { error: 'ما عندك صلاحية' });
      const buf = await body(req, 12 * 1024 * 1024), ext = sniff(buf); if (!ext) throw new Error('نوع الملف مو صورة (JPG، PNG، WEBP، SVG)');
      let out = buf; if (ext === 'svg') { const s = buf.toString('utf8'); if (/<script|on\w+\s*=|javascript:|<foreignObject/i.test(s)) throw new Error('ملف SVG بيه أكواد، ارفعه PNG'); }
      const name = crypto.randomBytes(10).toString('hex') + '.' + ext; fs.writeFileSync(path.join(UP_DIR, name), out); return json(res, 200, { url: '/u/' + name });
    }
    if (r === '/users') {
      if (!can(u, 'users') && u.role !== 'owner') return json(res, 403, { error: 'بس المدير' });
      if (req.method === 'GET') return json(res, 200, USERS.map(pubUser));
      if (req.method === 'POST') {
        const b = await J(), user = txt(b.user, 40).trim().toLowerCase(); if (!/^[a-z0-9._-]{3,40}$/.test(user)) throw new Error('اسم الدخول: أحرف إنكليزية وأرقام بس'); if (USERS.some(x => x.user === user)) throw new Error('اسم الدخول مستعمل');
        if (!PERMS[b.role]) throw new Error('صلاحية غير معروفة');
        const salt = crypto.randomBytes(16).toString('hex'), nu = { id: uid(), user, name: txt(b.name, 80) || user, role: b.role, salt, hash: hashPw(checkPw(b.pass), salt), active: true, created: now() };
        USERS.push(nu); writeJ('users.json', USERS); log(u, `أضاف مستخدم: ${nu.user}`); return json(res, 200, pubUser(nu));
      }
    }
    if ((m = /^\/users\/([a-f0-9]{12})$/.exec(r))) {
      if (u.role !== 'owner') return json(res, 403, { error: 'بس المدير' });
      const t = USERS.find(x => x.id === m[1]); if (!t) return json(res, 404, { error: 'مو موجود' });
      const owners = () => USERS.filter(x => x.role === 'owner' && x.active !== false).length;
      if (req.method === 'PUT') {
        const b = await J();
        if (b.role !== undefined) { if (!PERMS[b.role]) throw new Error('صلاحية غير معروفة'); if (t.role === 'owner' && b.role !== 'owner' && owners() < 2) throw new Error('لازم يبقى مدير واحد على الأقل'); t.role = b.role; }
        if (b.active !== undefined) { if (!b.active && t.role === 'owner' && owners() < 2) throw new Error('لازم يبقى مدير واحد على الأقل'); t.active = !!b.active; }
        if (b.name !== undefined) t.name = txt(b.name, 80);
        if (b.pass) { t.salt = crypto.randomBytes(16).toString('hex'); t.hash = hashPw(checkPw(b.pass), t.salt); }
        if (b.pass || t.active === false) for (const [k, s] of SESS) if (s.uid === t.id && t.id !== u.id) SESS.delete(k);
        writeJ('users.json', USERS); log(u, `عدّل مستخدم: ${t.user}`); return json(res, 200, pubUser(t));
      }
      if (req.method === 'DELETE') { if (t.id === u.id) throw new Error('ما تكدر تحذف حسابك'); if (t.role === 'owner' && owners() < 2) throw new Error('لازم يبقى مدير واحد على الأقل'); USERS = USERS.filter(x => x !== t); writeJ('users.json', USERS); for (const [k, s] of SESS) if (s.uid === t.id) SESS.delete(k); log(u, `حذف مستخدم: ${t.user}`); return json(res, 200, { ok: true }); }
    }
    if (r === '/log' && req.method === 'GET') { if (u.role !== 'owner') return json(res, 403, { error: 'بس المدير' }); return json(res, 200, LOG.slice(0, 100)); }
    if (r === '/backup' && req.method === 'GET') {
      if (u.role !== 'owner') return json(res, 403, { error: 'بس المدير' });
      return send(res, 200, JSON.stringify({ data: DB, messages: MSGS, at: now() }, null, 1), 'application/json', { 'Content-Disposition': `attachment; filename="meras-site-${new Date().toISOString().slice(0, 10)}.json"`, 'Cache-Control': 'no-store' });
    }
    return json(res, 404, { error: 'not found' });
  } catch (e) { return json(res, e.code === 413 ? 413 : 400, { error: e.message || 'خطأ' }); }
}

// ---------- نموذج التواصل ----------
const cHits = new Map();
async function contact(req, res) {
  if (!sameSite(req)) return json(res, 403, { error: 'forbidden' });
  const ip = ipOf(req), h = (cHits.get(ip) || []).filter(t => Date.now() - t < 3600e3); if (h.length >= 5) return json(res, 429, { error: 'too many' });
  let b; try { b = JSON.parse((await body(req, 20000)).toString('utf8')); } catch (e) { return json(res, 400, { error: 'bad' }); }
  if (b.website) return json(res, 200, { ok: true }); // فخ للسبام
  const name = txt(b.name, 80).trim(), phone = txt(b.phone, 30).trim(), msg = txt(b.message, 3000).trim();
  if (!name || (!phone && !txt(b.email, 120)) || !msg) return json(res, 400, { error: 'missing' });
  h.push(Date.now()); cHits.set(ip, h);
  MSGS.unshift({ id: uid(), name, phone, email: txt(b.email, 120), division: txt(b.division, 120), message: msg, lang: b.lang === 'en' ? 'en' : 'ar', at: now(), read: false });
  MSGS = MSGS.slice(0, 2000); writeJ('messages.json', MSGS); return json(res, 200, { ok: true });
}

// ---------- الموقع العام ----------
const T = {
  ar: { dir: 'rtl', other: 'en', otherName: 'English', about: 'نبذة عنّا', divisions: 'أقسامنا', brands: 'علاماتنا', ceo: 'كلمة المدير', projects: 'مشاريعنا', news: 'الأخبار', contact: 'تواصل', more: 'اعرف المزيد', all: 'كل المشاريع', allNews: 'كل الأخبار', milestones: 'أبرز المحطات', send: 'أرسل', name: 'الاسم', phone: 'رقم الموبايل', division: 'القسم', msg: 'رسالتك', general: 'استفسار عام أو شراكة', sent: 'وصلت رسالتك، نرد عليك قريباً.', err: 'ما وصلت، تأكد من الاسم والرقم والرسالة وحاول مرة ثانية.', follow: 'تابعنا', products: 'منتجاتنا', home: 'الرئيسية', back: 'رجوع للمشاريع', backNews: 'رجوع للأخبار', allF: 'الكل', none: 'ماكو مشاريع بعد.', noneNews: 'ماكو أخبار بعد.', wa: 'راسلنا على الواتساب', loc: 'الموقع', year: 'السنة', cat: 'النوع', div: 'القسم', rights: 'كل الحقوق محفوظة', selected: 'من أعمالنا', latest: 'آخر الأخبار' },
  en: { dir: 'ltr', other: 'ar', otherName: 'العربية', about: 'About', divisions: 'Divisions', brands: 'Brands', ceo: 'CEO message', projects: 'Projects', news: 'News', contact: 'Contact', more: 'Learn more', all: 'All projects', allNews: 'All news', milestones: 'Milestones', send: 'Send', name: 'Name', phone: 'Mobile number', division: 'Division', msg: 'Your message', general: 'General enquiry or partnership', sent: 'Thanks, we received your message and will reply soon.', err: 'Not sent. Check your name, number and message, then try again.', follow: 'Follow us', products: 'Products', home: 'Home', back: 'Back to projects', backNews: 'Back to news', allF: 'All', none: 'No projects yet.', noneNews: 'No news yet.', wa: 'Message us on WhatsApp', loc: 'Location', year: 'Year', cat: 'Type', div: 'Division', rights: 'All rights reserved', selected: 'Selected work', latest: 'Latest news' },
};
const L = (v, lang) => { if (!v) return ''; if (typeof v === 'string') return v; return v[lang] || v[lang === 'ar' ? 'en' : 'ar'] || ''; };
const paras = s => String(s || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean).map(x => `<p>${esc(x).replace(/\n/g, '<br>')}</p>`).join('');
const vis = a => (a || []).filter(x => x.visible !== false);
const P = (lang, p) => (lang === 'en' ? '/en' : '') + p;
const waLink = n => { let d = String(n || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '964' + d.slice(1); return d ? 'https://wa.me/' + d : ''; };
const telLink = n => { let d = String(n || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '+964' + d.slice(1); return 'tel:' + d; };
const ICON = {
  arrow: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>',
  down: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg>',
  menu: '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
};

function layout(lang, o) {
  const t = T[lang], S = DB.settings, seo = S.seo || {}, title = o.title ? `${o.title} | ${L(seo.title, lang) || 'Meras'}` : (L(seo.title, lang) || 'Meras');
  const desc = o.desc || L(seo.desc, lang), img = o.image || seo.image || (S.hero && S.hero.image) || '';
  const altPath = o.alt || '/';
  const nav = [['about', '#about'], ['divisions', '#divisions'], ['projects', P(lang, '/projects')], ['ceo', '#ceo'], ['contact', '#contact']]
    .map(([k, h]) => `<a href="${o.home ? h : (h.startsWith('#') ? P(lang, '/') + h : h)}">${t[k]}</a>`).join('');
  return `<!doctype html><html lang="${lang}" dir="${t.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website">${img ? `<meta property="og:image" content="${esc(img.startsWith('/') ? 'https://' + (HOSTS[0] || '') + img : img)}">` : ''}
<link rel="alternate" hreflang="ar" href="${esc(altPath.replace(/^\/en/, '') || '/')}"><link rel="alternate" hreflang="en" href="${esc('/en' + (altPath.replace(/^\/en/, '') || '/'))}">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Almarai:wght@300;400;700;800&family=Manrope:wght@400;500;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css?v=${esc(String(DB.updatedAt || '').replace(/\D/g, '').slice(-6))}">
</head><body class="${lang}${S.colorPhotos ? ' color' : ''}">
<a class="skip" href="#main">${lang === 'en' ? 'Skip to content' : 'تخطَّ إلى المحتوى'}</a>
<header class="top${o.home ? ' over' : ''}"><div class="wrap bar">
<a class="logo" href="${P(lang, '/')}" aria-label="Meras"><img src="/assets/logo-white.svg" alt="Meras" width="200" height="20"></a>
<input type="checkbox" id="nv" class="nvc" aria-hidden="true"><label for="nv" class="burger" aria-label="${lang === 'en' ? 'Menu' : 'القائمة'}">${ICON.menu}</label>
<nav class="nav">${nav}<a class="lang" lang="${t.other}" href="${esc(t.other === 'en' ? '/en' + (altPath.replace(/^\/en/, '') || '/') : (altPath.replace(/^\/en/, '') || '/'))}">${t.otherName}</a></nav>
</div></header>
<main id="main">${o.main}</main>
${footer(lang)}
<script>document.querySelectorAll('form.cf').forEach(f=>f.addEventListener('submit',async e=>{e.preventDefault();const b=f.querySelector('button'),st=f.querySelector('.st'),d=Object.fromEntries(new FormData(f));b.disabled=true;try{const r=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});if(!r.ok)throw 0;f.reset();st.textContent=f.dataset.ok;st.className='st ok'}catch(x){st.textContent=f.dataset.err;st.className='st bad'}b.disabled=false}))</script>
</body></html>`;
}
function footer(lang) {
  const t = T[lang], S = DB.settings, so = S.social || {};
  const soc = [['instagram', 'Instagram', 'إنستغرام'], ['facebook', 'Facebook', 'فيسبوك'], ['linkedin', 'LinkedIn', 'لينكدإن'], ['tiktok', 'TikTok', 'تيك توك'], ['x', 'X', 'إكس'], ['youtube', 'YouTube', 'يوتيوب']].filter(([k]) => so[k]).map(([k, en, ar]) => `<a href="${esc(so[k])}" rel="noopener">${lang === 'en' ? en : ar}</a>`).join('');
  const prods = vis(DB.brands).filter(b => b.url).slice(0, 8).map(b => `<a href="${esc(b.url)}">${esc(L(b.name, lang))}</a>`).join('');
  return `<footer class="foot"><div class="wrap fgrid">
<div><img src="/assets/logo-white.svg" alt="Meras" width="160" height="16"><p>${esc(L(S.footer, lang))}</p></div>
<div><b>${t.divisions}</b>${vis(DB.divisions).map(d => `<a href="${esc(d.url || P(lang, '/#divisions'))}">${esc(L(d.name, lang))}</a>`).join('')}</div>
${prods ? `<div><b>${t.brands}</b>${prods}</div>` : ''}
${soc ? `<div><b>${t.follow}</b>${soc}</div>` : ''}
</div><div class="wrap fbot"><span>© ${new Date().getFullYear()} ${lang === 'en' ? 'Meras Group' : 'مجموعة مِراس'}. ${t.rights}</span><a lang="${t.other}" href="${t.other === 'en' ? '/en/' : '/'}">${t.otherName}</a></div></footer>`;
}
function contactBlock(lang) {
  const t = T[lang], C = DB.settings.contact || {};
  const opts = vis(DB.divisions).map(d => `<option>${esc(L(d.name, lang))}</option>`).join('') + `<option>${t.general}</option>`;
  return `<section id="contact" class="contact"><div class="wrap two">
<div><h2 class="h2">${lang === 'en' ? 'Get in touch' : 'تواصل ويانا'}</h2><p class="muted">${esc(L(C.note, lang))}</p>
<div class="phones">${(C.phones || []).map(p => `<a dir="ltr" href="${telLink(p)}">${esc(p)}</a>`).join('')}</div>
${L(C.address, lang) ? `<p class="muted">${esc(L(C.address, lang))}</p>` : ''}${C.email ? `<p class="muted"><a dir="ltr" href="mailto:${esc(C.email)}">${esc(C.email)}</a></p>` : ''}
${C.whatsapp ? `<a class="btn" href="${waLink(C.whatsapp)}" rel="noopener">${t.wa}</a>` : ''}</div>
<form class="cf" data-ok="${esc(t.sent)}" data-err="${esc(t.err)}"><input type="hidden" name="lang" value="${lang}">
<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
<label>${t.name}<input name="name" required maxlength="80" autocomplete="name"></label>
<label>${t.phone}<input name="phone" type="tel" dir="ltr" required maxlength="30" autocomplete="tel"></label>
<label class="full">${t.division}<select name="division">${opts}</select></label>
<label class="full">${t.msg}<textarea name="message" rows="5" required maxlength="3000"></textarea></label>
<div class="full"><button class="btn dark" type="submit">${t.send}</button><p class="st" role="status" aria-live="polite"></p></div>
</form></div></section>`;
}
const img = (src, alt, cls, lazy) => src ? `<img class="${cls || ''}" src="${esc(src)}" alt="${esc(alt || '')}"${lazy === false ? '' : ' loading="lazy"'} decoding="async">` : `<div class="${cls || ''} ph" aria-hidden="true"></div>`;
function projCard(p, lang) {
  const d = DB.divisions.find(x => x.id === p.division);
  const src = p.cover || (p.gallery || [])[0];
  return `<a class="pcard" href="${P(lang, '/projects/' + encodeURIComponent(p.slug))}">${src ? img(src, L(p.title, lang), 'pimg') : `<div class="pimg ph dark" aria-hidden="true"><span>${esc(L(p.title, lang))}</span></div>`}<span class="pmeta"><b>${esc(L(p.title, lang))}</b><span>${esc([L(p.category, lang), L(p.location, lang)].filter(Boolean).join(lang === 'en' ? ', ' : '، ') || (d ? L(d.name, lang) : ''))}</span></span></a>`;
}
function home(lang) {
  const t = T[lang], S = DB.settings, H = S.hero || {}, show = S.show || {}, on = k => show[k] !== false;
  const divs = vis(DB.divisions), brands = vis(DB.brands), projs = vis(DB.projects), feat = (() => { const f = projs.filter(p => p.featured), l = f.length ? f : projs, w = l.filter(p => p.cover || (p.gallery || []).length); return (w.length ? w.concat(l.filter(p => !w.includes(p))) : l).slice(0, 5); })(), news = vis(DB.news).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 3), ms = vis(DB.milestones);
  let h = `<section class="hero">${img(H.image, L(H.title, lang), 'hbg', false)}<div class="shade"></div><div class="wrap hin">
<h1>${esc(L(H.title, lang)).replace(/\n/g, '<br>')}</h1><div class="hrow"><p>${esc(L(H.sub, lang))}</p>${L(H.button, lang) ? `<a class="btn light" href="#divisions">${esc(L(H.button, lang))}${ICON.down}</a>` : ''}</div></div></section>`;
  if (on('about') && S.about) h += `<section id="about" class="wrap about"><h2 class="eyebrow">${t.about}</h2><div><p class="lead">${esc(L(S.about.lead, lang))}</p>${paras(L(S.about.body, lang))}</div></section>`;
  if (on('stats') && (S.stats || []).length) h += `<section class="stats"><div class="wrap sgrid">${S.stats.map(s => `<div><b>${esc(s.num)}</b><span>${esc(L(s.label, lang))}</span></div>`).join('')}</div></section>`;
  if (on('divisions') && divs.length) h += `<section id="divisions" class="wrap divs"><div class="shead"><h2 class="h2">${t.divisions}</h2></div>${divs.map((d, i) => `<article class="div${i % 2 ? ' rev' : ''}"><div class="dimg">${img(d.image, L(d.name, lang))}</div><div class="dtx">
${d.label ? `<span class="lat" lang="${lang === 'en' ? 'ar' : 'en'}">${esc(lang === 'en' ? L(d.name, 'ar') : d.label)}</span>` : ''}<h3>${esc(L(d.name, lang))}</h3><p>${esc(L(d.desc, lang))}</p>${L(d.tags, lang) ? `<p class="tags">${esc(L(d.tags, lang))}</p>` : ''}
${(d.items || []).length ? `<ul class="items">${d.items.map(x => `<li>${x.url ? `<a href="${esc(x.url)}">` : '<div>'}<b>${esc(L(x.name, lang))}</b><span>${esc(L(x.desc, lang))}</span>${x.url ? '</a>' : '</div>'}</li>`).join('')}</ul>` : ''}
${d.url ? `<a class="more" href="${esc(d.url)}">${t.more}</a>` : ''}</div></article>`).join('')}</section>`;
  if (on('brands') && brands.length) h += `<section id="brands" class="brands"><div class="wrap"><h2 class="eyebrow">${t.brands}</h2><div class="bgrid">${brands.map(b => { const inner = b.logo ? `<img src="${esc(b.logo)}" alt="${esc(L(b.name, lang))}" loading="lazy">` : `<span>${esc(L(b.name, lang))}</span>`; return b.url ? `<a href="${esc(b.url)}">${inner}</a>` : `<div>${inner}</div>`; }).join('')}</div></div></section>`;
  if (on('ceo') && S.ceo && (L(S.ceo.body, lang) || L(S.ceo.quote, lang))) h += `<section id="ceo" class="wrap ceo"><div class="cph">${img(S.ceo.photo, L(S.ceo.name, lang))}</div><div><h2 class="eyebrow">${t.ceo}</h2>${L(S.ceo.quote, lang) ? `<blockquote>${esc(L(S.ceo.quote, lang))}</blockquote>` : ''}<div class="cbody">${paras(L(S.ceo.body, lang))}</div><div class="sign"><b>${esc(L(S.ceo.name, lang))}</b><span>${esc(L(S.ceo.title, lang))}</span></div></div></section>`;
  if (on('projects') && feat.length) h += `<section class="wrap work"><div class="shead"><h2 class="h2">${t.selected}</h2><a class="more" href="${P(lang, '/projects')}">${t.all}</a></div><div class="pgrid">${feat.map(p => projCard(p, lang)).join('')}</div></section>`;
  if (on('milestones') && ms.length) h += `<section class="wrap miles"><h2 class="h2">${t.milestones}</h2><ol>${ms.map(m => `<li><b>${esc(m.year)}</b><p>${esc(L(m.text, lang))}</p></li>`).join('')}</ol></section>`;
  if (on('news') && news.length) h += `<section class="wrap newsb"><div class="shead"><h2 class="h2">${t.latest}</h2><a class="more" href="${P(lang, '/news')}">${t.allNews}</a></div><div class="ngrid">${news.map(n => newsCard(n, lang)).join('')}</div></section>`;
  if (on('contact')) h += contactBlock(lang);
  return layout(lang, { home: true, main: h, alt: P(lang, '/') });
}
const fmtDate = (d, lang) => { try { return new Date(d).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-IQ', { year: 'numeric', month: 'long', day: 'numeric' }); } catch (e) { return d; } };
function newsCard(n, lang) { return `<a class="ncard" href="${P(lang, '/news/' + encodeURIComponent(n.slug))}">${img(n.image, L(n.title, lang), 'nimg')}<time>${esc(fmtDate(n.date, lang))}</time><b>${esc(L(n.title, lang))}</b><span>${esc(L(n.summary, lang))}</span></a>`; }
function projectsPage(lang, q) {
  const t = T[lang], dv = q.get('d') || '', all = vis(DB.projects), list = dv ? all.filter(p => p.division === dv) : all;
  const used = DB.divisions.filter(d => all.some(p => p.division === d.id));
  const chips = used.length > 1 ? `<nav class="chips" aria-label="${t.div}"><a href="${P(lang, '/projects')}"${!dv ? ' aria-current="page"' : ''}>${t.allF}</a>${used.map(d => `<a href="${P(lang, '/projects?d=' + d.id)}"${dv === d.id ? ' aria-current="page"' : ''}>${esc(L(d.name, lang))}</a>`).join('')}</nav>` : '';
  return layout(lang, { title: t.projects, alt: P(lang, '/projects'), main: `<section class="wrap page"><h1 class="h1">${t.projects}</h1>${chips}${list.length ? `<div class="pgrid all">${list.map(p => projCard(p, lang)).join('')}</div>` : `<p class="muted">${t.none}</p>`}</section>` });
}
function projectPage(lang, slug) {
  const t = T[lang], p = vis(DB.projects).find(x => x.slug === slug); if (!p) return null;
  const d = DB.divisions.find(x => x.id === p.division), list = vis(DB.projects), i = list.indexOf(p), nx = list[(i + 1) % list.length];
  const gal = (p.gallery || []).filter(g => g !== p.cover);
  const facts = [[t.div, d && L(d.name, lang)], [t.cat, L(p.category, lang)], [t.loc, L(p.location, lang)], [t.year, p.year]].filter(x => x[1]);
  return layout(lang, { title: L(p.title, lang), desc: L(p.summary, lang), image: p.cover, alt: P(lang, '/projects/' + p.slug), main: `<article class="proj">
<div class="wrap page"><a class="back" href="${P(lang, '/projects')}">${t.back}</a><h1 class="h1">${esc(L(p.title, lang))}</h1>${L(p.summary, lang) ? `<p class="lead">${esc(L(p.summary, lang))}</p>` : ''}</div>
${p.cover ? `<div class="wrap">${img(p.cover, L(p.title, lang), 'pcover', false)}</div>` : ''}
<div class="wrap pbody">${facts.length ? `<dl class="facts">${facts.map(f => `<div><dt>${f[0]}</dt><dd>${esc(f[1])}</dd></div>`).join('')}</dl>` : '<div></div>'}<div class="prose">${paras(L(p.body, lang))}</div></div>
${gal.length ? `<div class="wrap gal">${gal.map(g => img(g, L(p.title, lang))).join('')}</div>` : ''}
${nx && nx !== p ? `<div class="wrap nextp"><a href="${P(lang, '/projects/' + encodeURIComponent(nx.slug))}"><span>${lang === 'en' ? 'Next project' : 'المشروع التالي'}</span><b>${esc(L(nx.title, lang))}</b>${ICON.arrow}</a></div>` : ''}
</article>` });
}
function newsPage(lang) { const t = T[lang], list = vis(DB.news).sort((a, b) => String(b.date).localeCompare(String(a.date))); return layout(lang, { title: t.news, alt: P(lang, '/news'), main: `<section class="wrap page"><h1 class="h1">${t.news}</h1>${list.length ? `<div class="ngrid">${list.map(n => newsCard(n, lang)).join('')}</div>` : `<p class="muted">${t.noneNews}</p>`}</section>` }); }
function newsItem(lang, slug) { const t = T[lang], n = vis(DB.news).find(x => x.slug === slug); if (!n) return null; return layout(lang, { title: L(n.title, lang), desc: L(n.summary, lang), image: n.image, alt: P(lang, '/news/' + n.slug), main: `<article class="wrap page narrow"><a class="back" href="${P(lang, '/news')}">${t.backNews}</a><time>${esc(fmtDate(n.date, lang))}</time><h1 class="h1">${esc(L(n.title, lang))}</h1>${n.image ? img(n.image, L(n.title, lang), 'pcover', false) : ''}<div class="prose">${paras(L(n.body, lang))}</div></article>` }); }
function notFound(lang) { return layout(lang, { title: '404', main: `<section class="wrap page"><h1 class="h1">404</h1><p class="muted">${lang === 'en' ? 'This page does not exist.' : 'هاي الصفحة مو موجودة.'}</p><a class="btn dark" href="${P(lang, '/')}">${T[lang].home}</a></section>` }); }
function sitemap(host) {
  const u = p => `<url><loc>https://${host}${p}</loc></url>`, ps = [];
  for (const pre of ['', '/en']) { ps.push(pre + '/', pre + '/projects', pre + '/news'); for (const p of vis(DB.projects)) ps.push(`${pre}/projects/${encodeURIComponent(p.slug)}`); for (const n of vis(DB.news)) ps.push(`${pre}/news/${encodeURIComponent(n.slug)}`); }
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${ps.map(u).join('')}</urlset>`;
}

// ---------- الموجّه ----------
function html(res, s, code) { const b = Buffer.from(s); res.writeHead(code || 200, Object.assign({ 'Content-Type': TYPES['.html'], 'Content-Length': b.length, 'Cache-Control': 'no-cache' }, SEC)); res.end(b); }
function handle(req, res, p) {
  const q = new URL(req.url, 'http://x').searchParams;
  if (p.startsWith('/admin/api/')) return api(req, res, p);
  if (p === '/admin' || p === '/admin/') return serveFile(req, res, path.join(HERE, 'admin', 'index.html'), 'no-store');
  if (p === '/admin/admin.js' || p === '/admin/admin.css') return serveFile(req, res, path.join(HERE, 'admin', path.basename(p)), 'no-cache');
  if (p === '/api/contact' && req.method === 'POST') return contact(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed');
  let m;
  if ((m = /^\/u\/([a-z0-9]+\.(jpg|png|webp|gif|svg))$/.exec(p))) return serveFile(req, res, path.join(UP_DIR, m[1]), 'public, max-age=2592000, immutable');
  if ((m = /^\/assets\/([a-z0-9.-]+\.(css|svg|png|ico|js))$/.exec(p))) return serveFile(req, res, path.join(HERE, 'public', m[1]), 'public, max-age=300');
  if (p === '/robots.txt') return send(res, 200, `User-agent: *\nDisallow: /admin\nSitemap: https://${HOSTS[0]}/sitemap.xml\n`);
  if (p === '/sitemap.xml') return send(res, 200, sitemap(HOSTS[0]), 'application/xml');
  let lang = 'ar'; if (p === '/en') { res.writeHead(301, { Location: '/en/' }); return res.end(); } if (p.startsWith('/en/')) { lang = 'en'; p = p.slice(3); }
  if (p === '/' || p === '/index.html') return html(res, home(lang));
  if (p === '/projects' || p === '/projects/') return html(res, projectsPage(lang, q));
  if ((m = /^\/projects\/([^/]+)$/.exec(p))) { const s = projectPage(lang, m[1]); return s ? html(res, s) : html(res, notFound(lang), 404); }
  if (p === '/news' || p === '/news/') return html(res, newsPage(lang));
  if ((m = /^\/news\/([^/]+)$/.exec(p))) { const s = newsItem(lang, m[1]); return s ? html(res, s) : html(res, notFound(lang), 404); }
  return html(res, notFound(lang), 404);
}
module.exports = { handle, HOSTS, DATA_DIR };
