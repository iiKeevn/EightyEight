(async function initComfort() {
  const srvType = document.getElementById('comfortType');
  const personsEl = document.getElementById('comfortPersons');
  const minusBtn = document.getElementById('comfortMinus');
  const plusBtn = document.getElementById('comfortPlus');
  const visaEl = document.getElementById('comfortVisa');
  const totalEl = document.getElementById('comfortTotal');
  const baseEl = document.getElementById('comfortBaseCost');
  const visaCostEl = document.getElementById('comfortVisaCost');
  const bookBtn = document.getElementById('comfortBookBtn');
  const boardInput = document.getElementById('welcomeBoardInput');
  const boardName = document.getElementById('welcomeBoardName');
  const tierPills = document.getElementById('comfortTierPills');
  const rateHintEl = document.getElementById('comfortRateHint');
  if (!srvType || !personsEl || !visaEl || !totalEl) return;

  let activeTier = 'comfort';
  let comfortData = {
    visaFeeUsd: 30,
    pricing: { singleUsd: 20, coupleUsd: 35, groupPerPersonUsd: 15, groupMinPersons: 3 },
    tiers: {
      comfort: { label: 'كمفورت (المسار السريع)', singleUsd: 20, coupleUsd: 35, groupPerPersonUsd: 15, groupMinPersons: 3 },
      vip: { label: 'مميزة VIP (صالة كبار الشخصيات)', singleUsd: 45, coupleUsd: 80, groupPerPersonUsd: 35, groupMinPersons: 3 }
    }
  };

  try {
    const res = await fetch('/api/comfort');
    comfortData = await res.json();
  } catch (_) {
    // Fallback to default pricing
  }

  window.EEUI?.enhanceSelect(srvType);

  const fmtMoney = (usd) => (window.EEI18N ? window.EEI18N.formatMoney(usd) : `$${usd}`);
  const tr = (txt) => (window.EEI18N ? window.EEI18N.t(txt) : txt);

  let prevTotalUsd = null;
  let prevBaseUsd = null;
  const priceTimers = new WeakMap();

  function animatePriceEl(el, targetUsd, prevUsd) {
    if (!el) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || prevUsd === null || prevUsd === targetUsd) {
      el.textContent = fmtMoney(targetUsd);
      return;
    }
    const existing = priceTimers.get(el);
    if (existing) cancelAnimationFrame(existing);
    el.classList.remove('price-rolling');
    void el.offsetWidth;
    el.classList.add('price-rolling');

    const start = performance.now();
    const duration = 260;
    function step(now) {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = Math.round(prevUsd + (targetUsd - prevUsd) * eased);
      el.textContent = fmtMoney(val);
      if (p < 1) {
        priceTimers.set(el, requestAnimationFrame(step));
      } else {
        el.textContent = fmtMoney(targetUsd);
        setTimeout(() => el.classList.remove('price-rolling'), 120);
      }
    }
    priceTimers.set(el, requestAnimationFrame(step));
  }

  function calculate() {
    const type = srvType.value;
    const persons = Math.min(20, Math.max(1, Number(personsEl.value) || 1));
    personsEl.value = persons;
    const needVisa = visaEl.checked && (type === 'arrival' || type === 'both');
    const visaRow = document.getElementById('comfortVisaRow');
    if (visaRow) {
      visaRow.style.display = type === 'departure' ? 'none' : 'flex';
    }

    const tierPricing = comfortData.tiers?.[activeTier] || comfortData.pricing || { singleUsd: 20, coupleUsd: 35, groupPerPersonUsd: 15, groupMinPersons: 3 };
    const p = tierPricing;
    if (rateHintEl) {
      rateHintEl.textContent = `${activeTier === 'vip' ? 'فئة مميزة VIP' : 'فئة كمفورت'} (فرد ${fmtMoney(p.singleUsd)} · فردين ${fmtMoney(p.coupleUsd)} · مجموعات ${fmtMoney(p.groupPerPersonUsd)}/فرد)`;
    }
    let baseOneWay = p.singleUsd;
    if (persons === 2) baseOneWay = p.coupleUsd;
    else if (persons >= (p.groupMinPersons || 3)) baseOneWay = persons * p.groupPerPersonUsd;

    const multiplier = type === 'both' ? 2 : 1;
    const baseCost = baseOneWay * multiplier;
    const visaCost = needVisa ? persons * comfortData.visaFeeUsd : 0;
    const total = baseCost + visaCost;

    animatePriceEl(totalEl, total, prevTotalUsd);
    animatePriceEl(baseEl, baseCost, prevBaseUsd);
    prevTotalUsd = total;
    prevBaseUsd = baseCost;

    if (visaCostEl) {
      const visaTxt = needVisa ? fmtMoney(visaCost) : tr('غير مضافة');
      if (visaCostEl.textContent !== visaTxt) {
        visaCostEl.textContent = visaTxt;
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          visaCostEl.classList.remove('price-rolling');
          void visaCostEl.offsetWidth;
          visaCostEl.classList.add('price-rolling');
          setTimeout(() => visaCostEl.classList.remove('price-rolling'), 280);
        }
      }
    }
    return { type, persons, needVisa, baseCost, visaCost, total };
  }

  if (minusBtn) {
    minusBtn.addEventListener('click', () => {
      personsEl.value = Math.max(1, (Number(personsEl.value) || 1) - 1);
      calculate();
    });
  }
  if (plusBtn) {
    plusBtn.addEventListener('click', () => {
      personsEl.value = Math.min(20, (Number(personsEl.value) || 1) + 1);
      calculate();
    });
  }

  if (tierPills) {
    tierPills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tier]');
      if (!btn) return;
      activeTier = btn.dataset.tier === 'vip' ? 'vip' : 'comfort';
      tierPills.querySelectorAll('[data-tier]').forEach((b) => b.classList.toggle('active', b === btn));
      calculate();
    });
  }

  srvType.addEventListener('change', calculate);
  personsEl.addEventListener('input', calculate);
  visaEl.addEventListener('change', calculate);

  document.addEventListener('ee:currency-change', calculate);
  document.addEventListener('ee:lang-change', () => {
    calculate();
    if (boardInput && boardName && !boardInput.value.trim()) {
      boardName.textContent = tr('اسمك الكريم هنا');
    }
  });

  // Welcome Board Simulator
  if (boardInput && boardName) {
    boardInput.addEventListener('input', () => {
      const val = boardInput.value.trim();
      boardName.textContent = val || tr('اسمك الكريم هنا');
    });
  }

  if (bookBtn) {
    bookBtn.addEventListener('click', () => {
      const state = calculate();
      const labels = {
        arrival: 'استقبال كمفورت (المطار)',
        departure: 'توديع كمفورت (المطار)',
        both: 'استقبال + توديع كمفورت (المطار)'
      };
      const serviceParam = state.type === 'arrival' ? 'reception' : (state.type === 'departure' ? 'farewell' : 'both');
      const guestName = boardInput?.value.trim() || '';
      const estFormatted = fmtMoney(state.total);
      const tierLabel = activeTier === 'vip' ? 'مميزة VIP' : 'كمفورت';
      const noteText = `خدمة المطار (${tierLabel}): ${labels[state.type]} | عدد الأفراد: ${state.persons} | الفيزا: ${state.needVisa ? 'نعم' : 'لا'} | التقدير: ${estFormatted}${guestName ? ` | الاسم على اللوحة: ${guestName}` : ''}`;
      const qp = new URLSearchParams({
        service: serviceParam,
        tier: activeTier,
        pax: String(state.persons),
        visa: state.needVisa ? '1' : '0',
        estimate: estFormatted,
        estimateUsd: String(state.total),
        notes: noteText
      });
      if (guestName) window.EETrip.setPrivate({ name: guestName });
      window.EETrip.go(qp);
    });
  }

  calculate();
})();
