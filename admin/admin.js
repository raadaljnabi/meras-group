// لوحة تحكم موقع مِراس
'use strict';
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { page: 'home', data: null, me: null, edit: null, dirty: false, msgs: null, users: null, q: '' };

async function api(path, opt) {
  opt = opt || {};
  const r = await fetch('/admin/api' + path, { method: opt.method || 'GET', credentials: 'same-origin', headers: opt.raw ? { 'X-Meras': '1', 'Content-Type': opt.type || 'application/octet-stream' } : { 'X-Meras': '1', 'Content-Type': 'application/json' }, body: opt.raw || (opt.body !== undefined ? JSON.stringify(opt.body) : undefined) });
  let d = {}; try { d = await r.json(); } catch (e) {}
  if (r.status === 401 && path !== '/login') { S.me = null; boot(); throw new Error('انتهت الجلسة، سجّل دخول مرة ثانية'); }
  if (!r.ok) throw new Error(d.error || ('خطأ ' + r.status));
  return d;
}
let tT; function toast(t, bad) { const e = $('#toast'); e.textContent = t; e.className = 'show' + (bad ? ' bad' : ''); clearTimeout(tT); tT = setTimeout(() => e.className = '', 3200); }
function ask(title, text, okText, danger) {
  return new Promise(res => {
    const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div><h2>${esc(title)}</h2>${text ? `<p class="muted" style="margin:0">${esc(text)}</p>` : ''}<div class="acts"><button class="btn ghost" data-r="0">إلغاء</button><button class="btn ${danger ? 'danger' : 'pri'}" data-r="1">${esc(okText || 'تأكيد')}</button></div></div>`;
    document.body.appendChild(m); m.querySelector('[data-r="1"]').focus();
    const done = v => { m.remove(); res(v); };
    m.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) done(b.dataset.r === '1'); else if (e.target === m) done(false); });
    m.addEventListener('keydown', e => { if (e.key === 'Escape') done(false); });
  });
}
const IC = p => `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICONS = {
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>', content: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>', divisions: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  brands: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8"/>', projects: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="m21 17-5-5-9 7"/>', news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2"/><path d="M8 9h5M8 13h5"/>',
  milestones: '<path d="M4 20V4M4 5h12l-2 4 2 4H4"/>', messages: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>', log: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', account: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
};
const PAGES = {
  home: { t: 'الرئيسية', area: null }, content: { t: 'محتوى الصفحة', area: 'content' }, divisions: { t: 'الأقسام', area: 'divisions', col: true }, brands: { t: 'العلامات والمنتجات', area: 'brands', col: true },
  projects: { t: 'المشاريع', area: 'projects', col: true }, news: { t: 'الأخبار', area: 'news', col: true }, milestones: { t: 'أبرز المحطات', area: 'milestones', col: true }, messages: { t: 'الرسائل', area: 'messages' },
  users: { t: 'المستخدمين', area: 'owner' }, log: { t: 'سجل التعديلات', area: 'owner' }, account: { t: 'حسابي', area: null },
};
const ROLES = { owner: 'مدير (كل شي)', editor: 'محرر (كل المحتوى والرسائل)', writer: 'كاتب (المشاريع والأخبار)', inbox: 'الرسائل بس' };
const can = area => !area || (S.me && (S.me.perms.includes('*') || (area !== 'owner' && S.me.perms.includes(area))));
const L = v => (v && (v.ar || v.en)) || '';
const pages = () => Object.keys(PAGES).filter(k => can(PAGES[k].area));

// ---------- حقول كل نوع ----------
const FIELDS = {
  divisions: [['name', 't', 'اسم القسم'], ['label', 's', 'اسم ثانوي بالإنكليزي', 'يطلع صغير فوق الاسم، مثل Meras Tech'], ['desc', 'ta', 'الوصف'], ['tags', 't', 'سطر الخدمات', 'مثل: تصميم داخلي · تشطيب · مطابخ'], ['image', 'img', 'صورة القسم'], ['url', 's', 'رابط موقع القسم', 'https://… يطلع زر «اعرف المزيد»'], ['items', 'items', 'العلامات أو المنتجات داخل القسم'], ['visible', 'b', 'يظهر بالموقع']],
  brands: [['name', 't', 'الاسم'], ['logo', 'img', 'الشعار', 'PNG شفاف أو SVG. يطلع أبيض على أسود'], ['url', 's', 'الرابط'], ['visible', 'b', 'يظهر بالموقع']],
  projects: [['title', 't', 'اسم المشروع'], ['division', 'div', 'القسم'], ['category', 't', 'النوع', 'مثل: تصميم داخلي، فيلا سكنية'], ['location', 't', 'الموقع'], ['year', 's', 'السنة'], ['summary', 'ta', 'وصف مختصر', 'يطلع تحت العنوان وبمعاينة الرابط'], ['body', 'long', 'التفاصيل', 'سطر فارغ بين كل فقرة'], ['cover', 'img', 'صورة الغلاف'], ['gallery', 'imgs', 'معرض الصور'], ['slug', 's', 'رابط الصفحة', 'بالإنكليزي، مثل villa-mansour. إذا تركته فارغ يتسوّى وحده'], ['featured', 'b', 'يطلع بالصفحة الرئيسية (من أعمالنا)'], ['visible', 'b', 'يظهر بالموقع']],
  news: [['title', 't', 'العنوان'], ['date', 'date', 'التاريخ'], ['summary', 'ta', 'مختصر'], ['body', 'long', 'النص', 'سطر فارغ بين كل فقرة'], ['image', 'img', 'الصورة'], ['slug', 's', 'رابط الصفحة', 'بالإنكليزي، إذا تركته فارغ يتسوّى وحده'], ['visible', 'b', 'يظهر بالموقع']],
  milestones: [['year', 's', 'السنة'], ['text', 'ta', 'شنو صار'], ['visible', 'b', 'يظهر بالموقع']],
};
const NEWLBL = { divisions: 'قسم جديد', brands: 'علامة جديدة', projects: 'مشروع جديد', news: 'خبر جديد', milestones: 'محطة جديدة' };
const PUBLIC = { projects: '/projects/', news: '/news/' };

// ---------- الإقلاع ----------
async function boot() {
  let st; try { st = await api('/state'); } catch (e) { $('#app').innerHTML = `<div class="auth"><form><h1>ما گدرنا نتصل بالسيرفر</h1><p class="err">${esc(e.message)}</p></form></div>`; return; }
  if (st.setup) return renderSetup();
  if (!st.user) return renderLogin();
  S.me = st.user; await loadData(); render();
}
async function loadData() { S.data = await api('/data'); }
function authShell(inner) { $('#app').innerHTML = `<div class="auth"><form novalidate>${inner}<p class="err" role="alert"></p></form></div>`; return $('.auth form'); }
function renderSetup() {
  const f = authShell(`<img src="/assets/logo-white.svg" alt="مِراس" style="filter:invert(1)"><h1>أول مرة: سوّي حساب المدير</h1><p class="muted" style="margin:0">هذا الحساب بيه كل الصلاحيات، ومنه تضيف باقي الموظفين.</p>
  <label class="f"><span>اسمك</span><input name="name" required autocomplete="name"></label><label class="f"><span>اسم الدخول <small>(إنكليزي)</small></span><input name="user" required dir="ltr" autocomplete="username"></label>
  <label class="f"><span>كلمة السر <small>(8 أو أكثر)</small></span><input name="pass" type="password" required minlength="8" dir="ltr" autocomplete="new-password"></label><button class="btn pri">إنشاء الحساب</button>`);
  f.onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); try { await api('/setup', { method: 'POST', body: d }); boot(); } catch (x) { $('.err', f).textContent = x.message; } };
}
function renderLogin() {
  const f = authShell(`<img src="/assets/logo-white.svg" alt="مِراس" style="filter:invert(1)"><h1>لوحة تحكم الموقع</h1>
  <label class="f"><span>اسم الدخول</span><input name="user" required dir="ltr" autocomplete="username"></label><label class="f"><span>كلمة السر</span><input name="pass" type="password" required dir="ltr" autocomplete="current-password"></label><button class="btn pri">دخول</button>`);
  $('input', f).focus();
  f.onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); try { await api('/login', { method: 'POST', body: d }); boot(); } catch (x) { $('.err', f).textContent = x.message; } };
}

