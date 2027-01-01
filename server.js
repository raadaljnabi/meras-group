// موقع مجموعة مِراس — تطبيق مستقل عن بانزي وعن موقع العمارة
// يشتغل على البورت PORT (الافتراضي 4100). البيانات والصور بـ MERAS_DATA (الافتراضي ~/.meras-site) برّا مجلد الكود.
'use strict';
const http = require('http');
const site = require('./site');
const PORT = +process.env.PORT || 4100, HOST = process.env.HOST || '127.0.0.1';
process.on('uncaughtException', e => console.error('uncaught:', e));
process.on('unhandledRejection', e => console.error('unhandled:', e));
http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end('bad request'); }
  try { const r = site.handle(req, res, p); if (r && r.catch) r.catch(e => { console.error(e); if (!res.headersSent) { res.writeHead(500); res.end('error'); } }); }
  catch (e) { console.error(e); if (!res.headersSent) { res.writeHead(500); res.end('error'); } }
}).listen(PORT, HOST, () => console.log(`Meras group site on http://${HOST}:${PORT}  (data: ${site.DATA_DIR})`));
