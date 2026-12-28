/* Local website editor. Runs only on this computer (127.0.0.1). No installs needed beyond Node. */
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path');
const { spawn } = require('child_process');
const { make } = require('./render.js');

const ROOT = path.resolve(process.env.SITE_ROOT || path.join(__dirname, '..'));
const PORT = +process.env.PORT || 4321;
const CONTENT = path.join(ROOT, 'content.json'), MEDIA = path.join(ROOT, 'media'), BACKUPS = path.join(ROOT, 'backups'), OUT = path.join(ROOT, 'publish');
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', avif: 'image/avif', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
const MEDIA_EXT = /\.(png|jpe?g|webp|gif|svg|avif|mp4|m4v|webm|mov)$/i;
const FRAMER = /https:\/\/framerusercontent\.com\/(images|assets)\/[\w-]+\.\w+/g;
const REDIRECTS = {
  '/conceptart/nurilounge': 'k-beauty-led-wall', '/pm/avon': 'avon-digital-twin', '/pm/palatial-plugins': 'optimization-plugins', '/pm/palatial-pipeline': 'palatial-content-platform',
  '/vr/palatial-keynote': 'immersive-keynote', '/vr/palatial-skii': 'sk-ii-interactive-retail', '/conceptart/ll-rooms': 'leret-leret-rooms', '/conceptart/east-sdj': 'sol-de-janeiro',
  '/conceptart/ll-oranges': 'leret-leret-oranges', '/conceptart/ll-beach': 'leret-leret-beach', '/conceptart/ll-turntable': 'leret-leret-turntable', '/conceptart/ll-nye': 'leret-leret-new-year'
};

// Notes to yourself live in notes.json, which is never uploaded. The editor sees them joined together.
const NOTES = path.join(ROOT, 'notes.json');
const notes = () => { try { return JSON.parse(fs.readFileSync(NOTES, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } };
const read = () => { const c = JSON.parse(fs.readFileSync(CONTENT, 'utf8')), n = notes(); c.projects.forEach(p => { p.notes = p.notes || n[p.slug] || ''; }); return JSON.stringify(c, null, 1); };
const stamp = () => String(fs.statSync(CONTENT).mtimeMs);
const inside = (dir, p) => { const f = path.resolve(dir, p); return f === dir || f.startsWith(dir + path.sep) ? f : null; };
const clean = s => String(s).toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^[-.]+|-+$/g, '').slice(-80) || 'file';

function writeSafe(file, data) { fs.writeFileSync(file + '.tmp', data); fs.renameSync(file + '.tmp', file); }
function save(text) {
  const c = JSON.parse(text);
  if (!c.site || !Array.isArray(c.projects)) throw new Error('That does not look like website content.');
  // Keep a backup at most every 10 minutes, and the latest 60 of them.
  fs.mkdirSync(BACKUPS, { recursive: true });
  const olds = fs.readdirSync(BACKUPS).filter(f => /^content-.*\.json$/.test(f)).sort();
  const last = olds[olds.length - 1];
  if (!last || Date.now() - fs.statSync(path.join(BACKUPS, last)).mtimeMs > 6e5) {
    fs.writeFileSync(path.join(BACKUPS, 'content-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json'), read());
    olds.slice(0, -59).forEach(f => fs.unlinkSync(path.join(BACKUPS, f)));
  }
  split(c);
}
function split(c) {
  const n = {};
  c.projects.forEach(p => { if (p.notes) n[p.slug] = p.notes; delete p.notes; });
  writeSafe(NOTES, JSON.stringify(n, null, 1));
  writeSafe(CONTENT, JSON.stringify(c, null, 1));
}
const tidy = () => { if (JSON.parse(fs.readFileSync(CONTENT, 'utf8')).projects.some(p => p.notes)) split(JSON.parse(read())); };
function freeName(folder, name) {
  const dir = path.join(MEDIA, folder); fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(name), stem = path.basename(name, ext); let n = name, i = 2;
  while (fs.existsSync(path.join(dir, n))) n = stem + '-' + i++ + ext;
  return { file: path.join(dir, n), src: 'media/' + folder + '/' + n };
}
function walk(dir, rel, out) {
  if (fs.existsSync(dir)) for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel + e.name;
    if (e.isDirectory()) walk(path.join(dir, e.name), r + '/', out); else out.push(r);
  }
  return out;
}