// ---------- الهيكل ----------
function render() {
  if (!can(PAGES[S.page].area)) S.page = 'home';
  const nb = k => k === 'messages' && S.data.unread ? `<span class="badge">${S.data.unread}</span>` : '';
  $('#app').innerHTML = `<div class="shell"><aside class="side" id="side"><div class="brand"><img src="/assets/logo-white.svg" alt="مِراس"><span>لوحة تحكم الموقع</span></div>
  <nav aria-label="الأقسام">${pages().filter(k => k !== 'account').map(k => `<button data-go="${k}"${k === S.page ? ' aria-current="page"' : ''}>${IC(ICONS[k])}<span>${PAGES[k].t}</span>${nb(k)}</button>`).join('')}</nav>
  <div class="me"><span>دخلت باسم <b>${esc(S.me.name)}</b></span><span class="small">${esc(ROLES[S.me.role] || '')}</span><div class="row"><a href="/" target="_blank" rel="noopener">شوف الموقع</a><button data-go="account">حسابي</button><button data-a="logout">خروج</button></div></div></aside>
  <main class="main" id="main"><div class="topbar"><div style="display:flex;gap:10px;align-items:center"><button class="btn icon ghost burger" data-a="menu" aria-label="القائمة">${IC(ICONS.menu)}</button><h1 id="ptitle">${esc(S.edit ? S.edit.title : PAGES[S.page].t)}</h1></div><div id="tacts"></div></div><div id="view"></div></main></div>`;
  const R = { home: vHome, content: vContent, messages: vMessages, users: vUsers, log: vLog, account: vAccount };
  (S.edit ? vEditor : PAGES[S.page].col ? vList : R[S.page])();
}
function go(k) { if (S.dirty && !confirmLeave()) return; S.page = k; S.edit = null; S.dirty = false; S.q = ''; render(); window.scrollTo(0, 0); }
function confirmLeave() { return window.confirm('عندك تعديلات ما محفوظة. تطلع بدون حفظ؟'); }
window.addEventListener('beforeunload', e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('click', async e => {
  const g = e.target.closest('[data-go]'); if (g) { $('#side') && $('#side').classList.remove('open'); $('.scrim') && $('.scrim').remove(); return go(g.dataset.go); }
  const a = e.target.closest('[data-a]'); if (!a) return;
  const A = ACT[a.dataset.a]; if (A) { e.preventDefault(); try { await A(a, e); } catch (x) { toast(x.message, true); } }
});
document.addEventListener('submit', e => { if (e.target.id === 'cf' || e.target.id === 'ef') e.preventDefault(); });
document.addEventListener('input', e => { if (e.target.closest('[data-dirty]')) S.dirty = true; });
document.addEventListener('change', e => { if (e.target.closest('[data-dirty]')) S.dirty = true; });
const ACT = {
  logout: async () => { await api('/logout', { method: 'POST' }); S.me = null; S.dirty = false; boot(); },
  menu: () => { const s = $('#side'); s.classList.toggle('open'); if (s.classList.contains('open')) { const d = document.createElement('div'); d.className = 'scrim'; d.onclick = () => { s.classList.remove('open'); d.remove(); }; document.body.appendChild(d); } },
};

// ---------- حقول بلغتين وصور ----------
const bi = (name, v, opt) => { opt = opt || {}; const tag = opt.ta ? 'textarea' : 'input', cls = opt.long ? ' class="long"' : '', val = x => opt.ta ? `>${esc(x)}</textarea>` : ` value="${esc(x)}">`;
  return `<div class="bi"><label><i>عربي</i><${tag} name="${name}.ar" dir="rtl"${cls}${val((v && v.ar) || '')}</label><label><i>English</i><${tag} name="${name}.en" dir="ltr"${cls}${val((v && v.en) || '')}</label></div>`; };
const field = (label, inner, hint, full) => `<div class="f${full ? ' full' : ''}"><span>${esc(label)}${hint ? ` <small>${esc(hint)}</small>` : ''}</span>${inner}</div>`;
const imgField = (name, v, logo) => `<div class="img" data-img="${name}" data-logo="${logo ? 1 : 0}"><div class="pv">${v ? `<img src="${esc(v)}" alt="" class="${logo ? '' : 'cover'}">` : 'بدون صورة'}</div><input type="hidden" name="${name}" value="${esc(v || '')}">
  <div class="acts"><button type="button" class="btn sm" data-a="pick" data-n="${name}">${v ? 'تغيير' : 'رفع صورة'}</button>${v ? `<button type="button" class="btn sm ghost" data-a="rmimg" data-n="${name}">إزالة</button>` : ''}</div></div>`;
function setImg(name, url) { const box = $(`[data-img="${CSS.escape(name)}"]`); if (!box) return; box.outerHTML = imgField(name, url, box.dataset.logo === '1'); S.dirty = true; }
async function shrink(file) {
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') return file;
  const bmp = await createImageBitmap(file).catch(() => null); if (!bmp) return file;
  const max = 2200, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const keepPng = file.type === 'image/png' && file.size < 1.5e6 && k === 1; if (keepPng || (k === 1 && file.size < 900e3)) return file;
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); const x = c.getContext('2d');
  const png = file.type === 'image/png'; if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise(r => c.toBlob(b => r(b || file), png ? 'image/png' : 'image/jpeg', 0.85));
}
function pickFiles(multi) { return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = !!multi; i.onchange = () => res([...i.files]); i.click(); }); }
async function upload(file) { const b = await shrink(file); const d = await api('/upload', { method: 'POST', raw: b, type: b.type || 'application/octet-stream' }); return d.url; }
ACT.pick = async a => { const [f] = await pickFiles(false); if (!f) return; a.disabled = true; a.textContent = 'جاري الرفع…'; try { setImg(a.dataset.n, await upload(f)); } catch (x) { a.disabled = false; a.textContent = 'رفع صورة'; throw x; } };
ACT.rmimg = a => setImg(a.dataset.n, '');
function readForm(root) {
  const o = {};
  for (const el of $$('[name]', root)) { if (el.closest('[data-skip]')) continue; const ks = el.name.split('.'); let t = o; for (let i = 0; i < ks.length - 1; i++) t = t[ks[i]] = t[ks[i]] || {}; t[ks[ks.length - 1]] = el.type === 'checkbox' ? el.checked : el.value; }
  return o;
}

