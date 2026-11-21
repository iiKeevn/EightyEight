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
    el.style.transitionDelay = (i % 5) * 80 + 'ms';
    io.observe(el);
  });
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
