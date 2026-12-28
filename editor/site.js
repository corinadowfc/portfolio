/* Small behaviours for the finished site: play videos on screen, open embeds, enlarge images. */
{
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seen = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting && !still) e.target.play().catch(() => {}); else e.target.pause();
  }), { threshold: .35 });
  document.querySelectorAll('video[data-auto]').forEach(v => seen.observe(v));

  document.querySelectorAll('.media-grid .media>img').forEach(i => {
    i.classList.add('zoom'); i.tabIndex = 0; i.setAttribute('role', 'button');
  });
  const zoom = img => {
    const d = document.createElement('dialog'), big = document.createElement('img');
    d.className = 'lightbox'; big.src = img.src; big.alt = img.alt; d.append(big);
    d.onclick = () => d.close(); d.onclose = () => { d.remove(); img.focus(); };
    document.body.append(d); d.showModal();
  };
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('img.zoom')) zoom(e.target); });
  document.addEventListener('click', e => {
    const p = e.target.closest('[data-embed]');
    if (p) {
      const f = document.createElement('iframe');
      f.src = p.dataset.embed; f.title = p.getAttribute('aria-label'); f.allow = 'autoplay; fullscreen; xr-spatial-tracking'; f.allowFullscreen = true;
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      p.replaceWith(f);
    } else if (e.target.matches('img.zoom')) zoom(e.target);
  });
}
