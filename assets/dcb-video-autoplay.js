// DCB video autoplay guard.
// Browsers sometimes skip `autoplay` on first load (slow buffering, tab
// restored in background, iOS Low Power Mode). Background videos marked
// autoplay+muted are decorative, so keep nudging them to play: when ready,
// when scrolled into view, when the tab becomes visible, and on the first
// user interaction. Pauses offscreen videos to save battery/data.
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const videos = () => document.querySelectorAll('video[autoplay]');

  const tryPlay = (v) => {
    if (!v.paused || v.closest('[hidden]')) return;
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  };

  const io =
    'IntersectionObserver' in window
      ? new IntersectionObserver((entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting) tryPlay(e.target);
            else if (!e.target.paused) e.target.pause();
          });
        }, { threshold: 0.05 })
      : null;

  const bind = (v) => {
    if (v.dataset.dcbAutoplay) return;
    v.dataset.dcbAutoplay = '1';
    if (v.preload === 'none' || v.preload === 'metadata') v.preload = 'auto';
    ['loadedmetadata', 'canplay'].forEach((ev) => v.addEventListener(ev, () => tryPlay(v)));
    // Reveal over the poster only once the video shows real picture:
    // many clips open on black frames, which would look like a dead hero.
    const probe = document.createElement('canvas');
    probe.width = 16;
    probe.height = 9;
    const ctx = probe.getContext('2d', { willReadFrequently: true });
    const hasPicture = () => {
      try {
        ctx.drawImage(v, 0, 0, 16, 9);
        const d = ctx.getImageData(0, 0, 16, 9).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
        return sum / (d.length / 4) / 3 > 28;
      } catch (e) {
        return v.currentTime > 2; // cross-origin source: fall back to time
      }
    };
    const reveal = () => {
      if (v.currentTime > 0.1 && hasPicture()) {
        v.classList.add('is-playing');
        v.removeEventListener('timeupdate', reveal);
      }
    };
    v.addEventListener('timeupdate', reveal);
    if (io) io.observe(v);
    tryPlay(v);
  };

  const init = () => videos().forEach(bind);

  const kick = () => videos().forEach(tryPlay);
  ['touchstart', 'pointerdown', 'scroll', 'keydown'].forEach((ev) =>
    window.addEventListener(ev, kick, { once: true, passive: true })
  );
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') kick();
  });

  // Sections re-rendered by the theme (or theme editor) bring new videos.
  let queued = false;
  const queueInit = () => {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; init(); }, 250);
  };
  new MutationObserver(queueInit).observe(document.documentElement, { childList: true, subtree: true });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  window.addEventListener('load', kick);
})();
