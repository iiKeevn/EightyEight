// Applies the admin-edited site profile (contact roster, company social accounts, WhatsApp
// number, Google rating) to the home page. Until an admin saves a profile the static HTML is
// left exactly as written, so nothing flashes or changes.
(function () {
  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const digits = (v) => String(v || '').replace(/\D/g, '');
  const httpsOnly = (v) => (/^https:\/\/[^\s"'<>]+$/i.test(String(v || '')) ? String(v) : '');
  const avatarSrc = (v) => (/^\/assets\/[\w./-]+\.(?:jpe?g|png|webp)(?:\?v=\d+)?$/i.test(String(v || '')) ? v : httpsOnly(v));
  const fmtPhone = (d) => (d ? `00 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}`.trim() : '');

  const ICON = {
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.13.96.36 1.9.7 2.8a2 2 0 0 1-.45 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.45c.9.34 1.84.57 2.8.7A2 2 0 0 1 22 16.9z"></path>',
    whatsapp: '<path d="M12 2.5A9.5 9.5 0 0 0 3.8 16.7L2.5 21.5l4.9-1.3A9.5 9.5 0 1 0 12 2.5z"></path><path d="M8.7 8.2c.2-.5.4-.5.7-.5h.6c.2 0 .4 0 .6.5s.7 1.7.7 1.8c.1.1.1.3 0 .5l-.4.6c-.1.2-.3.4-.1.7.2.3.8 1.3 1.8 2.1 1.2 1 2.1 1.3 2.4 1.4.3.1.5.1.6-.1l.8-1c.2-.2.4-.2.6-.1l1.8.9c.2.1.4.2.4.3 0 .2 0 .8-.3 1.5"></path>',
    snapchat: '<path d="M12 3c-3 0-4.9 2.1-4.9 4.8 0 .9.06 1.7.06 2.3 0 .4-.7.5-1.3.4-.4-.1-.9.1-.9.5 0 .6 1 .8 1.7 1.1.5.2.6.5.4.9-.5 1.1-1.6 2.4-3.1 2.7-.4.1-.5.5-.2.8.6.5 1.8.7 2.5.8.2.4.3 1 .6 1.1.6.2 1.5-.3 2.6-.3 1 0 1.5 1 3.5 1s2.5-1 3.5-1c1.1 0 2 .5 2.6.3.3-.1.4-.7.6-1.1.7-.1 1.9-.3 2.5-.8.3-.3.2-.7-.2-.8-1.5-.3-2.6-1.6-3.1-2.7-.2-.4-.1-.7.4-.9.7-.3 1.7-.5 1.7-1.1 0-.4-.5-.6-.9-.5-.6.1-1.3 0-1.3-.4 0-.6.06-1.4.06-2.3C16.9 5.1 15 3 12 3z"></path>',
    tiktok: '<path d="M14.5 3v10.6a3.6 3.6 0 1 1-3.1-3.57"></path><path d="M14.5 3c.4 2.9 2.2 4.6 5 4.8v3a8.3 8.3 0 0 1-5-1.7"></path>',
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"></rect><circle cx="12" cy="12" r="4"></circle><circle cx="17.5" cy="6.5" r=".6"></circle>',
    x: '<path d="M4 4l11.7 16H20L8.3 4H4z"></path><path d="M4 20l6.8-7.4M13.2 11.4L20 4"></path>',
    facebook: '<path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V9H7v3h2v9h3v-9h2.5l.5-3h-3V6.8c0-.5.3-.8.8-.8H15z"></path>',
    youtube: '<rect x="2.5" y="5.5" width="19" height="13" rx="3.5"></rect><path d="M10 9.5v5l4.5-2.5z"></path>',
    email: '<rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="m22 6-10 7L2 6"></path>',
    linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"></rect><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"></path>',
    telegram: '<path d="M21 4 3 11l5 2 2 6 3-4 5 4z"></path><path d="m8 13 9-6"></path>',
    threads: '<path d="M17 8.5C16 5.5 13 5 11.5 5 8 5 6 7.5 6 12s2 7 5.5 7c3 0 4.5-1.7 4.5-3.7 0-2.6-2.5-3.3-4.5-3.3-1.5 0-2.3.7-2.3 1.6 0 1 .9 1.6 2 1.6 2 0 3.3-1.5 3.3-4.2"></path>',
    pinterest: '<circle cx="12" cy="12" r="9"></circle><path d="M11 8c2.5-1 5 .5 4.5 3-.4 2-2 3-3.5 2.5M10.5 11 9 18"></path>',
    maps: '<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle>',
    website: '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"></path>',
    custom: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"></path><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"></path>'
  };
  const svg = (k) => `<svg viewBox="0 0 24 24">${ICON[k] || ICON.custom}</svg>`;
  const LINK_LABEL = {
    phone: 'اتصال', whatsapp: 'واتساب', email: 'البريد', snapchat: 'سناب شات', tiktok: 'تيك توك', instagram: 'إنستغرام', x: 'X', facebook: 'فيسبوك',
    youtube: 'يوتيوب', linkedin: 'لينكدإن', telegram: 'تيليجرام', threads: 'ثريدز', pinterest: 'بنترست', maps: 'الموقع', website: 'الموقع الإلكتروني', custom: 'رابط'
  };
  const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
  // One configured platform → { href, label, icon, external }, or null when the value is unusable.
  function resolve(x) {
    if (!x || x.visible === false) return null;
    const type = ICON[x.type] ? x.type : 'custom';
    const label = String(x.label || '').trim() || LINK_LABEL[type] || 'رابط';
    const v = String(x.value || '');
    if (type === 'phone') { const d = digits(v); return d ? { href: `tel:+${d}`, label, icon: 'phone', external: false } : null; }
    if (type === 'whatsapp') { const d = digits(v); return d ? { href: `https://wa.me/${d}`, label, icon: 'whatsapp', external: true } : null; }
    if (type === 'email') return EMAIL_RE.test(v) ? { href: `mailto:${v}`, label, icon: 'email', external: false } : null;
    const u = httpsOnly(v);
    return u ? { href: u, label, icon: type, external: true } : null;
  }

  function personCard(m) {
    const phone = digits(m.phone);
    const links = (m.links || []).map(resolve).filter(Boolean)
      .map((l) => `<a class="p-btn" href="${esc(l.href)}"${l.external ? ' target="_blank" rel="noopener"' : ''}><span class="ic">${svg(l.icon)}</span>${esc(l.label)}</a>`).join('');
    const av = avatarSrc(m.avatar);
    return `
      <div class="person-card reveal ticks"><span class="tk" aria-hidden="true"></span>
        <span class="person-avatar">${av ? `<img src="${esc(av)}" alt="${esc(m.name)}" loading="lazy">` : `<span class="sp-initial">${esc(String(m.name || '').replace(/^م\.\s*/, '').charAt(0))}</span>`}</span>
        <h3 class="person-name">${esc(m.name)}</h3>
        ${m.role ? `<div class="sp-role">${esc(m.role)}</div>` : ''}
        ${phone ? `<div class="person-num en" dir="ltr">${esc(fmtPhone(phone))}</div>` : ''}
        <div class="person-links">${links}</div>
      </div>`;
  }

  function reveal(nodes) {
    if (!('IntersectionObserver' in window)) { nodes.forEach((n) => n.classList.add('visible')); return; }
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
    }), { threshold: 0.12 });
    nodes.forEach((n, i) => { n.style.transitionDelay = `${(i % 6) * 60}ms`; io.observe(n); });
  }

  function apply(p) {
    const contact = document.getElementById('contact');
    const grid = contact?.querySelector('.team-grid');
    if (grid) {
      const roster = (p.roster || []).filter((m) => m.visible !== false && m.name);
      grid.innerHTML = roster.map(personCard).join('');
      reveal([...grid.querySelectorAll('.reveal')]);
      if (p.rosterTitle) { const t = contact.querySelector('.sec-title'); if (t) t.textContent = p.rosterTitle; }
      const lead = contact.querySelector('.sec-lead');
      if (lead) { lead.textContent = p.rosterLead || ''; lead.hidden = !p.rosterLead; }
    }

    const mapBar = document.querySelector('.map-bar');
    if (mapBar) {
      const maps = httpsOnly(p.mapsUrl);
      if (maps) mapBar.href = maps;
      const rate = mapBar.querySelector('.rate');
      const rating = String(p.reviews?.rating || '').replace(/[^\d.]/g, '');
      if (rate && rating) {
        const last = rate.lastChild;
        const text = ` ${rating} · ${digits(p.reviews?.count) || 0} Google Reviews`;
        if (last && last.nodeType === 3) last.textContent = text; else rate.appendChild(document.createTextNode(text));
      }
      mapBar.hidden = !maps && !rating;
    }

    const fab = document.querySelector('.fab-wa');
    const wa = digits(p.fabWhatsapp);
    if (fab) { if (wa) fab.href = `https://wa.me/${wa}`; else fab.hidden = true; }

    const foot = document.querySelector('footer');
    if (foot && p.showFooterSocial !== false) {
      const items = (p.platforms || []).map(resolve).filter(Boolean)
        .map((l) => `<a href="${esc(l.href)}"${l.external ? ' target="_blank" rel="noopener"' : ''} aria-label="${esc(l.label)}" title="${esc(l.label)}">${svg(l.icon)}</a>`);
      if (items.length) {
        const row = document.createElement('div');
        row.className = 'foot-social';
        row.innerHTML = items.join('');
        foot.querySelector('.foot-links')?.after(row);
      }
    }
  }

  const style = document.createElement('style');
  style.textContent = `
    .foot-social{display:flex;justify-content:center;gap:10px;margin:14px 0 4px;flex-wrap:wrap}
    .foot-social a{width:38px;height:38px;display:grid;place-items:center;border-radius:50%;border:1px solid rgba(238,188,69,.3);color:var(--ice,#eebc45);transition:background .2s,transform .2s}
    .foot-social a:hover{background:rgba(238,188,69,.12);transform:translateY(-2px)}
    .foot-social svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    .person-avatar .sp-initial{display:grid;place-items:center;width:100%;height:100%;font-size:34px;font-weight:800;color:var(--ice,#eebc45)}
    .sp-role{font-size:13px;opacity:.75;margin:-4px 0 6px}`;
  document.head.appendChild(style);

  fetch('/api/site-profile', { headers: { Accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((p) => { if (p && p.customized) apply(p); })
    .catch(() => {});
})();
