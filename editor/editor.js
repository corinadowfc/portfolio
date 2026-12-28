/* The click-to-edit interface. */
{
  const $ = s => document.querySelector(s), box = $('#page-body');
  let C, stamp, page = 'home', undo = [], redo = [], timer, saving = Promise.resolve(), blocked = false, dirty = false;
  const clone = o => JSON.parse(JSON.stringify(o));
  const get = path => path.split('.').reduce((o, k) => o == null ? o : o[k], C);
  const set = (path, v) => { const k = path.split('.'), last = k.pop(); const o = k.reduce((x, y) => x[y] == null ? (x[y] = {}) : x[y], C); o[last] = v; };
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const status = (t, bad) => { $('#status').textContent = t; $('#status').className = bad ? 'bad' : ''; };
  const say = (title, ...kids) => { $('#message-body').replaceChildren(el('h2', { textContent: title }), ...kids); if (!$('#message').open) $('#message').showModal(); };
  const para = t => el('p', { textContent: t });
  async function api(url, opt) {
    const r = await fetch(url, opt), j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { code: r.status });
    return j;
  }

  /* ---- saving and undo ---- */
  let before = null;
  function change(fn) { undo.push(JSON.stringify(C)); if (undo.length > 100) undo.shift(); redo = []; before = null; fn(); draw(); queueSave(); }
  function queueSave() { dirty = true; status('Saving'); clearTimeout(timer); timer = setTimeout(save, 500); buttons(); }
  function save() {
    clearTimeout(timer);
    return saving = saving.then(async () => {
      if (!dirty || blocked) return;
      dirty = false;
      try { stamp = (await api('/api/save', { method: 'POST', headers: { 'x-stamp': stamp }, body: JSON.stringify(C) })).stamp; phone(); if (!dirty) status('All changes saved'); }
      catch (e) { dirty = true; if (e.code === 409) blocked = true; status(e.code ? e.message : 'Not saved. Is the black editor window still open?', true); if (!blocked) timer = setTimeout(save, 4000); }
    });
  }
  function step(from, to) { if (!from.length) return; to.push(JSON.stringify(C)); C = JSON.parse(from.pop()); before = null; draw(); queueSave(); }
  function buttons() { $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length; }
  $('#undo').onclick = () => step(undo, redo); $('#redo').onclick = () => step(redo, undo);
  addEventListener('beforeunload', e => { if (dirty) e.preventDefault(), e.returnValue = ''; });

  /* ---- drawing the page ---- */
  function draw() {
    if (page.startsWith('work/') && !C.projects.some(p => p.slug === page.slice(5))) page = 'home';
    const y = scrollY;
    box.innerHTML = Render.make(C, { edit: true, base: '/' }).body(page);
    scrollTo(0, y); pages(); buttons();
    const n = new Set(JSON.stringify(C).match(/https:\/\/framerusercontent\.com\/(images|assets)\/[\w-]+\.\w+/g) || []).size;
    $('#localize').hidden = !n; if (!$('#localize').disabled) $('#localize').textContent = 'Copy ' + n + ' files from Framer';
  }
  function pages() {
    const s = $('#page'), opt = (v, t) => el('option', { value: v, textContent: t });
    const group = (label, sec) => { const g = el('optgroup', { label }); C.projects.filter(p => p.section === sec).forEach(p => g.append(opt('work/' + p.slug, p.title || 'Untitled'))); return g; };
    s.replaceChildren(opt('home', 'Home'), opt('architecture', 'Architecture'), opt('about', 'About'), opt('contact', 'Contact'), group('Projects', 'work'), group('Architecture projects', 'architecture'));
    s.value = page;
  }
  function go(p) { page = p; location.hash = p; draw(); scrollTo(0, 0); phone(); }

  /* ---- phone view: the finished page at phone size, refreshed after each save ---- */
  let phoneY = 0, phonePage = '';
  const frame = $('#phone-frame');
  function phone() {
    if ($('#phone-view').hidden) return;
    phoneY = phonePage === page ? frame.contentWindow.scrollY : 0; phonePage = page;
    frame.contentWindow.location.replace('/live/' + (page === 'home' ? '' : page + '/'));
  }
  frame.onload = () => {
    const d = frame.contentDocument; if (!d || !d.body) return;
    d.head.append(el('style', { textContent: 'html{scrollbar-width:none;scroll-behavior:auto}' }));
    frame.contentWindow.scrollTo(0, phoneY);
  };
  $('#phone').onclick = () => {
    const off = !$('#phone-view').hidden; $('#phone-view').hidden = off;
    $('#phone').setAttribute('aria-pressed', String(!off)); document.body.classList.toggle('phone-on', !off);
    if (off) { phonePage = ''; frame.contentWindow.location.replace('about:blank'); } else save().then(phone);
  };
  $('#page').onchange = e => go(e.target.value);
  addEventListener('hashchange', () => { const h = decodeURIComponent(location.hash.slice(1)) || 'home'; if (h !== page) go(h); });

  /* ---- typing ---- */
  box.addEventListener('focusin', e => { if (e.target.dataset.e) before = JSON.stringify(C); });
  box.addEventListener('input', e => {
    const p = e.target.dataset.e; if (!p) return;
    if (before) { undo.push(before); redo = []; before = null; }
    set(p, e.target.innerText.replace(/\u00a0/g, ' ').replace(/\n$/, ''));
    if (!e.target.textContent.trim()) e.target.textContent = '';
    queueSave();
  });
  box.addEventListener('focusout', e => { if (e.target.dataset.e) { before = null; pages(); } });
  box.addEventListener('paste', e => { if (e.target.closest('[data-e]')) { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); } });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.e && !/\.(text|summary|notes)$|paragraphs/.test(e.target.dataset.e)) { e.preventDefault(); e.target.blur(); } });
  box.addEventListener('change', e => { const p = e.target.dataset.color; if (p) change(() => set(p, e.target.value)); });
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); save(); }
    if (k === 'z' || k === 'y') { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); (k === 'y' || e.shiftKey) ? step(redo, undo) : step(undo, redo); }
  });

  /* ---- buttons on the page ---- */
  const where = node => { const it = node.closest('[data-i]'); return it && { it, list: it.parentElement.dataset.list, i: +it.dataset.i }; };
  function move(list, from, to) { if (from !== to) change(() => { const a = get(list); a.splice(to, 0, a.splice(from, 1)[0]); }); }
  function newProject(section) {
    let n = 1; while (C.projects.some(p => p.slug === 'project-' + n)) n++;
    const p = { slug: 'project-' + n, section, hidden: true, size: 'medium', title: 'New project', kind: '', year: String(new Date().getFullYear()), client: '', color: '#14301c', cover: '', summary: '', role: '', did: [''], tools: [], credits: [], hero: { src: '', caption: '' }, blocks: [], notes: 'This project is hidden. Use Show on the home page when it is ready.' };
    change(() => C.projects.push(p)); go('work/' + p.slug);
  }
  const acts = {
    open: (b, w) => go('work/' + get(w.list)[w.i].slug),
    size: (b, w) => change(() => { const p = get(w.list)[w.i], s = ['large', 'medium', 'small']; p.size = s[(s.indexOf(p.size) + 1) % 3]; }),
    hide: (b, w) => change(() => { const p = get(w.list)[w.i]; p.hidden = !p.hidden; }),
    cols: (b, w) => change(() => { const x = get(w.list)[w.i]; x.columns = (+x.columns || 1) % 4 + 1; }),
    del: (b, w) => { change(() => get(w.list).splice(w.i, 1)); status('Deleted. Use Undo to bring it back.'); },
    link: (b, w) => { const c = get(w.list)[w.i], v = prompt('Website link for ' + c.name, c.url || 'https://'); if (v !== null) change(() => c.url = v.trim() === 'https://' ? '' : v.trim()); },
    prev: (b, w) => { const s = w.it.previousElementSibling; if (s) move(w.list, w.i, +s.dataset.i); },
    next: (b, w) => { const s = w.it.nextElementSibling; if (s) move(w.list, w.i, +s.dataset.i); },
    replace: b => pick(b.dataset.target, false, b.dataset.only),
    add: b => {
      const { what, path } = b.dataset;
      if (what === 'project') return newProject(b.dataset.section);
      if (what === 'media') return pick(path, true);
      const v = { did: '', tool: '', credit: { role: '', name: '' }, client: { name: '', logo: '', url: '' }, blockmedia: { type: 'media', title: '', text: '', columns: 2, items: [] }, blocktext: { type: 'text', title: '', text: '' }, blockpoints: { type: 'points', title: 'How it works', text: '', items: [{ title: '', text: '' }] }, point: { title: '', text: '' } }[what];
      change(() => { if (!get(path)) set(path, []); get(path).push(v); });
      const f = box.querySelector('[data-list="' + path + '"]>:last-child [data-e]'); if (f) f.focus();
    }
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b) { e.preventDefault(); return acts[b.dataset.act](b, where(b)); }
    const a = e.target.closest('a');
    if (a) { e.preventDefault(); if (a.dataset.page) go(a.dataset.page); return; }
    if (e.target.closest('[data-embed]')) { e.preventDefault(); return; }
    const m = e.target.closest('.card .thumb'); if (m) acts.open(m, where(m));
  });

  /* ---- images and videos ---- */
  let target = null;
  const VIDEO = /\.(mp4|webm|mov|m4v)$/i, FILES = /\.(png|jpe?g|jfif|webp|gif|svg|avif|mp4|m4v|webm|mov)$/i;
  const folder = () => page.startsWith('work/') ? page.slice(5) : page;
  const upload = (blob, name) => api('/api/upload?folder=' + encodeURIComponent(folder()) + '&name=' + encodeURIComponent(name), { method: 'POST', body: blob }).then(r => r.src);
  // Large photos are resized automatically so the site stays fast.
  async function shrink(f) {
    if (!/\.(png|jpe?g|jfif|webp)$/i.test(f.name)) return { blob: f, name: f.name };
    const jfif = f.name.replace(/\.jfif$/i, '.jpg');
    try {
      const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), s = Math.min(1, 2200 / Math.max(b.width, b.height));
      if (s === 1 && f.size < 6e5) return { blob: f, name: jfif };
      const c = el('canvas', { width: Math.round(b.width * s), height: Math.round(b.height * s) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      const out = await new Promise(r => c.toBlob(r, 'image/webp', .85));
      return out && out.size < f.size ? { blob: out, name: f.name.replace(/\.\w+$/, '.webp') } : { blob: f, name: jfif };
    } catch (e) { return { blob: f, name: jfif }; }
  }
  // Takes a still from a video, shown while the video loads.
  const still = src => new Promise(done => {
    const v = el('video', { muted: true, preload: 'auto', crossOrigin: 'anonymous' }), t = setTimeout(() => end(''), 15000);
    const end = r => { clearTimeout(t); v.removeAttribute('src'); v.load(); done(r); };
    v.onloadeddata = () => { v.currentTime = Math.min(1.5, (v.duration || 2) / 3); };
    v.onseeked = () => {
      const s = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), c = el('canvas', { width: v.videoWidth * s, height: v.videoHeight * s });
      try { c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); c.toBlob(b => b ? upload(b, src.split('/').pop().replace(/\.\w+$/, '') + '-still.webp').then(end, () => end('')) : end(''), 'image/webp', .8); } catch (e) { end(''); }
    };
    v.onerror = () => end('');
    v.src = /^media\//.test(src) ? '/' + src : src;
  });
  async function bring(files) {
    const out = [], bad = [];
    for (const f of files) {
      if (!FILES.test(f.name)) { bad.push(f.name); continue; }
      status('Adding ' + f.name + ' (' + (out.length + 1) + ' of ' + files.length + ')');
      const x = await shrink(f), src = await upload(x.blob, x.name), it = { src, caption: '' };
      if (VIDEO.test(src)) it.poster = await still(src);
      it.big = VIDEO.test(src) && f.size > 4e7 ? Math.round(f.size / 1e6) : 0; out.push(it);
    }
    if (bad.length) say('Some files were skipped', para(bad.join(', ') + '. Use images (JPG, PNG, WebP, GIF, SVG) or videos (MP4, WebM, MOV).'));
    const big = out.filter(o => o.big); out.forEach(o => delete o.big);
    if (big.length) say('That video is large', para('It was added, but visitors will wait for it to load. For long videos, upload to YouTube or Vimeo and paste the link instead.'));
    return out;
  }
  function place(path, items, many) {
    if (!items.length) return status(dirty ? 'Saving' : 'All changes saved');
    change(() => {
      if (many) return get(path).push(...items);
      const it = items[0], owner = path.replace(/\.[^.]+$/, ''), key = path.slice(owner.length + 1);
      set(path, it.src);
      if (key === 'src') get(owner).poster = it.poster || '';
      if (key === 'cover') get(owner).coverPoster = it.poster || '';
    });
  }
  const guard = p => p.catch(e => status(e.message || 'That did not work.', true));
  async function pick(path, many, only) {
    target = { path, many }; $('#file').multiple = !!many; $('#file').accept = only === 'image' ? 'image/*,.jfif' : 'image/*,video/*,.jfif'; $('#link').value = ''; $('#link-form').hidden = only === 'image' || /logo$|photo$|cover$/.test(path);
    $('#picker').showModal(); $('#library').textContent = 'Loading';
    const all = (await api('/api/media')).filter(f => !(only === 'image' && VIDEO.test(f))), here = 'media/' + folder() + '/';
    all.sort((a, b) => b.startsWith(here) - a.startsWith(here) || a.localeCompare(b));
    $('#library').replaceChildren(...all.map(f => {
      const u = '/' + f.split('/').map(encodeURIComponent).join('/');
      const b = el('button', { type: 'button' }, VIDEO.test(f) ? el('video', { src: u + '#t=1', preload: 'metadata', muted: true }) : el('img', { src: u, loading: 'lazy', alt: '' }), el('span', { textContent: f.replace(/^media\//, '') }));
      b.onclick = () => guard((async () => { $('#picker').close(); const t = target; place(t.path, [{ src: f, caption: '', poster: VIDEO.test(f) ? await still(f) : '' }], t.many); })());
      return b;
    }));
  }
  $('#pick-file').onclick = () => $('#file').click();
  $('#file').onchange = e => { const f = [...e.target.files], t = target; e.target.value = ''; $('#picker').close(); guard(bring(f).then(i => place(t.path, i, t.many))); };
  $('#link-form').onsubmit = e => {
    e.preventDefault(); const v = $('#link').value.trim(); if (!v) return;
    if (Render.kindOf(v).type !== 'embed') { $('#link').setCustomValidity('Paste a YouTube, Vimeo or Sketchfab link.'); $('#link').reportValidity(); return; }
    $('#picker').close(); place(target.path, [{ src: v, caption: '' }], target.many);
  };
  $('#link').oninput = () => $('#link').setCustomValidity('');

  /* ---- dragging: reorder by the Move handle, or drop files from the computer ---- */
  let drag = null, mark = null;
  const unmark = () => { box.querySelectorAll('.drop-before,.drop-after,.drop-file').forEach(x => x.classList.remove('drop-before', 'drop-after', 'v', 'drop-file')); mark = null; };
  box.addEventListener('mousedown', e => { if (e.target.closest('[data-grip]')) { const w = where(e.target); w.it.draggable = true; } });
  addEventListener('mouseup', () => box.querySelectorAll('[draggable=true]').forEach(x => x.removeAttribute('draggable')));
  box.addEventListener('dragstart', e => { if (e.target.draggable && e.target.dataset && e.target.dataset.i && !e.target.matches('img,a')) { drag = where(e.target); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); setTimeout(() => drag && drag.it.classList.add('dragging')); } });
  addEventListener('dragover', e => {
    e.preventDefault(); unmark();
    if (drag) {
      let it = e.target.closest && e.target.closest('[data-i]');
      while (it && it.parentElement !== drag.it.parentElement) it = it.parentElement.closest('[data-i]');
      if (!it || it === drag.it) return;
      const r = it.getBoundingClientRect(), v = r.width > it.parentElement.clientWidth * .7;
      const after = v ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2;
      it.classList.add(after ? 'drop-after' : 'drop-before'); if (v) it.classList.add('v');
      mark = { i: +it.dataset.i, after };
    } else if (e.dataTransfer.types.includes('Files')) {
      const d = e.target.closest && (e.target.closest('[data-drop]') || e.target.closest('[data-files]')); if (d) d.classList.add('drop-file');
    }
  });
  addEventListener('drop', e => {
    e.preventDefault(); const m = mark, g = drag; drag = null; unmark();
    if (g) { g.it.classList.remove('dragging'); if (m) { let to = m.i + (m.after ? 1 : 0); if (g.i < to) to--; move(g.list, g.i, to); } return; }
    const files = [...e.dataTransfer.files]; if (!files.length || !e.target.closest) return;
    const one = e.target.closest('[data-drop]'), many = e.target.closest('[data-files]');
    if (one && !(many && files.length > 1)) { const p = one.dataset.drop; guard(bring(files.slice(0, 1)).then(i => place(p, i))); }
    else if (many) { const p = many.dataset.files; guard(bring(files).then(i => place(p, i, true))); }
  });
  addEventListener('dragend', () => { if (drag) { drag.it.classList.remove('dragging'); drag.it.removeAttribute('draggable'); } drag = null; unmark(); });

  /* ---- Framer copy, preview, publish ---- */
  $('#localize').onclick = () => guard((async () => {
    if (!confirm('Copy the images and videos that are still stored on Framer into your media folder? Please pause editing until it finishes.')) return;
    await save(); const b = $('#localize'); b.disabled = true;
    try {
      let j = await api('/api/localize', { method: 'POST' });
      while (j.running) { b.textContent = 'Copying ' + j.done + ' of ' + j.total; await new Promise(r => setTimeout(r, 700)); j = await api('/api/localize'); }
      const fresh = await api('/api/content'); C = fresh.content; stamp = fresh.stamp; undo = []; redo = [];
      say(j.failed ? j.failed + ' files could not be copied' : 'All files copied', para(j.failed ? 'Click the button again to retry the rest.' : 'Your site no longer depends on Framer for images and videos.'));
    } finally { b.disabled = false; draw(); }
  })());
  async function build() { await save(); if (dirty) throw new Error('Your last change is not saved yet.'); status('Building your site'); const r = await api('/api/build', { method: 'POST' }); status('All changes saved'); return r; }
  $('#preview').onclick = () => { const w = open('', '_blank'); guard(build().then(() => { const u = '/preview/' + (page === 'home' ? '' : page + '/'); if (w) w.location = u; else location.href = u; }, e => { if (w) w.close(); throw e; })); };
  $('#publish').onclick = () => guard(build().then(r => {
    const li = t => el('li', { textContent: t }), kids = [];
    if (r.missing.length) kids.push(para('Missing files: ' + r.missing.join(', ')));
    if (r.big.length) kids.push(para('GitHub does not accept files over 100 MB. Replace these with a YouTube or Vimeo link: ' + r.big.join(', ')));
    if (r.remote) kids.push(para(r.remote + ' images and videos still load from Framer. Copy them first, before you cancel Framer.'));
    if (!r.git) return say('Not connected to GitHub yet', ...kids, para('Your ' + r.pages + ' pages are fine. Follow "PUBLISH WITH GITHUB.txt" in your Website folder to set it up once.'));
    kids.push(el('ol', {}, li('Open GitHub Desktop.'), li('If it shows Pull origin, click that first. It brings in projects you added on the admin page.'), li('Type a few words in Summary, then click Commit to main.'), li('Click Push origin. Your site updates in a few minutes.')));
    say('Ready to publish', ...kids);
  }));

  // Used once at setup, and handy after adding videos by hand: makes missing stills.
  window.makeStills = async () => {
    const jobs = [];
    (function scan(o) { if (o && typeof o === 'object') { if (typeof o.src === 'string' && Render.kindOf(o.src).type === 'video' && !o.poster) jobs.push(o); Object.values(o).forEach(scan); } })(C);
    const found = await Promise.all(jobs.map(j => still(j.src)));
    change(() => jobs.forEach((j, i) => { if (found[i]) j.poster = found[i]; })); await save();
    return found;
  };

  api('/api/content').then(r => { C = r.content; stamp = r.stamp; page = decodeURIComponent(location.hash.slice(1)) || 'home'; draw(); status('All changes saved'); }, () => status('Could not load your site. Is the black editor window still open?', true));
}
