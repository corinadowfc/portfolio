/* The /admin form. The access key is only ever sent to api.github.com, and is kept in memory
   while this tab is open. GitHub decides whether the key may change the site. */
{
  const $ = s => document.querySelector(s), meta = n => $('meta[name=' + n + ']').content;
  const REPO = meta('repo'), BRANCH = meta('branch'), LIMIT = 40e6, VIDEO = /\.(mp4|webm|mov|m4v)$/i, IMAGE = /\.(png|jpe?g|jfif|webp|gif|svg|avif)$/i;
  let key = '', busy = false, touched = false;
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const val = id => $('#' + id).value.trim(), lines = id => val(id).split('\n').map(s => s.trim()).filter(Boolean);
  const msg = (t, bad) => { $('#msg').textContent = t; $('#msg').className = bad ? 'bad' : ''; };

  async function gh(path, body, method, raw) {
    let r;
    try {
      r = await fetch('https://api.github.com/repos/' + REPO + path, {
        method: method || (body ? 'POST' : 'GET'), cache: 'no-store', body: body && JSON.stringify(body),
        headers: { Authorization: 'Bearer ' + key, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
      });
    } catch (e) { throw new Error('Could not reach GitHub. Check your internet connection and try again.'); }
    if (r.ok) return raw ? r.text() : r.json();
    const why = r.status === 401 ? 'That access key is wrong or has expired.' : r.status === 403 || r.status === 404 ? 'That access key is not allowed to change this site. It needs Contents set to Read and write for this repository.'
      : r.status === 429 ? 'GitHub is busy. Wait a minute and try again.' : 'GitHub could not save this (error ' + r.status + '). Try again.';
    throw Object.assign(new Error(why), { status: r.status });
  }
  const blob = (content, encoding) => gh('/git/blobs', { content, encoding });

  $('#login').onsubmit = async e => {
    e.preventDefault(); const b = $('#login button'); b.disabled = true; key = $('#key').value.trim();
    $('#login-msg').textContent = 'Checking'; $('#login-msg').className = '';
    // Saving an unused scrap of text proves the key can really write to the site.
    try { await blob('login check', 'utf-8'); $('#login-msg').textContent = ''; $('#key').value = ''; $('#login').hidden = true; $('#project').hidden = false; $('#title').focus(); }
    catch (err) { key = ''; $('#login-msg').textContent = err.message; $('#login-msg').className = 'bad'; }
    b.disabled = false;
  };
  $('#logout').onclick = () => { touched = false; location.reload(); };
  addEventListener('beforeunload', e => { if (busy || touched) { e.preventDefault(); e.returnValue = ''; } });
  $('#project').addEventListener('input', () => { touched = true; });
  $('#year').value = new Date().getFullYear();

  /* ---- files ---- */
  function check(f) {
    if (/\.hei[cf]$/i.test(f.name)) throw new Error(f.name + ' is an iPhone HEIC photo. Save it as JPG first.');
    if (!VIDEO.test(f.name) && !IMAGE.test(f.name)) throw new Error(f.name + ' is not an image or video this site can show.');
    if (f.size > LIMIT && !(IMAGE.test(f.name))) throw new Error(f.name + ' is ' + Math.round(f.size / 1e6) + ' MB. The limit is 40 MB. Upload it to YouTube or Vimeo and paste the link instead.');
  }
  ['cover', 'hero', 'more'].forEach(id => { $('#' + id).onchange = () => {
    const files = [...$('#' + id).files], box = $('[data-for=' + id + ']');
    box.replaceChildren(...files.map(f => { const src = URL.createObjectURL(f); return VIDEO.test(f.name) ? el('video', { src, muted: true, preload: 'metadata' }) : el('img', { src, alt: f.name }); }));
    try { files.forEach(check); msg(''); } catch (e) { box.replaceChildren(el('p', { className: 'bad', textContent: e.message })); }
  }; });
  const canvas = (src, w, h, s) => { const c = el('canvas', { width: Math.round(w * s), height: Math.round(h * s) }); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/webp', .85)); };
  async function shrink(f) {
    const name = f.name.replace(/\.jfif$/i, '.jpg');
    if (!/\.(png|jpe?g|jfif|webp)$/i.test(f.name)) return { data: f, name };
    try {
      const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), s = Math.min(1, 2200 / Math.max(b.width, b.height));
      if (s === 1 && f.size < 6e5) return { data: f, name };
      const out = await canvas(b, b.width, b.height, s);
      return out && out.type === 'image/webp' && out.size < f.size ? { data: out, name: name.replace(/\.\w+$/, '.webp') } : { data: f, name };
    } catch (e) { throw new Error(f.name + ' could not be opened. Try saving it as JPG or PNG.'); }
  }
  const still = f => new Promise(done => {
    const v = el('video', { muted: true, playsInline: true, preload: 'auto' }), u = URL.createObjectURL(f), t = setTimeout(() => end(null), 12000);
    const end = r => { clearTimeout(t); URL.revokeObjectURL(u); done(r); };
    v.onloadeddata = () => { v.currentTime = Math.min(1.5, (v.duration || 2) / 3); };
    v.onseeked = () => canvas(v, v.videoWidth, v.videoHeight, Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight))).then(b => end(b && b.type === 'image/webp' ? b : null), () => end(null));
    v.onerror = () => end(null); v.src = u;
  });
  const b64 = data => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(new Error('A file could not be read. Choose it again.')); r.readAsDataURL(data); });

  /* ---- how it works ---- */
  let pid = 0;
  $('#add-point').onclick = () => {
    const n = ++pid, box = el('div', { className: 'point' }, el('label', { htmlFor: 'pt' + n, textContent: 'Name' }), el('input', { id: 'pt' + n, className: 'pt', placeholder: 'Instancing' }), el('label', { htmlFor: 'px' + n, textContent: 'What it does and why it matters' }), el('textarea', { id: 'px' + n, className: 'px', rows: 2 }));
    const x = el('button', { type: 'button', className: 'quiet', textContent: 'Remove' }); x.onclick = () => box.remove(); box.append(x); $('#points').append(box); $('#pt' + n).focus();
  };

  /* ---- saving ---- */
  const slugify = t => t.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'project';
  const readSite = async () => { const ref = await gh('/git/ref/heads/' + BRANCH), sha = ref.object.sha; return { sha, content: JSON.parse(await gh('/contents/content.json?ref=' + sha, null, 'GET', true)) }; };
  const free = (c, base) => { let s = base, n = 2; while (c.projects.some(p => p.slug === s)) s = base + '-' + n++; return s; };
  const link = u => { if (window.Render.kindOf(u).type !== 'embed') throw new Error('This is not a YouTube, Vimeo or Sketchfab link: ' + u); return { src: u, caption: '' }; };

  $('#project').onsubmit = async e => {
    e.preventDefault(); if (busy) return; busy = true; $('#submit').disabled = true;
    try {
      const cover = $('#cover').files[0], hero = $('#hero').files[0], more = [...$('#more').files];
      [cover, hero, ...more].filter(Boolean).forEach(check);
      const heroLink = val('hero-link') ? link(val('hero-link')) : null, moreLinks = lines('more-links').map(link);
      if (hero && heroLink) throw new Error('Choose either a file or a link for the main image or video, not both.');
      if (!hero && !heroLink) throw new Error('Add a main image or video, or paste a link.');
      if (!cover && !(hero && IMAGE.test(hero.name))) throw new Error('Add a thumbnail image for the home page.');
      msg('Getting ready');
      let site = await readSite(); const slug = free(site.content, slugify(val('title'))), folder = 'media/' + slug + '-' + Date.now().toString(36) + '/';
      const tree = [], names = new Set(), total = [cover, hero, ...more].filter(Boolean).length; let n = 0;
      const put = async (data, name) => {
        name = name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^[-.]+/, '') || 'file'; const dot = name.lastIndexOf('.'); let path = folder + name, i = 2;
        while (names.has(path)) path = folder + name.slice(0, dot) + '-' + i++ + name.slice(dot);
        names.add(path); tree.push({ path, mode: '100644', type: 'blob', sha: (await blob(await b64(data), 'base64')).sha }); return path;
      };
      const add = async f => {
        msg('Uploading ' + ++n + ' of ' + total + ': ' + f.name + '. Keep this page open.');
        if (VIDEO.test(f.name)) { const s = await still(f), it = { src: await put(f, f.name), caption: '' }; if (s) it.poster = await put(s, f.name.replace(/\.\w+$/, '-still.webp')); return it; }
        const x = await shrink(f); if (x.data.size > LIMIT) throw new Error(f.name + ' is too big. The limit is 40 MB.');
        return { src: await put(x.data, x.name), caption: '' };
      };
      const c = cover ? await add(cover) : null, h = hero ? await add(hero) : heroLink, items = [];
      for (const f of more) items.push(await add(f)); items.push(...moreLinks);
      const points = [...document.querySelectorAll('.point')].map(p => ({ title: p.querySelector('.pt').value.trim(), text: p.querySelector('.px').value.trim() })).filter(p => p.title || p.text);
      const blocks = []; if (points.length) blocks.push({ type: 'points', title: 'How it works', text: '', items: points });
      if (items.length) blocks.push({ type: 'media', title: val('more-title'), text: '', columns: items.length > 1 ? 2 : 1, items });
      const project = {
        slug, section: val('section'), hidden: val('visible') === 'no', size: val('size'), title: val('title'), kind: val('kind'), year: val('year'), client: val('client'), color: val('color'),
        cover: (c || h).src, summary: val('summary'), role: val('role'), did: lines('did').map(s => s.replace(/^[-*\u2022]\s*/, '')), tools: val('tools').split(',').map(s => s.trim()).filter(Boolean),
        credits: lines('credits').map(l => { const i = l.indexOf(':'); return i < 0 ? { role: '', name: l } : { role: l.slice(0, i).trim(), name: l.slice(i + 1).trim() }; }), hero: h, blocks
      };
      // If the site changed meanwhile, start again from its newest version so nothing is lost.
      let commit;
      for (let tries = 0; ; tries++) {
        msg('Saving to your site'); project.slug = free(site.content, slug);
        val('position') === 'first' ? site.content.projects.unshift(project) : site.content.projects.push(project);
        const json = await blob(JSON.stringify(site.content, null, 1), 'utf-8');
        const base = await gh('/git/commits/' + site.sha);
        const t = await gh('/git/trees', { base_tree: base.tree.sha, tree: tree.concat({ path: 'content.json', mode: '100644', type: 'blob', sha: json.sha }) });
        commit = await gh('/git/commits', { message: 'Add project: ' + project.title, tree: t.sha, parents: [site.sha] });
        try { await gh('/git/refs/heads/' + BRANCH, { sha: commit.sha, force: false }, 'PATCH'); break; }
        catch (err) { if ((err.status !== 422 && err.status !== 409) || tries >= 3) throw err; site = await readSite(); }
      }
      busy = false; touched = false; finish(project, commit.sha);
    } catch (err) { msg(err.message, true); }
    busy = false; $('#submit').disabled = false;
  };

  async function finish(p, sha) {
    $('#project').hidden = true; $('#done').hidden = false; scrollTo(0, 0);
    $('#done-title').textContent = p.title + ' was saved'; const d = $('#done-msg'), a = $('#done-link'); a.hidden = true;
    d.textContent = 'GitHub is updating your site. This usually takes a few minutes, and you can close this page.';
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 10000));
      const v = await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '', () => '');
      if (v.trim() === sha) { d.textContent = p.hidden ? 'Done. The project is hidden. To show it, use Show in the editor on your computer.' : 'Your project is live.'; if (!p.hidden) { a.href = '../work/' + p.slug + '/'; a.hidden = false; } return; }
    }
    d.textContent = 'This is taking longer than usual. If your project does not appear, open the Actions tab of your repository on GitHub to see why.';
  }
  $('#again').onclick = () => location.reload();
}