/* Writes the finished website into the publish folder. */
function build() {
  tidy();
  const c = JSON.parse(read()), keep = new Set();
  const put = (rel, data) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); keep.add(rel); };
  const page = (rel, id) => put(rel, make(c, { base: '../'.repeat(rel.split('/').length - 1) }).html(id));
  page('index.html', 'home');
  const live = c.projects.filter(p => !p.hidden);
  // The Architecture page and its menu link only exist while an architecture project is visible.
  ['architecture', 'about', 'contact'].filter(p => p !== 'architecture' || live.some(x => x.section === p)).forEach(p => page(p + '/index.html', p));
  live.forEach(p => page('work/' + p.slug + '/index.html', 'work/' + p.slug));
  ['site.css', 'site.js'].forEach(f => put(f, fs.readFileSync(path.join(__dirname, f))));
  // Old Framer addresses send visitors to the new pages.
  Object.keys(REDIRECTS).filter(k => live.some(p => p.slug === REDIRECTS[k])).forEach(k => {
    const to = '../../work/' + REDIRECTS[k] + '/';
    put(k.slice(1) + '/index.html', '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Page moved</title><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=' + to + '"></head><body><p><a href="' + to + '">This page has moved.</a></p></body></html>');
  });
  // The /admin page only exists on the site that GitHub builds.
  const repo = process.env.GITHUB_REPOSITORY || '';
  if (/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    const branch = process.env.GITHUB_REF_NAME || 'main';
    put('admin/index.html', fs.readFileSync(path.join(__dirname, 'admin.html'), 'utf8').replace('{{repo}}', repo).replace('{{branch}}', branch.replace(/[^\w./-]/g, '')));
    ['admin.js', 'admin.css'].forEach(f => put('admin/' + f, fs.readFileSync(path.join(__dirname, f))));
    put('render.js', fs.readFileSync(path.join(__dirname, 'render.js')));
    put('admin/version.txt', process.env.GITHUB_SHA || '');
  }
  // Only media that is really used, from visible projects.
  const used = new Set(), missing = [];
  (function scan(v) { if (typeof v === 'string') { if (/^media\//.test(v)) used.add(v); } else if (v && typeof v === 'object') Object.values(v).forEach(scan); })({ site: c.site, about: c.about, live });
  let bytes = 0; const big = [];
  used.forEach(m => {
    const from = inside(MEDIA, m.slice(6));
    if (!from || !fs.existsSync(from)) return missing.push(m);
    const to = path.join(OUT, m), st = fs.statSync(from); bytes += st.size; keep.add(m); if (st.size > 1e8) big.push(m);
    if (!fs.existsSync(to) || fs.statSync(to).size !== st.size || fs.statSync(to).mtimeMs < st.mtimeMs) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); }
  });
  walk(OUT, '', []).forEach(f => { if (!keep.has(f)) fs.unlinkSync(path.join(OUT, f)); });
  return { pages: live.length + 4, mb: Math.round(bytes / 1e6), missing, big, git: fs.existsSync(path.join(ROOT, '.git')), remote: new Set(JSON.stringify(live).match(FRAMER) || []).size };
}

function download(url, file) {
  return new Promise((ok, no) => {
    const q = https.get(url, r => {
      if (r.statusCode !== 200) { r.resume(); return no(new Error('HTTP ' + r.statusCode)); }
      const w = fs.createWriteStream(file + '.part');
      r.pipe(w); r.on('aborted', () => w.destroy(new Error('Connection lost')));
      w.on('error', no); w.on('finish', () => w.close(() => { fs.renameSync(file + '.part', file); ok(); }));
    });
    q.setTimeout(60000, () => q.destroy(new Error('Timed out'))); q.on('error', no);
  });
}
/* Copies images and videos that still live on Framer into the media folder. Safe to run again. */
const job = { running: false, done: 0, total: 0, failed: 0 };
async function localize() {
  const urls = [...new Set(read().match(FRAMER) || [])];
  Object.assign(job, { running: true, done: 0, total: urls.length, failed: 0 });
  fs.mkdirSync(path.join(MEDIA, 'from-framer'), { recursive: true });
  const got = {}, queue = urls.slice();
  await Promise.all([1, 2, 3, 4].map(async () => {
    let u; while ((u = queue.shift())) {
      const src = 'media/from-framer/' + u.split('/').pop(), f = path.join(ROOT, src);
      try { if (!fs.existsSync(f)) await download(/\/images\/.*\.(jpg|png)$/.test(u) ? u + '?scale-down-to=2048' : u, f); got[u] = src; } catch (e) { job.failed++; }
      job.done++;
    }
  }));
  // Swap links in the newest saved content, so edits made meanwhile are kept.
  save(read().replace(FRAMER, u => got[u] || u));
  job.running = false;
}

function send(res, code, data, type) { res.writeHead(code, { 'Content-Type': type || 'application/json', 'Cache-Control': 'no-store' }); res.end(type ? data : JSON.stringify(data)); }
function file(req, res, f) {
  let st; try { st = fs.statSync(f); if (st.isDirectory()) { f = path.join(f, 'index.html'); st = fs.statSync(f); } } catch (e) { return send(res, 404, 'Not found', 'text/plain'); }
  const h = { 'Content-Type': TYPES[path.extname(f).slice(1).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let a = 0, b = st.size - 1, code = 200;
  if (m && (m[1] || m[2])) {
    if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else a = Math.max(0, st.size - +m[2]);
    if (a > b) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size }); return res.end(); }
    code = 206; h['Content-Range'] = 'bytes ' + a + '-' + b + '/' + st.size;
  }
  h['Content-Length'] = Math.max(0, b - a + 1); res.writeHead(code, h);
  if (!st.size || req.method === 'HEAD') return res.end();
  const s = fs.createReadStream(f, { start: a, end: b }); s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res);
}
const text = req => new Promise((ok, no) => { const b = []; req.on('data', d => b.push(d)); req.on('end', () => ok(Buffer.concat(b).toString('utf8'))); req.on('error', no); });