// ---------- الرئيسية ----------
function vHome() {
  const D = S.data, k = (p, n, l) => can(PAGES[p].area) ? `<button class="kpi" data-go="${p}"><b>${n}</b><span>${l}</span></button>` : '';
  $('#view').innerHTML = `<div class="kpis">${k('projects', D.projects.length, 'مشروع')}${k('divisions', D.divisions.length, 'قسم')}${k('brands', D.brands.length, 'علامة ومنتج')}${k('news', D.news.length, 'خبر')}${k('messages', D.unread, 'رسالة ما مقروءة')}</div>
  <div class="card"><h2>شنو تريد تسوي؟</h2><p class="hint">آخر تعديل على الموقع: ${esc(new Date(D.updatedAt).toLocaleString('ar-IQ'))}</p><div class="toolbar">
  ${can('projects') ? '<button class="btn pri" data-a="new" data-c="projects">+ مشروع جديد</button>' : ''}${can('news') ? '<button class="btn" data-a="new" data-c="news">+ خبر جديد</button>' : ''}${can('content') ? '<button class="btn" data-go="content">تعديل محتوى الصفحة</button>' : ''}${can('divisions') ? '<button class="btn" data-a="new" data-c="divisions">+ قسم جديد</button>' : ''}
  <a class="btn ghost" href="/" target="_blank" rel="noopener">${IC(ICONS.ext)} شوف الموقع بالعربي</a><a class="btn ghost" href="/en/" target="_blank" rel="noopener">${IC(ICONS.ext)} English</a></div></div>
  ${can('messages') ? '<div class="card"><h2>آخر الرسائل</h2><div id="lastm" class="muted">…</div></div>' : ''}`;
  if (can('messages')) api('/messages').then(m => { S.msgs = m; const el = $('#lastm'); if (!el) return; el.innerHTML = m.length ? `<div class="list">${m.slice(0, 5).map(msgRow).join('')}</div>` : 'ماكو رسائل بعد.'; }).catch(() => {});
}

