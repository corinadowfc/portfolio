/* Turns content.json into web pages. Used by both the editor (edit = true)
   and the finished site (edit = false), so what you edit is what you publish. */
(function (root) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^(https?:|mailto:|media\/)/i.test(u || '') ? u : '';

  function kindOf(src) {
    src = src || '';
    let m = src.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
    if (m) return { type: 'embed', site: 'youtube', id: m[1], url: 'https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1&rel=0', thumb: 'https://i.ytimg.com/vi/' + m[1] + '/maxresdefault.jpg' };
    m = src.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (m) return { type: 'embed', site: 'vimeo', url: 'https://player.vimeo.com/video/' + m[1] + '?autoplay=1', thumb: '' };
    if (/sketchfab\.com\//.test(src)) {
      m = src.match(/([0-9a-f]{32})/);
      if (m) return { type: 'embed', site: 'sketchfab', url: 'https://sketchfab.com/models/' + m[1] + '/embed?autostart=1', thumb: '' };
    }
    if (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(src)) return { type: 'video' };
    return { type: 'image' };
  }

  function make(content, opt) {
    const edit = !!opt.edit, base = opt.base || '';
    const url = s => { s = safeUrl(s); return /^media\//.test(s) ? base + s.split('/').map(encodeURIComponent).join('/') : s; };
    const sized = (s, w) => /framerusercontent\.com\/images\/.*\.(jpg|png)$/.test(s) ? s + '?scale-down-to=' + w : url(s);
    const linkify = s => esc(s).replace(/https?:\/\/[^\s<]+/g, u => '<a href="' + u + '">' + u.replace(/^https?:\/\/(www\.)?/, '').replace(/^([^/]+)\/.*$/, '$1') + '</a>');
    const get = path => path.split('.').reduce((o, k) => o == null ? o : o[k], content);

    // Editable text. Empty text is left out of the finished site.
    function t(tag, path, cls, hint) {
      const v = get(path) || '';
      if (!edit && !v) return '';
      const a = (cls ? ' class="' + cls + '"' : '') + (edit ? ' data-e="' + path + '" contenteditable="true" spellcheck="true" data-hint="' + esc(hint || 'Type here') + '"' : '');
      return '<' + tag + a + '>' + (edit ? esc(v) : linkify(v)) + '</' + tag + '>';
    }
    const list = (path, extra) => edit ? ' data-list="' + path + '"' + (extra || '') : '';
    const item = i => edit ? ' data-i="' + i + '"' : '';
    const btn = (act, label, attrs) => '<button type="button" data-act="' + act + '" ' + (attrs || '') + '>' + label + '</button>';
    const tools = inner => edit ? '<div class="ed-tools" contenteditable="false">' + inner + '</div>' : '';
    const moveTools = '<button type="button" class="ed-grip" data-grip title="Drag to move">Move</button>' + btn('prev', '&larr;', 'title="Move earlier" aria-label="Move earlier"') + btn('next', '&rarr;', 'title="Move later" aria-label="Move later"');
    const add = (what, path, label) => edit ? '<button type="button" class="ed-add" data-act="add" data-what="' + what + '" data-path="' + path + '">+ ' + label + '</button>' : '';

    const pageHref = p => base + (p === 'home' ? (base || './') : p + '/').replace(base, '');
    const projHref = p => base + 'work/' + p.slug + '/';

    function media(src, o) {
      o = o || {};
      const k = kindOf(src), alt = esc(o.alt || '');
      if (!src) return edit ? '<div class="empty">Drop an image or video here</div>' : '';
      if (k.type === 'video')
        return '<video src="' + esc(url(src)) + '" ' + (o.poster ? 'poster="' + esc(sized(o.poster, 1024)) + '" ' : '') + 'muted loop playsinline preload="' + (o.poster ? 'none' : 'metadata') + '" data-auto' + (o.cover ? '' : ' controls') + ' aria-label="' + alt + '"></video>';
      if (k.type === 'embed') {
        const th = o.poster ? sized(o.poster, 2048) : k.thumb;
        return '<div class="embed"><button type="button" class="play" data-embed="' + esc(k.url) + '" aria-label="Play ' + (alt || 'video') + '">' +
          (th ? '<img src="' + esc(th) + '" alt="" loading="lazy">' : '') + '<span>' + (k.site === 'sketchfab' ? 'Open 3D model' : 'Play video') + '</span></button></div>';
      }
      const img = '<img src="' + esc(sized(src, o.w || 2048)) + '" alt="' + alt + '"' + (o.eager ? '' : ' loading="lazy"') + '>';
      return img;
    }

    function header(active) {
      const a = (id, label) => '<a href="' + pageHref(id) + '" data-page="' + id + '"' + (active === id ? ' aria-current="page"' : '') + '>' + label + '</a>';
      return '<header class="top"><a class="logo" href="' + pageHref('home') + '" data-page="home"><img src="' + esc(url(content.site.logo)) + '" alt="' + esc(content.site.name) + ', home" width="219" height="166"></a><nav>' +
        a('home', 'Work') + (edit || content.projects.some(p => p.section === 'architecture' && !p.hidden) ? a('architecture', 'Architecture') : '') + a('about', 'About') + a('contact', 'Contact') + '</nav></header>';
    }
    function footer() {
      const s = content.site;
      return '<footer class="foot"><a class="mail" href="mailto:' + esc(s.email) + '">' + esc(s.email) + '</a><div>' +
        (s.linkedin ? '<a href="' + esc(safeUrl(s.linkedin)) + '">LinkedIn</a>' : '') + (s.instagram ? '<a href="' + esc(safeUrl(s.instagram)) + '">Instagram</a>' : '') + '</div>' + t('p', 'site.footer') + '</footer>';
    }

    function grid(section) {
      const cards = content.projects.map((p, i) => {
        if (p.section !== section || (p.hidden && !edit)) return '';
        const path = 'projects.' + i, tag = edit ? 'div' : 'a';
        return '<li class="card ' + esc(p.size) + (p.hidden ? ' is-hidden' : '') + '"' + item(i) + '>' +
          tools(moveTools + btn('open', 'Open page') + btn('size', 'Size: ' + esc(p.size)) + btn('replace', 'Replace image', 'data-target="' + path + '.cover"') + btn('hide', p.hidden ? 'Show' : 'Hide') + btn('del', 'Delete')) +
          '<' + tag + (edit ? '' : ' href="' + projHref(p) + '"') + ' class="cardlink"><div class="thumb"' + (edit ? ' data-drop="' + path + '.cover"' : '') + '>' +
          media(p.cover, { cover: true, eager: i < 3, w: p.size === 'large' ? 2048 : 1024, poster: p.coverPoster }) + '</div>' +
          t('h2', path + '.title', '', 'Project title') + '<p class="sub">' + t('span', path + '.kind', '', 'Type of work') + t('span', path + '.year', '', 'Year') + '</p></' + tag + '></li>';
      }).join('');
      return '<ul class="grid"' + list('projects') + '>' + cards + '</ul>' + (edit ? '<p class="pad">' + '<button type="button" class="ed-add" data-act="add" data-what="project" data-section="' + section + '">+ Add project</button></p>' : '');
    }

    const home = () => t('h1', 'site.intro', 'intro') + grid('work');
    const architecture = () => t('h1', 'site.archIntro', 'intro') + grid('architecture');

    function mediaItem(path, it, i, o) {
      const k = kindOf(it.src);
      return '<figure' + item(i) + '>' + tools(moveTools + btn('replace', 'Replace', 'data-target="' + path + '.' + i + '.src"') + (k.type === 'image' ? '' : btn('replace', 'Set still image', 'data-target="' + path + '.' + i + '.poster" data-only="image"')) + btn('del', 'Delete')) +
        '<div class="media"' + (edit ? ' data-drop="' + path + '.' + i + '.src"' : '') + '>' + media(it.src, { alt: it.caption || o.alt, poster: it.poster }) + '</div>' + t('figcaption', path + '.' + i + '.caption', '', 'Caption (optional)') + '</figure>';
    }

    function project(p) {
      const i = content.projects.indexOf(p), path = 'projects.' + i;
      const sibs = content.projects.filter(x => x.section === p.section && !x.hidden), n = sibs.indexOf(p);
      const next = sibs.length > 1 ? sibs[(n + 1) % sibs.length] : null;
      const lum = c => { const m = /^#(..)(..)(..)$/.exec(c || ''); if (!m) return 0; const v = m.slice(1).map(h => { h = parseInt(h, 16) / 255; return h <= .03928 ? h / 12.92 : Math.pow((h + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
      const phone = p.hero && p.hero.phone && p.hero.phone.src ? p.hero.phone : null;
      const color = /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#14301c';
      const fact = (label, inner) => inner ? '<div><dt>' + label + '</dt>' + inner + '</div>' : '';
      const did = (p.did || []).map((_, j) => '<li' + item(j) + '>' + tools(moveTools + btn('del', 'Delete')) + t('span', path + '.did.' + j, '', 'Something you did on this project') + '</li>').join('');
      const toolsList = (p.tools || []).map((_, j) => '<li' + item(j) + '>' + t('span', path + '.tools.' + j, '', 'Tool') + (edit ? '<button type="button" class="ed-x" data-act="del" aria-label="Delete tool" contenteditable="false">&times;</button>' : '') + '</li>').join('');
      const credits = (p.credits || []).map((_, j) => '<li' + item(j) + '>' + tools(moveTools + btn('del', 'Delete')) + t('span', path + '.credits.' + j + '.role', 'who', 'Role') + t('span', path + '.credits.' + j + '.name', '', 'Name') + '</li>').join('');
      const pointList = bp => '<ol class="points"' + list(bp + '.items') + '>' + (get(bp + '.items') || []).map((_, x) => '<li' + item(x) + '>' + tools(moveTools + btn('del', 'Delete')) +
        t('h3', bp + '.items.' + x + '.title', '', 'What it is called') + t('p', bp + '.items.' + x + '.text', '', 'What it does and why it matters') + '</li>').join('') + '</ol>' + add('point', bp + '.items', 'Add a point');
      const blocks = (p.blocks || []).map((b, j) => {
        const bp = path + '.blocks.' + j;
        const cols = Math.min(4, Math.max(1, +b.columns || 1));
        return '<section class="block"' + item(j) + '>' + tools(moveTools + (b.type === 'media' ? btn('cols', 'Columns: ' + cols) : '') + btn('del', 'Delete section')) +
          t('h2', bp + '.title', '', 'Section title') + t('p', bp + '.text', 'btext', b.type === 'text' ? 'Write something' : 'Text (optional)') +
          (b.type === 'media' ? '<div class="media-grid c' + cols + '"' + list(bp + '.items', ' data-files="' + bp + '.items"') + '>' + (b.items || []).map((it, x) => mediaItem(bp + '.items', it, x, { alt: p.title })).join('') + '</div>' + add('media', bp + '.items', 'Add images or videos') : b.type === 'points' ? pointList(bp) : '') + '</section>';
      }).join('');
      return '<article style="--c:' + color + ';--on:' + (lum(color) > .3 ? '#0f1a12' : '#fff') + '">' +
        (edit ? '<div class="ed-note"><b>Notes to yourself (never published)</b>' + t('p', path + '.notes', '', 'Reminders, things to add') + '<label>Page color <input type="color" id="ed-color" data-color="' + path + '.color" value="' + color + '"></label></div>' : '') +
        '<div class="phead">' + t('h1', path + '.title', '', 'Project title') + '<dl class="facts">' +
        fact('Client', t('dd', path + '.client', '', 'Client')) + fact('Type', t('dd', path + '.kind', '', 'Type of work')) + fact('Year', t('dd', path + '.year', '', 'Year')) + '</dl></div>' +
        '<figure class="hero' + (phone ? ' has-phone' : '') + '">' + tools(btn('replace', 'Replace', 'data-target="' + path + '.hero.src"') + (p.hero ? btn('replace', phone ? 'Replace phone version' : 'Add phone version', 'data-target="' + path + '.hero.phone.src"') : '') + (p.hero && kindOf(p.hero.src).type !== 'image' ? btn('replace', 'Set still image', 'data-target="' + path + '.hero.poster" data-only="image"') : '')) +
        '<div class="media"' + (edit ? ' data-drop="' + path + '.hero.src"' : '') + '>' + (p.hero ? media(p.hero.src, { alt: p.title, poster: p.hero.poster, eager: true }) : media('')) + '</div>' +
        // Optional second version of the main video, shown on phones instead of the wide one.
        (phone ? '<div class="media phone">' + media(phone.src, { alt: p.title, poster: phone.poster, eager: true }) + '</div>' : '') + '</figure>' +
        '<div class="breakdown"><section class="what"><h2>What it is</h2>' + t('p', path + '.summary', '', 'Describe the project in two or three sentences') + '</section>' +
        '<section class="did"><h2>What I did</h2>' + t('p', path + '.role', 'role', 'Your role, for example: 3D animator') + '<ul' + list(path + '.did') + '>' + did + '</ul>' + add('did', path + '.did', 'Add a point') + '</section></div>' +
        '<div class="blocks"' + list(path + '.blocks') + '>' + blocks + '</div>' +
        (edit ? '<p class="pad">' + add('blockmedia', path + '.blocks', 'Add image or video section') + ' ' + add('blockpoints', path + '.blocks', 'Add how it works section') + ' ' + add('blocktext', path + '.blocks', 'Add text section') + '</p>' : '') +
        '<div class="ends">' + (toolsList || edit ? '<section><h2>Tools</h2><ul class="tools"' + list(path + '.tools') + '>' + toolsList + '</ul>' + add('tool', path + '.tools', 'Add tool') + '</section>' : '') +
        (credits || edit ? '<section><h2>Credits</h2><ul class="credits"' + list(path + '.credits') + '>' + credits + '</ul>' + add('credit', path + '.credits', 'Add credit') + '</section>' : '') + '</div>' +
        (next && next !== p ? '<a class="next" href="' + projHref(next) + '" data-page="work/' + esc(next.slug) + '"><span>Next project</span><b>' + esc(next.title) + '</b></a>' : '') + '</article>';
    }

    function about() {
      const a = content.about;
      return '<div class="about"><figure>' + tools(btn('replace', 'Replace photo', 'data-target="about.photo"')) + '<div class="media"' + (edit ? ' data-drop="about.photo"' : '') + '>' + media(a.photo, { alt: a.title, eager: true }) + '</div></figure><div>' + t('h1', 'about.title') +
        '<div' + list('about.paragraphs') + '>' + a.paragraphs.map((_, i) => '<div class="para"' + item(i) + '>' + tools(moveTools + btn('del', 'Delete')) + t('p', 'about.paragraphs.' + i) + '</div>').join('') + '</div>' + add('did', 'about.paragraphs', 'Add paragraph') + '</div></div>' +
        '<section class="clients">' + t('h2', 'about.clientsTitle') + '<ul' + list('about.clients') + '>' + a.clients.map((c, i) => '<li' + item(i) + '>' + tools(moveTools + btn('replace', 'Replace logo', 'data-target="about.clients.' + i + '.logo"') + btn('link', 'Link') + btn('del', 'Delete')) +
          (edit ? '<div data-drop="about.clients.' + i + '.logo">' : c.url ? '<a href="' + esc(safeUrl(c.url)) + '">' : '<div>') + (c.logo ? '<img src="' + esc(url(c.logo)) + '" alt="' + esc(c.name) + '" loading="lazy">' : '<div class="empty">Drop a logo here</div>') + (edit || !c.url ? '</div>' : '</a>') + (edit ? t('small', 'about.clients.' + i + '.name', '', 'Client name') : '') + '</li>').join('') + '</ul>' + add('client', 'about.clients', 'Add client') + '</section>';
    }
    function contact() {
      const s = content.site, f = (l, k) => edit ? '<li><b>' + l + '</b> ' + t('span', 'site.' + k) + '</li>' : '';
      return '<div class="contact">' + t('h1', 'contact.title') + t('p', 'contact.text') + '<a class="big" href="mailto:' + esc(s.email) + '">' + esc(s.email) + '</a><p class="soc">' + (s.linkedin ? '<a href="' + esc(safeUrl(s.linkedin)) + '">LinkedIn</a>' : '') + (s.instagram ? '<a href="' + esc(safeUrl(s.instagram)) + '">Instagram</a>' : '') + '</p>' +
        (edit ? '<ul class="ed-note"><li><b>These update everywhere on the site</b></li>' + f('Email', 'email') + f('LinkedIn link', 'linkedin') + f('Instagram link', 'instagram') + f('Google description', 'description') + '</ul>' : '') + '</div>';
    }

    function body(page) {
      const p = page.indexOf('work/') === 0 ? content.projects.find(x => x.slug === page.slice(5)) : null;
      const main = p ? project(p) : page === 'architecture' ? architecture() : page === 'about' ? about() : page === 'contact' ? contact() : home();
      const active = p ? (p.section === 'architecture' ? 'architecture' : 'home') : page;
      return header(active) + '<main>' + main + '</main>' + footer();
    }
    function html(page) {
      const s = content.site, p = page.indexOf('work/') === 0 ? content.projects.find(x => x.slug === page.slice(5)) : null;
      const title = p ? p.title + ', ' + s.name : page === 'home' ? s.name : page[0].toUpperCase() + page.slice(1) + ', ' + s.name;
      const desc = p ? p.summary : s.description, img = p ? p.cover : (content.projects.find(x => !x.hidden) || {}).cover;
      const abs = /^https:/.test(img || '') ? sized(img, 1024) : 'https://www.cid-3d.com/' + (img || '');
      return '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title><meta name="description" content="' + esc(desc) + '"><meta property="og:title" content="' + esc(title) + '"><meta property="og:description" content="' + esc(desc) + '"><meta property="og:image" content="' + esc(abs) + '"><link rel="icon" href="' + esc(url(s.favicon)) + '"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@75..125,400..800&display=swap"><link rel="stylesheet" href="' + base + 'site.css"></head><body>' + body(page) + '<script src="' + base + 'site.js"></script></body></html>';
    }
    return { body, html };
  }
  const api = { make, kindOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Render = api;
})(typeof window !== 'undefined' ? window : this);