const HOSTS = ['localhost:' + PORT, '127.0.0.1:' + PORT];
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost'), p = decodeURIComponent(u.pathname);
    // Only this computer's own editor page may use the editor.
    if (!HOSTS.includes(req.headers.host)) return send(res, 403, { error: 'Not allowed' });
    if (req.method === 'POST') {
      if (!HOSTS.some(h => req.headers.origin === 'http://' + h)) return send(res, 403, { error: 'Not allowed' });
      if (p === '/api/save') {
        const body = await text(req);
        if (req.headers['x-stamp'] !== stamp()) return send(res, 409, { error: 'The site was changed in another window. Reload this page to continue.' });
        save(body); return send(res, 200, { stamp: stamp() });
      }
      if (p === '/api/upload') {
        const name = clean(u.searchParams.get('name')), folder = clean(u.searchParams.get('folder') || 'uploads').replace(/\./g, '-');
        if (!MEDIA_EXT.test(name)) { req.resume(); return send(res, 415, { error: 'Use an image (JPG, PNG, WebP, GIF, SVG) or a video (MP4, WebM, MOV).' }); }
        const t = freeName(folder, name), w = fs.createWriteStream(t.file);
        await new Promise((ok, no) => {
          req.pipe(w); w.on('finish', ok); w.on('error', no);
          req.on('aborted', () => { w.destroy(); fs.unlink(t.file, () => {}); no(new Error('Upload stopped')); });
        });
        return send(res, 200, { src: t.src });
      }
      if (p === '/api/build') return send(res, 200, build());
      if (p === '/api/localize') { if (!job.running) localize().catch(e => { job.running = false; job.failed++; console.error(e); }); return send(res, 200, job); }
      return send(res, 404, { error: 'Unknown request' });
    }
    if (p === '/api/content') return send(res, 200, { content: JSON.parse(read()), stamp: stamp() });
    if (p === '/api/media') return send(res, 200, walk(MEDIA, 'media/', []).filter(f => MEDIA_EXT.test(f)));
    if (p === '/api/localize') return send(res, 200, job);
    if (p === '/') return file(req, res, path.join(__dirname, 'editor.html'));
    // The Phone view: finished pages made on the spot from the latest saved content.
    if (p.startsWith('/live/')) {
      const rest = p.slice(6), id = rest.replace(/\/$/, '') || 'home';
      if (rest.startsWith('media/')) { const f = inside(MEDIA, rest.slice(6)); return f ? file(req, res, f) : send(res, 404, 'Not found', 'text/plain'); }
      if (rest === 'site.css' || rest === 'site.js') return file(req, res, path.join(__dirname, rest));
      const c = JSON.parse(read());
      if (!['home', 'architecture', 'about', 'contact'].includes(id) && !c.projects.some(x => 'work/' + x.slug === id)) return send(res, 404, 'Not found', 'text/plain');
      return send(res, 200, make(c, { base: '/live/' }).html(id), TYPES.html);
    }
    if (p === '/preview') { res.writeHead(302, { Location: '/preview/' }); return res.end(); }
    const pick = p.startsWith('/media/') ? inside(MEDIA, p.slice(7)) : p.startsWith('/preview/') ? inside(OUT, p.slice(9)) : p.startsWith('/editor/') ? inside(__dirname, p.slice(8)) : null;
    return pick ? file(req, res, pick) : send(res, 404, 'Not found', 'text/plain');
  } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, { error: e.message }); else res.destroy(); }
});

const show = () => { if (!process.env.NO_OPEN && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', 'http://localhost:' + PORT], { stdio: 'ignore' }); };
if (process.argv[2] === 'build') console.log(build());
else {
  server.on('error', e => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.log('The editor is already running. Opening it in your browser.'); show();
  });
  tidy();
  server.listen(PORT, '127.0.0.1', () => { console.log('\n  Your website editor is open at http://localhost:' + PORT + '\n\n  Keep this window open while you edit. Close it when you are done.\n'); show(); });
}