// ---------- محتوى الصفحة ----------
function vContent() {
  const s = S.data.settings, H = s.hero || {}, A = s.about || {}, C = s.ceo || {}, K = s.contact || {}, so = s.social || {}, seo = s.seo || {}, sh = s.show || {};
  const SEC = [['about', 'نبذة عنّا'], ['stats', 'لمحة سريعة (الأرقام)'], ['divisions', 'الأقسام'], ['brands', 'العلامات'], ['ceo', 'كلمة المدير'], ['projects', 'من أعمالنا'], ['milestones', 'أبرز المحطات'], ['news', 'آخر الأخبار'], ['contact', 'التواصل']];
  $('#view').innerHTML = `<form id="cf" data-dirty>
  <div class="card"><h2>أقسام الصفحة</h2><p class="hint">اختار شنو يظهر بالصفحة الرئيسية.</p><div class="grid3">${SEC.map(([k, l]) => `<label class="chk"><input type="checkbox" name="show.${k}"${sh[k] !== false ? ' checked' : ''}> ${l}</label>`).join('')}</div>
  <label class="chk" style="margin-top:10px"><input type="checkbox" name="colorPhotos"${s.colorPhotos ? ' checked' : ''}> الصور ملونة <span class="muted small">(إذا مطفي تطلع أبيض وأسود)</span></label></div>
  <div class="card"><h2>الواجهة</h2><p class="hint">أول شي يشوفه الزائر.</p><div class="grid2">${field('العنوان الكبير', bi('hero.title', H.title, { ta: true }), 'Enter لسطر جديد', true)}${field('الجملة تحته', bi('hero.sub', H.sub, { ta: true }), '', true)}${field('نص الزر', bi('hero.button', H.button), 'اتركه فارغ حتى يختفي الزر', true)}${field('صورة الواجهة', imgField('hero.image', H.image), 'صورة عرضية كبيرة', true)}</div></div>
  <div class="card"><h2>نبذة عنّا</h2><div class="grid2">${field('الجملة الكبيرة', bi('about.lead', A.lead, { ta: true }), '', true)}${field('النص', bi('about.body', A.body, { ta: true }), 'سطر فارغ بين الفقرات', true)}</div></div>
  <div class="card"><h2>لمحة سريعة</h2><p class="hint">أرقام قصيرة، مثل عدد الأقسام أو سنة التأسيس.</p><div id="stats">${(s.stats || []).map((x, i) => statRow(x, i)).join('')}</div><button type="button" class="btn sm" data-a="addstat">+ رقم</button></div>
  <div class="card"><h2>كلمة المدير</h2><div class="grid2">${field('الاسم', bi('ceo.name', C.name), '', true)}${field('المنصب', bi('ceo.title', C.title), '', true)}${field('الاقتباس', bi('ceo.quote', C.quote, { ta: true }), 'جملة وحدة تطلع كبيرة', true)}${field('الكلمة', bi('ceo.body', C.body, { ta: true, long: true }), 'سطر فارغ بين الفقرات', true)}${field('الصورة', imgField('ceo.photo', C.photo), 'صورة طولية', true)}</div></div>
  <div class="card"><h2>التواصل</h2><div class="grid2">${field('أرقام الهاتف', `<textarea name="contact.phones" dir="ltr" rows="3">${esc((K.phones || []).join('\n'))}</textarea>`, 'كل رقم بسطر')}${field('رقم الواتساب', `<input name="contact.whatsapp" dir="ltr" value="${esc(K.whatsapp || '')}">`, 'مثل 07701234567')}${field('الإيميل', `<input name="contact.email" dir="ltr" type="email" value="${esc(K.email || '')}">`)}<div></div>${field('العنوان', bi('contact.address', K.address), '', true)}${field('جملة فوق النموذج', bi('contact.note', K.note), '', true)}</div></div>
  <div class="card"><h2>السوشيال ميديا</h2><p class="hint">الروابط الكاملة. اللي تتركه فارغ ما يطلع.</p><div class="grid2">${[['instagram', 'إنستغرام'], ['facebook', 'فيسبوك'], ['linkedin', 'لينكدإن'], ['tiktok', 'تيك توك'], ['x', 'إكس'], ['youtube', 'يوتيوب']].map(([k, l]) => field(l, `<input name="social.${k}" dir="ltr" placeholder="https://" value="${esc(so[k] || '')}">`)).join('')}</div></div>
  <div class="card"><h2>الظهور بكوكل والمشاركة</h2><div class="grid2">${field('عنوان الموقع', bi('seo.title', seo.title), '', true)}${field('وصف الموقع', bi('seo.desc', seo.desc, { ta: true }), 'يطلع بكوكل وبمعاينة الرابط', true)}${field('صورة المشاركة', imgField('seo.image', seo.image), 'تطلع من تدز الرابط بالواتساب', true)}${field('سطر الفوتر', bi('footer', s.footer), '', true)}</div></div>
  <div class="sticky"><button class="btn pri" data-a="savecontent">حفظ التعديلات</button><a class="btn ghost" href="/" target="_blank" rel="noopener">شوف الموقع</a></div></form>`;
}
const statRow = (x, i) => `<div class="grid3" style="align-items:end;margin-bottom:10px" data-stat>${field('الرقم', `<input data-k="num" value="${esc(x.num || '')}">`)}${field('عربي', `<input data-k="ar" value="${esc((x.label || {}).ar || '')}">`)}<div style="display:flex;gap:8px;align-items:end">${field('English', `<input data-k="en" dir="ltr" value="${esc((x.label || {}).en || '')}">`)}<button type="button" class="btn icon danger" data-a="rmstat" aria-label="حذف">×</button></div></div>`;
ACT.addstat = () => { $('#stats').insertAdjacentHTML('beforeend', statRow({}, 0)); S.dirty = true; };
ACT.rmstat = a => { a.closest('[data-stat]').remove(); S.dirty = true; };
ACT.savecontent = async a => {
  const f = $('#cf'), o = readForm(f);
  o.stats = $$('[data-stat]', f).map(r => ({ num: $('[data-k="num"]', r).value, label: { ar: $('[data-k="ar"]', r).value, en: $('[data-k="en"]', r).value } })).filter(x => x.num || x.label.ar);
  o.contact.phones = String(o.contact.phones || '').split('\n').map(x => x.trim()).filter(Boolean);
  for (const k of ['about', 'stats', 'divisions', 'brands', 'ceo', 'projects', 'milestones', 'news', 'contact']) o.show[k] = !!$(`[name="show.${k}"]`, f).checked;
  a.disabled = true; try { const r = await api('/settings', { method: 'PUT', body: o }); S.data.settings = r.settings; S.dirty = false; toast('انحفظ ✓ والموقع تحدّث'); } finally { a.disabled = false; }
};

