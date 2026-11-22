// Hero entrance choreography
requestAnimationFrame(() => document.body.classList.add('loaded'));

// Hide the ghost watermark once the real photo is visible
const hpImg = document.getElementById('heroImg');
if (hpImg) {
  const hp = () => document.body.classList.add('hasphoto');
  if (hpImg.complete && hpImg.naturalWidth) {
    hp();
  } else {
    hpImg.addEventListener('load', hp);
  }
}

// Header glass on scroll
const topbar = document.getElementById('topbar');
if (topbar) {
  addEventListener('scroll', () => {
    topbar.classList.toggle('scrolled', scrollY > 40);
  }, { passive: true });
}

// Staggered fade-in on view
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.reveal').forEach((el, i) => {
    el.style.transitionDelay = (i % 6) * 60 + 'ms';
    io.observe(el);
  });

  // Hero & Stat Count-Up Animation
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const statEls = document.querySelectorAll('.kpi-val, .hero-stat strong, [data-count]');
    if (statEls.length) {
      const statIo = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          statIo.unobserve(el);
          const raw = (el.dataset.count || el.textContent || '').trim();
          const m = raw.match(/^([^0-9]*)(\d+)(.*)$/);
          if (!m || raw.includes('/')) return;
          const [, prefix, numStr, suffix] = m;
          const target = Number(numStr);
          if (!target || target <= 1) return;
          const start = performance.now();
          const dur = 820;
          const step = (now) => {
            const p = Math.min(1, (now - start) / dur);
            const eased = 1 - Math.pow(1 - p, 3);
            el.textContent = `${prefix}${Math.round(target * eased)}${suffix}`;
            if (p < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      }, { threshold: 0.35 });
      statEls.forEach((el) => statIo.observe(el));
    }
  }
} else {
  document.querySelectorAll('.reveal').forEach((el) => el.classList.add('visible'));
}

// Light parallax (hero) — disabled for reduced motion
const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!rm && matchMedia('(min-width: 961px)').matches) {
  const media = document.querySelector('.hero-media');
  const ghost = document.getElementById('ghost88');
  const inner = document.getElementById('heroInner');
  let ticking = false;

  const update = () => {
    const y = scrollY;
    const vh = innerHeight;
    if (y < vh * 1.2) {
      if (media) media.style.transform = `translate3d(0,${y * 0.14}px,0)`;
      if (ghost) ghost.style.transform = `translate3d(0,${y * 0.07}px,0)`;
      if (inner) {
        inner.style.transform = `translate3d(0,${y * -0.06}px,0)`;

      }
    }
    ticking = false;
  };

  addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(update);
      ticking = true;
    }
  }, { passive: true });
}