// ---------- القوائم ----------
function subOf(c, x) {
  if (c === 'projects') { const d = S.data.divisions.find(v => v.id === x.division); return [d && L(d.name), L(x.category), x.year].filter(Boolean).join(' · '); }
  if (c === 'news') return x.date || ''; if (c === 'divisions') return x.url || (x.items || []).map(i => L(i.name)).join('، ');
  if (c === 'brands') return x.url || ''; if (c === 'milestones') return L(x.text); return '';
}
const titleOf = (c, x) => L(x.name || x.title) || x.year || 'بدون اسم';
const thumbOf = (c, x) => x.cover || x.image || x.logo || (x.gallery || [])[0] || '';
function vList() {
  const c = S.page, all = S.data[c], q = S.q.trim(), list = q ? all.filter(x => (titleOf(c, x) + ' ' + subOf(c, x)).includes(q)) : all, canOrder = !q;
  $('#tacts').innerHTML = `<button class="btn pri" data-a="new" data-c="${c}">+ ${NEWLBL[c]}</button>`;
  $('#view').innerHTML = `${all.length > 6 ? `<div class="toolbar"><input class="in" type="search" placeholder="بحث" value="${esc(S.q)}" id="q" aria-label="بحث"></div>` : ''}
  ${c === 'projects' ? '<p class="muted small">المشاريع اللي عليها «رئيسية» تطلع بقسم «من أعمالنا» بالصفحة الرئيسية. الترتيب هنا هو ترتيبها بالموقع.</p>' : '<p class="muted small">الترتيب هنا هو ترتيبها بالموقع.</p>'}
  <div class="list">${list.length ? list.map((x, i) => `<div class="row${x.visible === false ? ' off' : ''}"><div class="th${c === 'brands' ? ' logo' : ''}">${thumbOf(c, x) ? `<img src="${esc(thumbOf(c, x))}" alt="">` : (c === 'milestones' ? esc(x.year) : 'بدون صورة')}</div>
  <div class="tx"><b>${esc(titleOf(c, x))}</b><span>${esc(subOf(c, x))}</span></div><div class="ra">${x.featured ? '<span class="tag on">رئيسية</span>' : ''}${x.visible === false ? '<span class="tag">مخفي</span>' : ''}
  ${canOrder ? `<button class="btn icon ghost" data-a="mv" data-id="${x.id}" data-d="-1" aria-label="لفوق"${i === 0 ? ' disabled' : ''}>${IC(ICONS.up)}</button><button class="btn icon ghost" data-a="mv" data-id="${x.id}" data-d="1" aria-label="لجوّه"${i === list.length - 1 ? ' disabled' : ''}>${IC(ICONS.down)}</button>` : ''}
  <button class="btn sm ghost" data-a="vis" data-id="${x.id}">${x.visible === false ? 'إظهار' : 'إخفاء'}</button>${PUBLIC[c] && x.visible !== false ? `<a class="btn sm ghost" href="${PUBLIC[c]}${encodeURIComponent(x.slug)}" target="_blank" rel="noopener">شوف</a>` : ''}<button class="btn sm" data-a="edit" data-id="${x.id}">تعديل</button></div></div>`).join('') : `<div class="empty">${q ? 'ماكو نتائج.' : 'ماكو شي بعد. اضغط «' + NEWLBL[c] + '».'}</div>`}</div>`;
  const qi = $('#q'); if (qi) { qi.oninput = () => { S.q = qi.value; const pos = qi.selectionStart; vList(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); }; }
}
ACT.mv = async a => { const c = S.page, L2 = S.data[c], i = L2.findIndex(x => x.id === a.dataset.id), j = i + +a.dataset.d; if (j < 0 || j >= L2.length) return; [L2[i], L2[j]] = [L2[j], L2[i]]; vList(); await api(`/${c}/order`, { method: 'POST', body: { ids: L2.map(x => x.id) } }); };
ACT.vis = async a => { const c = S.page, it = S.data[c].find(x => x.id === a.dataset.id); const r = await api(`/${c}/${it.id}`, { method: 'PUT', body: { visible: it.visible === false } }); Object.assign(it, r); vList(); toast(r.visible ? 'صار يظهر بالموقع' : 'انخفى من الموقع'); };
ACT.new = a => { S.page = a.dataset.c; const base = { visible: true }; if (a.dataset.c === 'news') base.date = new Date().toISOString().slice(0, 10); if (a.dataset.c === 'projects' && S.data.divisions[0]) base.division = S.data.divisions[0].id; S.edit = { col: a.dataset.c, item: base, isNew: true, title: NEWLBL[a.dataset.c] }; S.dirty = false; render(); };
ACT.edit = a => { const c = S.page, it = S.data[c].find(x => x.id === a.dataset.id); S.edit = { col: c, item: JSON.parse(JSON.stringify(it)), title: 'تعديل: ' + titleOf(c, it) }; S.dirty = false; render(); window.scrollTo(0, 0); };

// ---------- المحرر ----------
function vEditor() {
  const { col, item } = S.edit, F = FIELDS[col];
  const html = F.map(([k, t, lbl, hint]) => {
    const v = item[k];
    if (t === 't') return field(lbl, bi(k, v), hint, true);
    if (t === 'ta') return field(lbl, bi(k, v, { ta: true }), hint, true);
    if (t === 'long') return field(lbl, bi(k, v, { ta: true, long: true }), hint, true);
    if (t === 's') return field(lbl, `<input name="${k}" value="${esc(v || '')}"${k === 'url' || k === 'slug' || k === 'label' ? ' dir="ltr"' : ''}>`, hint);
    if (t === 'date') return field(lbl, `<input name="${k}" type="date" value="${esc(v || '')}">`, hint);
    if (t === 'b') return `<label class="chk full"><input type="checkbox" name="${k}"${v !== false && (k !== 'featured' || v) ? ' checked' : ''}> ${esc(lbl)}</label>`;
    if (t === 'div') return field(lbl, `<select name="${k}">${S.data.divisions.map(d => `<option value="${d.id}"${d.id === v ? ' selected' : ''}>${esc(L(d.name))}</option>`).join('')}</select>`, hint);
    if (t === 'img') return field(lbl, imgField(k, v, col === 'brands'), hint, true);
    if (t === 'imgs') return `<div class="f full"><span>${esc(lbl)} <small>تكدر تختار أكثر من صورة مرة وحدة</small></span><div class="gal" id="gal">${galHtml(v || [])}</div></div>`;
    if (t === 'items') return `<div class="f full items" data-skip><span>${esc(lbl)} <small>مثل بانزي داخل الضيافة، أو طبلة داخل البرمجيات</small></span><div id="items">${(v || []).map(itemRow).join('')}</div><button type="button" class="btn sm" data-a="additem" style="align-self:flex-start">+ إضافة</button></div>`;
    return '';
  }).join('');
  $('#tacts').innerHTML = `<button class="btn ghost" data-a="cancel">رجوع</button>`;
  $('#view').innerHTML = `<form id="ef" data-dirty novalidate><div class="card"><div class="grid2">${html}</div></div>
  <div class="sticky"><button class="btn pri" data-a="saveitem">${S.edit.isNew ? 'إضافة' : 'حفظ'}</button><button type="button" class="btn ghost" data-a="cancel">إلغاء</button>${!S.edit.isNew ? `<button type="button" class="btn danger" data-a="delitem" style="margin-inline-start:auto">حذف</button>` : ''}</div></form>`;
}
const galHtml = g => g.map((u, i) => `<figure data-g="${esc(u)}"><img src="${esc(u)}" alt=""><figcaption><span style="display:flex;gap:4px"><button type="button" class="btn ghost" data-a="gmv" data-d="-1" aria-label="قبل"${i === 0 ? ' disabled' : ''}>${IC('<path d="m9 6 6 6-6 6"/>')}</button><button type="button" class="btn ghost" data-a="gmv" data-d="1" aria-label="بعد"${i === g.length - 1 ? ' disabled' : ''}>${IC('<path d="m15 6-6 6 6 6"/>')}</button></span><span style="display:flex;gap:4px"><button type="button" class="btn ghost" data-a="gcover" title="خليها الغلاف">غلاف</button><button type="button" class="btn danger" data-a="grm" aria-label="حذف">×</button></span></figcaption></figure>`).join('') + `<button type="button" class="add" data-a="gadd">+ صور</button>`;
const galGet = () => $$('#gal figure').map(f => f.dataset.g);
const galSet = g => { $('#gal').innerHTML = galHtml(g); S.dirty = true; };
ACT.gadd = async a => { const fs = await pickFiles(true); if (!fs.length) return; const g = galGet(); a.textContent = `جاري رفع ${fs.length}…`; a.disabled = true; try { for (const f of fs) { g.push(await upload(f)); } } finally { galSet(g); } if (!$('[name="cover"]').value && g[0]) setImg('cover', g[0]); toast('انرفعت الصور'); };
ACT.grm = a => { const u = a.closest('figure').dataset.g; galSet(galGet().filter(x => x !== u)); };
ACT.gcover = a => { setImg('cover', a.closest('figure').dataset.g); toast('صارت صورة الغلاف'); };
ACT.gmv = a => { const g = galGet(), u = a.closest('figure').dataset.g, i = g.indexOf(u), j = i + +a.dataset.d; [g[i], g[j]] = [g[j], g[i]]; galSet(g); };
const itemRow = x => `<div class="it" data-item><div class="ith"><span>عنصر</span><button type="button" class="btn sm danger" data-a="rmitem">حذف</button></div><div class="grid2">${field('الاسم', bi('n', (x || {}).name), '', true)}${field('وصف قصير', bi('d', (x || {}).desc), '', true)}${field('الرابط', `<input data-k="url" dir="ltr" placeholder="https://" value="${esc((x || {}).url || '')}">`, 'اختياري')}</div></div>`;
ACT.additem = () => { $('#items').insertAdjacentHTML('beforeend', itemRow({})); S.dirty = true; };
ACT.rmitem = a => { a.closest('[data-item]').remove(); S.dirty = true; };
ACT.cancel = () => { if (S.dirty && !confirmLeave()) return; S.edit = null; S.dirty = false; render(); };
ACT.saveitem = async a => {
  const { col, isNew, item } = S.edit, f = $('#ef'), o = readForm(f);
  for (const [k, t] of FIELDS[col]) if (t === 'b') o[k] = !!$(`[name="${k}"]`, f).checked;
  if (FIELDS[col].some(x => x[1] === 'imgs')) o.gallery = galGet();
  if (FIELDS[col].some(x => x[1] === 'items')) o.items = $$('[data-item]', f).map(r => ({ name: { ar: $('[name="n.ar"]', r).value, en: $('[name="n.en"]', r).value }, desc: { ar: $('[name="d.ar"]', r).value, en: $('[name="d.en"]', r).value }, url: $('[data-k="url"]', r).value })).filter(x => x.name.ar || x.name.en);
  const nm = o.name || o.title; if (nm && !nm.ar && !nm.en) throw new Error('اكتب الاسم أول');
  if (col === 'milestones' && !o.year) throw new Error('اكتب السنة');
  a.disabled = true;
  try {
    const r = isNew ? await api(`/${col}`, { method: 'POST', body: o }) : await api(`/${col}/${item.id}`, { method: 'PUT', body: o });
    if (isNew) S.data[col].unshift(r); else { const i = S.data[col].findIndex(x => x.id === r.id); S.data[col][i] = r; }
    S.dirty = false; S.edit = null; render(); toast(isNew ? 'انضاف ✓' : 'انحفظ ✓');
  } finally { a.disabled = false; }
};
ACT.delitem = async () => { const { col, item } = S.edit; if (!await ask('تحذفه؟', `«${titleOf(col, item)}» راح ينحذف من الموقع. إذا تريد ترجعه بعدين، الأحسن تخفيه بدل الحذف.`, 'حذف', true)) return; await api(`/${col}/${item.id}`, { method: 'DELETE' }); S.data[col] = S.data[col].filter(x => x.id !== item.id); S.dirty = false; S.edit = null; render(); toast('انحذف'); };

// ---------- الرسائل ----------
const wa = n => { let d = String(n || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '964' + d.slice(1); return d ? 'https://wa.me/' + d : ''; };
const msgRow = m => `<div class="row${m.read ? '' : ' unread'}"><div class="tx"><b>${esc(m.name)} <span class="muted small" style="display:inline">· ${esc(m.division || '')}</span></b><span>${esc(m.message)}</span></div><div class="ra"><span class="muted small">${esc(new Date(m.at).toLocaleString('ar-IQ', { dateStyle: 'medium', timeStyle: 'short' }))}</span><button class="btn sm" data-a="openm" data-id="${m.id}">فتح</button></div></div>`;
async function vMessages() {
  $('#view').innerHTML = '<p class="muted">…</p>'; S.msgs = await api('/messages'); const un = S.msgs.filter(m => !m.read).length; if (un !== S.data.unread) { S.data.unread = un; const b = $('[data-go="messages"]'); if (b) { const old = $('.badge', b); if (old) old.remove(); if (un) b.insertAdjacentHTML('beforeend', `<span class="badge">${un}</span>`); } }
  $('#view').innerHTML = S.msgs.length ? `<div class="list">${S.msgs.map(msgRow).join('')}</div>` : '<div class="list"><div class="empty">ماكو رسائل بعد. الرسائل من نموذج «تواصل ويانا» بالموقع توصل هنا.</div></div>';
}
ACT.openm = async a => {
  const m = (S.msgs || []).find(x => x.id === a.dataset.id); if (!m) return;
  if (!m.read) { await api('/messages/' + m.id, { method: 'PUT', body: { read: true } }); m.read = true; S.data.unread = Math.max(0, (S.data.unread || 0) - 1); }
  const w = document.createElement('div'); w.className = 'modal'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
  w.innerHTML = `<div><h2>${esc(m.name)}</h2><p class="muted" style="margin:0">${esc(m.division || '')} · ${esc(new Date(m.at).toLocaleString('ar-IQ'))}${m.lang === 'en' ? ' · English' : ''}</p>
  <p style="margin:0" dir="ltr">${esc(m.phone)}${m.email ? ' · ' + esc(m.email) : ''}</p><p class="msg">${esc(m.message)}</p>
  <div class="acts">${m.phone ? `<a class="btn pri" href="${wa(m.phone)}" target="_blank" rel="noopener">رد بالواتساب</a><a class="btn" href="tel:${esc(m.phone)}">اتصال</a>` : ''}<button class="btn ghost" data-x="unread">خليها ما مقروءة</button><button class="btn danger" data-x="del">حذف</button><button class="btn ghost" data-x="close">إغلاق</button></div></div>`;
  document.body.appendChild(w); $('[data-x="close"]', w).focus();
  const close = () => { w.remove(); render(); };
  w.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  w.addEventListener('click', async e => { if (e.target === w) return close(); const x = e.target.closest('[data-x]'); if (!x) return;
    try { if (x.dataset.x === 'unread') { await api('/messages/' + m.id, { method: 'PUT', body: { read: false } }); m.read = false; S.data.unread++; close(); }
      else if (x.dataset.x === 'del') { if (!await ask('تحذف الرسالة؟', '', 'حذف', true)) return; await api('/messages/' + m.id, { method: 'DELETE' }); S.msgs = S.msgs.filter(y => y !== m); close(); }
      else close(); } catch (er) { toast(er.message, true); } });
};

// ---------- المستخدمين ----------
async function vUsers() {
  S.users = await api('/users');
  $('#tacts').innerHTML = '<button class="btn pri" data-a="adduser">+ مستخدم</button>';
  $('#view').innerHTML = `<div class="card"><h2>الصلاحيات</h2><p class="hint" style="margin:0">${Object.entries(ROLES).map(([k, v]) => `<b>${esc(v.split(' (')[0])}</b>: ${esc((v.match(/\((.*)\)/) || [, 'كل شي'])[1])}`).join(' · ')}</p></div>
  <div class="list">${S.users.map(u => `<div class="row${u.active ? '' : ' off'}"><div class="tx"><b>${esc(u.name)} ${u.id === S.me.id ? '<span class="tag">إنت</span>' : ''}</b><span dir="ltr" style="text-align:right">${esc(u.user)}</span></div>
  <div class="ra"><select class="in" style="width:auto;min-height:36px" data-role="${u.id}" aria-label="الصلاحية"${u.id === S.me.id ? ' disabled' : ''}>${Object.entries(ROLES).map(([k, v]) => `<option value="${k}"${k === u.role ? ' selected' : ''}>${esc(v.split(' (')[0])}</option>`).join('')}</select>
  ${u.id !== S.me.id ? `<button class="btn sm ghost" data-a="uact" data-id="${u.id}">${u.active ? 'إيقاف' : 'تفعيل'}</button><button class="btn sm ghost" data-a="upass" data-id="${u.id}">كلمة سر جديدة</button><button class="btn sm danger" data-a="udel" data-id="${u.id}">حذف</button>` : ''}</div></div>`).join('')}</div>`;
  $$('[data-role]').forEach(s => s.onchange = async () => { try { await api('/users/' + s.dataset.role, { method: 'PUT', body: { role: s.value } }); toast('تغيّرت الصلاحية'); } catch (e) { toast(e.message, true); vUsers(); } });
}
function formModal(title, inner, okText) {
  return new Promise(res => {
    const w = document.createElement('div'); w.className = 'modal'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
    w.innerHTML = `<form><h2>${esc(title)}</h2>${inner}<p class="err" role="alert"></p><div class="acts"><button type="button" class="btn ghost" data-c>إلغاء</button><button class="btn pri">${esc(okText)}</button></div></form>`;
    w.firstChild.style.cssText = 'background:#fff;border-radius:12px;width:min(100%,460px);padding:24px;display:flex;flex-direction:column;gap:14px';
    document.body.appendChild(w); const f = $('form', w); $('input', f) && $('input', f).focus();
    f.querySelector('[data-c]').onclick = () => { w.remove(); res(null); };
    w.addEventListener('keydown', e => { if (e.key === 'Escape') { w.remove(); res(null); } });
    f.onsubmit = e => { e.preventDefault(); res({ data: Object.fromEntries(new FormData(f)), err: t => $('.err', f).textContent = t, close: () => w.remove() }); };
  });
}
async function loopForm(title, inner, ok, fn) { for (;;) { const r = await formModal(title, inner, ok); if (!r) return; try { await fn(r.data); r.close(); return true; } catch (e) { r.close(); toast(e.message, true); return; } } }
ACT.adduser = async () => {
  const ok = await loopForm('مستخدم جديد', `<label class="f"><span>الاسم</span><input name="name" required></label><label class="f"><span>اسم الدخول <small>(إنكليزي)</small></span><input name="user" dir="ltr" required autocomplete="off"></label>
  <label class="f"><span>كلمة السر <small>(8 أو أكثر)</small></span><input name="pass" dir="ltr" required minlength="8" autocomplete="new-password"></label><label class="f"><span>الصلاحية</span><select name="role">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}"${k === 'writer' ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`, 'إضافة', d => api('/users', { method: 'POST', body: d }));
  if (ok) { toast('انضاف. انطيه اسم الدخول وكلمة السر'); vUsers(); }
};
ACT.uact = async a => { const u = S.users.find(x => x.id === a.dataset.id); await api('/users/' + u.id, { method: 'PUT', body: { active: !u.active } }); toast(u.active ? 'انوقف الحساب' : 'تفعّل الحساب'); vUsers(); };
ACT.upass = async a => { const ok = await loopForm('كلمة سر جديدة', `<label class="f"><span>كلمة السر <small>(8 أو أكثر)</small></span><input name="pass" dir="ltr" required minlength="8" autocomplete="new-password"></label>`, 'حفظ', d => api('/users/' + a.dataset.id, { method: 'PUT', body: d })); if (ok) toast('تغيّرت كلمة السر'); };
ACT.udel = async a => { const u = S.users.find(x => x.id === a.dataset.id); if (!await ask('تحذف المستخدم؟', `«${u.name}» ما يكدر يدخل بعد.`, 'حذف', true)) return; await api('/users/' + u.id, { method: 'DELETE' }); vUsers(); };

// ---------- السجل وحسابي ----------
async function vLog() {
  const L2 = await api('/log');
  $('#tacts').innerHTML = '<a class="btn" href="/admin/api/backup">تنزيل نسخة احتياطية</a>';
  $('#view').innerHTML = `<div class="card"><p class="hint">السيرفر يحفظ نسخة من بيانات الموقع كل يوم، ويخلي آخر 30 يوم. ومن الزر فوق تنزّل نسخة لجهازك.</p>${L2.length ? `<ul class="log">${L2.map(x => `<li><b>${esc(x.by)}</b> ${esc(x.what)} <span class="muted small">· ${esc(new Date(x.at).toLocaleString('ar-IQ'))}</span></li>`).join('')}</ul>` : '<p class="muted">ماكو تعديلات بعد.</p>'}</div>`;
}
function vAccount() {
  $('#view').innerHTML = `<form class="card" id="pf" style="max-width:480px;display:flex;flex-direction:column;gap:14px"><h2>تغيير كلمة السر</h2><label class="f"><span>كلمة السر الحالية</span><input name="old" type="password" dir="ltr" required autocomplete="current-password"></label>
  <label class="f"><span>كلمة السر الجديدة <small>(8 أو أكثر)</small></span><input name="pass" type="password" dir="ltr" required minlength="8" autocomplete="new-password"></label><button class="btn pri" style="align-self:flex-start">حفظ</button><p class="err" role="alert"></p></form>`;
  const f = $('#pf'); f.onsubmit = async e => { e.preventDefault(); try { await api('/password', { method: 'POST', body: Object.fromEntries(new FormData(f)) }); f.reset(); toast('تغيّرت كلمة السر'); } catch (x) { $('.err', f).textContent = x.message; } };
}
boot();
