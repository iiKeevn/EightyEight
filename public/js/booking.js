(async function initBooking() {
  const form = document.getElementById('bookingForm');
  const serviceEl = document.getElementById('bookService');
  const servicePills = document.getElementById('servicePills');
  const contactEl = document.getElementById('bookContact');
  const contactPills = document.getElementById('contactPills');
  const carEl = document.getElementById('bookCar');
  const nameEl = document.getElementById('bookName');
  const phoneEl = document.getElementById('bookPhone');
  const pickupEl = document.getElementById('bookPickup');
  const returnEl = document.getElementById('bookReturn');
  const paxEl = document.getElementById('bookPassengers');
  const luggageEl = document.getElementById('bookLuggage');
  const addressEl = document.getElementById('bookAddress');
  const flightTicketEl = document.getElementById('bookFlightTicket');
  const notesEl = document.getElementById('bookNotes');
  const copyBtn = document.getElementById('copyBookingBtn');

  // Live summary elements
  const sumService = document.getElementById('summaryService');
  const sumCar = document.getElementById('summaryCar');
  const sumDates = document.getElementById('summaryDates');
  const sumDays = document.getElementById('summaryDays');
  const sumRouteRow = document.getElementById('summaryRouteRow');
  const sumRoute = document.getElementById('summaryRoute');
  const sumContact = document.getElementById('summaryContact');
  if (!form) return;

  const tierWrap = document.getElementById('bookAirportTierWrap');
  const tierPills = document.getElementById('bookAirportTierPills');
  const visaCheck = document.getElementById('bookVisaCheck');
  let activeAirportTier = 'comfort';
  let comfortCfg = {
    visaFeeUsd: 30,
    tiers: {
      comfort: { singleUsd: 20, coupleUsd: 35, groupPerPersonUsd: 15, groupMinPersons: 3 },
      vip: { singleUsd: 45, coupleUsd: 80, groupPerPersonUsd: 35, groupMinPersons: 3 }
    }
  };
  let activeRouteText = '';
  const tr = value => window.EEI18N.t(value);
  const carLabels = new Map();
  const carRates = new Map();
  const carObjects = new Map();
  let fleetList = [];
  let extraCars = [];
  let activeRentalOption = 'chauffeur';
  let appliedCoupon = null;
  let customerWalletUsd = 0;

  const extraCarsList = document.getElementById('extraCarsList');
  const addExtraCarBtn = document.getElementById('addExtraCarBtn');
  const rentalModeWrap = document.getElementById('rentalModeWrap');
  const rentalModePills = document.getElementById('rentalModePills');
  const rentalTermsNotice = document.getElementById('rentalTermsNotice');
  const couponInput = document.getElementById('bookCouponCode');
  const applyCouponBtn = document.getElementById('applyCouponBtn');
  const couponFeedback = document.getElementById('couponFeedback');
  const walletUseWrap = document.getElementById('walletUseWrap');
  const useWalletCheck = document.getElementById('useWalletCheck');
  const walletBalanceLabel = document.getElementById('walletBalanceLabel');

  let pricingRules = { weeklyDiscountPct: 12, weekendMultiplierPct: 0, selfDriveDiscountPct: 20 };

  // Load fleet cars + comfort tiers + dynamic pricing rules independently for standalone /booking
  try {
    const [fRes, cRes, pRes] = await Promise.all([fetch('/api/fleet'), fetch('/api/comfort'), fetch('/api/pricing-rules')]);
    const fleetData = await fRes.json().catch(() => ({}));
    const cData = await cRes.json().catch(() => ({}));
    const pData = await pRes.json().catch(() => ({}));
    if (cData && (cData.tiers || cData.pricing)) comfortCfg = cData;
    if (pData?.rules) pricingRules = { ...pricingRules, ...pData.rules };
    fleetList = fleetData.cars || [];
    if (carEl && carEl.options.length <= 1) {
      fleetList.forEach((car) => {
        const opt = document.createElement('option');
        opt.value = car.name;
        carLabels.set(car.name, car.categoryLabel);
        const rate = Number(car.dailyRateUsd) || 0;
        carRates.set(car.name, rate);
        carObjects.set(car.name, car);
        const rateStr = rate > 0 ? ` · ${window.EEI18N ? window.EEI18N.formatMoney(rate) : `$${rate}`}/اليوم` : '';
        opt.textContent = `${tr(car.name)} — ${tr(car.categoryLabel)}${rateStr}`;
        carEl.appendChild(opt);
      });
    }
  } catch (_) {}

  function renderExtraCars() {
    if (!extraCarsList) return;
    extraCarsList.innerHTML = '';
    extraCars.forEach((val, idx) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;align-items:center;';
      const sel = document.createElement('select');
      sel.className = 'ee-input';
      sel.style.flex = '1';
      const defOpt = document.createElement('option');
      defOpt.value = '';
      defOpt.textContent = 'اختر سيارة إضافية...';
      sel.appendChild(defOpt);
      fleetList.forEach((car) => {
        const opt = document.createElement('option');
        opt.value = car.name;
        const rate = Number(car.dailyRateUsd) || 0;
        opt.textContent = `${tr(car.name)}${rate > 0 ? ` ($${rate}/يوم)` : ''}`;
        if (car.name === val) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', () => {
        extraCars[idx] = sel.value;
        updateSummary();
      });
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn-copy';
      del.style.cssText = 'min-height:40px;padding:0 12px;width:auto;color:#f87171;border-color:rgba(248,113,113,.3);';
      del.textContent = 'إزالة';
      del.addEventListener('click', () => {
        extraCars.splice(idx, 1);
        renderExtraCars();
        updateSummary();
      });
      row.append(sel, del);
      extraCarsList.appendChild(row);
    });
  }

  addExtraCarBtn?.addEventListener('click', () => {
    extraCars.push(fleetList[0]?.name || '');
    renderExtraCars();
    updateSummary();
  });

  rentalModePills?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rental-mode]');
    if (!btn) return;
    activeRentalOption = btn.dataset.rentalMode === 'self_drive' ? 'self_drive' : 'chauffeur';
    setActivePill(rentalModePills, 'data-rental-mode', activeRentalOption);
    updateSummary();
  });

  useWalletCheck?.addEventListener('change', updateSummary);

  applyCouponBtn?.addEventListener('click', async () => {
    const code = String(couponInput?.value || '').trim().toUpperCase();
    if (!code) {
      appliedCoupon = null;
      if (couponFeedback) { couponFeedback.style.display = 'none'; }
      updateSummary();
      return;
    }
    const subtotal = calcSubtotalUsd();
    applyCouponBtn.disabled = true;
    try {
      const r = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotalUsd: subtotal })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.valid) {
        appliedCoupon = null;
        if (couponFeedback) {
          couponFeedback.style.display = 'block';
          couponFeedback.style.color = '#f87171';
          couponFeedback.textContent = d.error || 'كود الخصم غير صالح أو منتهي الصلاحية.';
        }
      } else {
        appliedCoupon = { code: d.code, type: d.type, value: d.value, discountUsd: d.discountUsd };
        if (couponFeedback) {
          couponFeedback.style.display = 'block';
          couponFeedback.style.color = '#34d399';
          couponFeedback.textContent = `تم تطبيق الكوبون ${d.code} — خصم ${d.type === 'percent' ? d.value + '%' : '$' + d.value}`;
        }
      }
      updateSummary();
    } finally {
      applyCouponBtn.disabled = false;
    }
  });

  window.EEUI?.enhanceSelect(carEl, { searchable: true, searchPlaceholder: 'ابحث عن سيارة من الأسطول...' });
  const pickupPicker = window.EEUI?.enhanceDateInput(pickupEl);
  const returnPicker = window.EEUI?.enhanceDateInput(returnEl);

  const SERVICE_MAP = {
    car: 'تأجير سيارة بالسائق',
    reception: 'استقبال كمفورت (المطار)',
    farewell: 'توديع كمفورت (المطار)',
    both: 'باقة سيارة + خدمة كمفورت'
  };

  function setActivePill(container, attr, value) {
    if (!container) return;
    container.querySelectorAll(`[${attr}]`).forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute(attr) === value);
    });
  }

  function validateDates() {
    const returnField = returnEl?.closest('.field');
    if (!returnField) return true;
    if (pickupEl?.value && returnEl?.value && returnEl.value < pickupEl.value) {
      returnField.classList.add('has-error');
      return false;
    }
    returnField.classList.remove('has-error');
    return true;
  }

  function calcDays() {
    if (!pickupEl?.value || !returnEl?.value || !validateDates()) return null;
    const d1 = new Date(pickupEl.value);
    const d2 = new Date(returnEl.value);
    const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
    return diff >= 0 ? Math.max(1, diff) : null;
  }

  function fmtDateShort(iso) {
    const date = new Date(iso + 'T00:00:00');
    return Number.isNaN(date.valueOf()) ? iso : new Intl.DateTimeFormat(window.EEI18N.getLang(), { dateStyle: 'medium', calendar: 'gregory' }).format(date);
  }

  function calcSubtotalUsd() {
    const srvVal = serviceEl?.value || '';
    const hasAirport = srvVal.includes('كمفورت') || srvVal.includes('المطار') || srvVal.includes('باقة');
    const days = calcDays() || 1;
    const pax = Math.max(1, Number(paxEl?.value) || 1);
    const mainCarObj = carObjects.get(carEl?.value || '');
    let mainRate = (activeRentalOption === 'self_drive' && mainCarObj?.selfDriveRateUsd)
      ? Number(mainCarObj.selfDriveRateUsd)
      : (carRates.get(carEl?.value || '') || 0);
    if (activeRentalOption === 'self_drive' && !mainCarObj?.selfDriveRateUsd && mainRate > 0 && pricingRules.selfDriveDiscountPct > 0) {
      mainRate = Math.round(mainRate * (1 - pricingRules.selfDriveDiscountPct / 100));
    }
    let carSubtotal = mainRate > 0 && (srvVal.includes('سيارة') || srvVal.includes('باقة')) ? mainRate * days : 0;
    if (srvVal.includes('سيارة') || srvVal.includes('باقة')) {
      extraCars.filter(Boolean).forEach((cn) => {
        const r = carRates.get(cn) || 0;
        if (r > 0) carSubtotal += r * days;
      });
    }
    if (carSubtotal > 0 && days >= 7 && Number(pricingRules.weeklyDiscountPct) > 0) {
      carSubtotal = carSubtotal * (1 - Number(pricingRules.weeklyDiscountPct) / 100);
    }
    if (carSubtotal > 0 && pickupEl?.value && Number(pricingRules.weekendMultiplierPct) > 0) {
      const dow = new Date(pickupEl.value).getDay();
      if (dow === 5 || dow === 6) {
        carSubtotal = carSubtotal * (1 + Number(pricingRules.weekendMultiplierPct) / 100);
      }
    }
    let totalUsd = carSubtotal;
    if (hasAirport) {
      const tp = comfortCfg.tiers?.[activeAirportTier] || comfortCfg.pricing || { singleUsd: 20, coupleUsd: 35, groupPerPersonUsd: 15, groupMinPersons: 3 };
      let airBase = tp.singleUsd;
      if (pax === 2) airBase = tp.coupleUsd;
      else if (pax >= (tp.groupMinPersons || 3)) airBase = pax * tp.groupPerPersonUsd;
      totalUsd += airBase;
      if (visaCheck?.checked && !srvVal.includes('توديع')) {
        totalUsd += pax * (Number(comfortCfg.visaFeeUsd) || 30);
      }
    }
    return Math.round(totalUsd * 100) / 100;
  }

  function updateSummary() {
    if (sumService && serviceEl) sumService.textContent = tr(serviceEl.value);
    const activeExtras = extraCars.filter(Boolean);
    if (sumCar && carEl) {
      const mainTxt = tr(carEl.value || 'تُحدد لاحقاً');
      sumCar.textContent = activeExtras.length ? `${mainTxt} (+${activeExtras.length})` : mainTxt;
    }

    const mainCarObj = carObjects.get(carEl?.value || '');
    const allowsSpecial = mainCarObj && (mainCarObj.rentalMode === 'self_drive_allowed' || mainCarObj.rentalMode === 'rental_special');
    if (rentalModeWrap) {
      rentalModeWrap.hidden = !allowsSpecial;
      if (!allowsSpecial) activeRentalOption = 'chauffeur';
      if (allowsSpecial && rentalTermsNotice) {
        const parts = [];
        if (mainCarObj.depositUsd) parts.push(`التأمين المسترد: $${mainCarObj.depositUsd}`);
        if (mainCarObj.dailyKmLimit) parts.push(`الحد اليومي: ${mainCarObj.dailyKmLimit} كم`);
        if (mainCarObj.minDays > 1) parts.push(`الحد الأدنى: ${mainCarObj.minDays} أيام`);
        if (mainCarObj.rentalTerms) parts.push(mainCarObj.rentalTerms);
        rentalTermsNotice.textContent = parts.join(' · ') || 'استئجار خاص بضوابط التشغيل المعتمدة.';
      }
    }

    if (sumDates) {
      if (pickupEl?.value && returnEl?.value) {
        sumDates.textContent = `${fmtDateShort(pickupEl.value)}${window.EETrip.text(' ← ',' → ')}${fmtDateShort(returnEl.value)}`;
      } else if (pickupEl?.value) {
        sumDates.textContent = `${window.EETrip.text('من','From')} ${fmtDateShort(pickupEl.value)}`;
      } else {
        sumDates.textContent = tr('تُحدد عند التواصل');
      }
    }

    if (sumDays) {
      const days = calcDays();
      sumDays.textContent = days ? `${days} ${window.EETrip.text(days === 1 ? 'يوم' : days <= 10 ? 'أيام' : 'يوماً', days === 1 ? 'day' : 'days')}` : '—';
    }

    if (sumRouteRow && sumRoute) {
      if (activeRouteText) {
        sumRouteRow.style.display = 'flex';
        sumRoute.textContent = activeRouteText;
      } else {
        sumRouteRow.style.display = 'none';
      }
    }

    if (sumContact && contactEl) {
      const contactLabels = {
        '201142009426': 'م. محمد حسن',
        '201272501246': 'م. مصطفى ربيع'
      };
      sumContact.textContent = tr(contactLabels[contactEl.value] || 'م. محمد حسن');
    }

    const srvVal = serviceEl?.value || '';
    const hasAirport = srvVal.includes('كمفورت') || srvVal.includes('المطار') || srvVal.includes('باقة');
    if (tierWrap) tierWrap.hidden = !hasAirport;

    const subtotalUsd = calcSubtotalUsd();
    let discountUsd = 0;
    if (appliedCoupon && subtotalUsd > 0) {
      discountUsd = appliedCoupon.type === 'percent'
        ? Math.round((subtotalUsd * (appliedCoupon.value / 100)) * 100) / 100
        : Math.min(subtotalUsd, appliedCoupon.value);
    }
    const afterCoupon = Math.max(0, subtotalUsd - discountUsd);
    const walletUsed = (useWalletCheck?.checked && customerWalletUsd > 0 && afterCoupon > 0)
      ? Math.min(customerWalletUsd, afterCoupon)
      : 0;
    const totalUsd = Math.max(0, Math.round((afterCoupon - walletUsed) * 100) / 100);

    const discRow = document.getElementById('summaryDiscountRow');
    const discEl = document.getElementById('summaryDiscount');
    if (discRow && discEl) {
      if (discountUsd > 0) {
        discRow.style.display = 'flex';
        discEl.textContent = `-$${discountUsd} (${appliedCoupon.code})`;
      } else {
        discRow.style.display = 'none';
      }
    }
    const walRow = document.getElementById('summaryWalletRow');
    const walEl = document.getElementById('summaryWallet');
    if (walRow && walEl) {
      if (walletUsed > 0) {
        walRow.style.display = 'flex';
        walEl.textContent = `-$${walletUsed}`;
      } else {
        walRow.style.display = 'none';
      }
    }

    const estEl = document.getElementById('summaryEstimate');
    const estRow = document.getElementById('summaryEstimateRow');
    if (estEl && estRow && subtotalUsd > 0) {
      const nextTxt = window.EEI18N ? window.EEI18N.formatMoney(totalUsd) : `$${totalUsd}`;
      if (estEl.textContent !== nextTxt) {
        estEl.classList.remove('ee-price-flash');
        void estEl.offsetWidth;
        estEl.classList.add('ee-price-flash');
      }
      estEl.dataset.usd = String(subtotalUsd);
      estEl.dataset.finalUsd = String(totalUsd);
      estEl.textContent = nextTxt;
      estRow.style.display = 'flex';
    } else if (estRow && (!estEl?.dataset.usd || estEl.dataset.usd === '0')) {
      estRow.style.display = 'none';
    }

    const extrasEl = document.getElementById('summaryTripExtras');
    if (extrasEl) {
      extrasEl.innerHTML = '';
      const pax = paxEl?.value?.trim();
      const lug = luggageEl?.value?.trim();
      const addr = addressEl?.value?.trim();
      const flt = flightTicketEl?.value?.trim();
      const rows = [];
      if (pax) rows.push([tr('عدد الأشخاص / الشنط'), `${pax} / ${lug || '0'}`]);
      if (addr) rows.push([tr('عنوان السكن'), addr]);
      if (flt) rows.push([tr('تذكرة الطيران'), flt]);
      rows.forEach(([label, val]) => {
        const row = document.createElement('div');
        row.className = 'summary-row';
        const span = document.createElement('span');
        span.textContent = label;
        const strong = document.createElement('strong');
        strong.textContent = val;
        row.appendChild(span);
        row.appendChild(strong);
        extrasEl.appendChild(row);
      });
    }
  }

  function readFullPhone() {
    if (!phoneEl || !phoneEl.value.trim()) return '';
    return window.EEUI?.getFullPhone ? window.EEUI.getFullPhone(phoneEl) : phoneEl.value.trim();
  }

  let activePackage;
  function buildWhatsAppMessage() {
    const clientName = nameEl?.value.trim() || 'عميل جديد';
    const clientPhone = readFullPhone();
    const service = serviceEl?.value || 'تأجير سيارة بالسائق';
    const car = carEl?.value || 'تُحدد لاحقاً';
    const hasAirport = service.includes('كمفورت') || service.includes('المطار') || service.includes('باقة');
    const tierTxt = hasAirport ? (activeAirportTier === 'vip' ? 'مميزة VIP (صالة كبار الشخصيات)' : 'كمفورت (المسار السريع)') : '';
    const pickup = pickupEl?.value ? fmtDateShort(pickupEl.value) : 'غير محدد';
    const ret = returnEl?.value ? fmtDateShort(returnEl.value) : 'غير محدد';
    const days = calcDays();
    const pax = paxEl?.value?.trim();
    const lug = luggageEl?.value?.trim();
    const addr = addressEl?.value?.trim();
    const flt = flightTicketEl?.value?.trim();
    const notes = notesEl?.value.trim() || 'لا توجد';

    const lines = [
      'السلام عليكم ورحمة الله وبركاته،',
      'أرغب في تأكيد حجز عبر موقع EIGHTY EIGHT:',
      `• الاسم: ${clientName}`
    ];
    if (clientPhone) lines.push(`• رقم الجوال: ${clientPhone}`);
    lines.push(`• نوع الخدمة: ${service}`);
    if (tierTxt) lines.push(`• فئة خدمة المطار: ${tierTxt}${visaCheck?.checked && !service.includes('توديع') ? ' + استخراج الفيزا' : ''}`);
    lines.push(`• السيارة المطلوبة: ${car}`);
    if (extraCars.filter(Boolean).length) lines.push(`• سيارات إضافية: ${extraCars.filter(Boolean).join(' + ')}`);
    if (activeRentalOption === 'self_drive') lines.push('• آلية الاستئجار: بدون سائق (آلية خاصة)');
    if (appliedCoupon) lines.push(`• كود الخصم: ${appliedCoupon.code}`);
    if (useWalletCheck?.checked && customerWalletUsd > 0) lines.push(`• استخدام رصيد المحفظة: نعم`);
    if (pax) lines.push(`• عدد الأشخاص: ${pax}`);
    if (lug !== undefined && lug !== '') lines.push(`• عدد الشنط: ${lug}`);
    if (addr) lines.push(`• عنوان موقع السكن: ${addr}`);
    if (flt) lines.push(`• تذكرة الطيران / الرحلة: ${flt}`);
    if (activeRouteText) lines.push(`• المسار المقترح: ${activeRouteText}`);
    lines.push(`• تاريخ الاستلام / الوصول: ${pickup}`);
    lines.push(`• تاريخ التسليم / المغادرة: ${ret}${days ? ` (${days} يوم)` : ''}`);
    lines.push(`• تفاصيل إضافية: ${notes}`);
    const packageLabels = { airport: 'المطار إلى الفندق', family: 'كمفورت وسيارة عائلية', day: 'سيارة بسائق ليوم كامل' };
    if (Object.hasOwn(packageLabels, activePackage)) lines.push(`• الباقة: ${packageLabels[activePackage]}`);
    return lines.join('\n');
  }

  if (servicePills && serviceEl) {
    servicePills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-service]');
      if (!btn) return;
      serviceEl.value = btn.dataset.service;
      setActivePill(servicePills, 'data-service', serviceEl.value);
      updateSummary();
    });
  }

  if (contactPills && contactEl) {
    contactPills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-contact]');
      if (!btn) return;
      contactEl.value = btn.dataset.contact;
      setActivePill(contactPills, 'data-contact', contactEl.value);
      updateSummary();
    });
  }

  if (tierPills) {
    tierPills.addEventListener('click', (e) => {
      const b = e.target.closest('[data-airport-tier]');
      if (!b) return;
      activeAirportTier = b.dataset.airportTier === 'vip' ? 'vip' : 'comfort';
      tierPills.querySelectorAll('[data-airport-tier]').forEach((x) => x.classList.toggle('active', x === b));
      updateSummary();
    });
  }
  visaCheck?.addEventListener('change', updateSummary);

  [nameEl, phoneEl, carEl, pickupEl, returnEl, paxEl, luggageEl, addressEl, flightTicketEl, notesEl].forEach((el) => {
    if (!el) return;
    el.addEventListener('change', updateSummary);
    el.addEventListener('input', updateSummary);
  });

  document.querySelectorAll('[data-step-target][data-step-delta]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.stepTarget);
      if (!target) return;
      const min = Number.isFinite(Number(target.min)) && target.min !== '' ? Number(target.min) : 0;
      const max = Number.isFinite(Number(target.max)) && target.max !== '' ? Number(target.max) : 99;
      const cur = Number(target.value) || 0;
      const next = Math.max(min, Math.min(max, cur + Number(btn.dataset.stepDelta)));
      target.value = String(next);
      target.dispatchEvent(new Event('input', { bubbles: true }));
      target.dispatchEvent(new Event('change', { bubbles: true }));
    });
  });

  if (nameEl) {
    nameEl.addEventListener('input', () => {
      const f = nameEl.closest('.field');
      if (f && nameEl.value.trim()) f.classList.remove('has-error');
    });
  }

  function applyUrlParams() {
    const params = window.EETrip ? window.EETrip.bookingParams() : new URLSearchParams(window.location.search);
    const service = params.get('service');
    const car = params.get('car');
    const name = params.get('name');
    const pickup = params.get('arr') || params.get('pickup');
    const ret = params.get('dep') || params.get('return');
    const flight = params.get('flight');
    const pnr = params.get('pnr');
    const route = params.get('route');
    const from = params.get('from');
    const to = params.get('to');
    const dist = params.get('dist');
    const country = params.get('country');
    const pax = params.get('pax');
    const visa = params.get('visa');
    const notes = params.get('notes');
    activePackage = params.get('package');
    if (activePackage) {
      const packages = document.querySelector('.booking-packages');
      for (const link of packages.querySelectorAll('a[href]')) {
        if (new URL(link.href).searchParams.get('package') !== activePackage) continue;
        link.setAttribute('aria-current', 'true');
        packages.open = true;
      }
    }
    const details = document.getElementById('summaryTripExtras');
    if (details) details.innerHTML = '';
    const t = window.EETrip.text;
    const packageNames = {
      airport: t('المطار إلى الفندق','Airport to hotel','Aéroport vers hôtel'),
      family: t('كمفورت وسيارة عائلية','Comfort and family car','Confort et voiture familiale'),
      day: t('سيارة بسائق ليوم كامل','Full-day chauffeur','Chauffeur à la journée')
    };

    function resolveEstimateUsd() {
      const directUsd = Number(params.get('estimateUsd'));
      if (Number.isFinite(directUsd) && directUsd > 0) return directUsd;
      const rawEst = String(params.get('estimate') || '').trim();
      if (rawEst) {
        const m = rawEst.match(/^([A-Z]{3}|\$|€|£)\s*([\d.,]+)$/i) || rawEst.match(/^([\d.,]+)\s*([A-Z]{3}|\$|€|£)$/i);
        if (m) {
          const token = (/[A-Z$€£]/i.test(m[1]) ? m[1] : m[2]).toUpperCase();
          const num = Number((/[A-Z$€£]/i.test(m[1]) ? m[2] : m[1]).replace(/,/g, ''));
          if (Number.isFinite(num) && num > 0) {
            const currencies = window.EEI18N?.CURRENCIES || {};
            const found = Object.values(currencies).find(
              (c) => c.code === token || (c.symbol && c.symbol.trim().toUpperCase() === token)
            );
            const rate = found?.rate || (token === 'SAR' ? 3.75 : token === 'AED' ? 3.67 : token === 'EGP' ? 49.5 : token === 'KWD' ? 0.31 : token === 'EUR' ? 0.92 : token === 'GBP' ? 0.79 : 1);
            return Math.round(num / rate);
          }
        }
      }
      if (pax) {
        const pCount = Math.max(1, Number(pax) || 1);
        const baseOneWay = pCount === 1 ? 20 : pCount === 2 ? 35 : pCount * 15;
        const mult = service === 'both' ? 1 : 1;
        const vCost = visa === '1' ? pCount * 30 : 0;
        return baseOneWay * mult + vCost;
      }
      return null;
    }

    const estimateUsd = resolveEstimateUsd();
    const formattedEstimate = estimateUsd
      ? (window.EEI18N ? window.EEI18N.formatMoney(estimateUsd) : `$${estimateUsd}`)
      : params.get('estimate');

    window.EETrip.currentBooking = () => {
      const plan = Object.fromEntries(params);
      Object.assign(plan, {
        service: Object.keys(SERVICE_MAP).find(key => SERVICE_MAP[key] === serviceEl.value) || 'car',
        car: carEl.value, arr: pickupEl.value, dep: returnEl.value
      });
      if (estimateUsd) {
        plan.estimateUsd = String(estimateUsd);
        plan.estimate = window.EEI18N ? window.EEI18N.formatMoney(estimateUsd) : `$${estimateUsd}`;
      }
      delete plan.pickup;
      delete plan.return;
      return plan;
    };
    const rows = [
      [t('الباقة','Package','Forfait'), Object.hasOwn(packageNames, activePackage) ? packageNames[activePackage] : '', false],
      [t('الرحلة', 'Flight', 'Vol'), flight, false],
      [t('المسافرون', 'Travelers', 'Voyageurs'), pax, false],
      [t('الفيزا', 'Visa', 'Visa'), visa === null ? '' : visa === '1' ? t('مضافة', 'Included', 'Incluse') : t('غير مضافة', 'Not included', 'Non incluse'), false],
      [t('التقدير', 'Estimate', 'Estimation'), formattedEstimate, true]
    ];
    for (const [label, value, isEstimate] of rows.filter(([, value]) => value)) {
      const row = document.createElement('div');
      row.className = 'summary-row';
      const title = document.createElement('span');
      const content = document.createElement('strong');
      title.textContent = label;
      content.textContent = value;
      if (isEstimate && estimateUsd) {
        content.id = 'summaryEstimate';
        content.dataset.usd = String(estimateUsd);
        content.dir = 'ltr';
      }
      row.append(title, content);
      details.append(row);
    }

    if (service && serviceEl) {
      const mapped = SERVICE_MAP[service] || service;
      serviceEl.value = mapped;
      setActivePill(servicePills, 'data-service', mapped);
      if ((service === 'reception' || service === 'farewell') && contactEl) {
        contactEl.value = '201142009426';
        setActivePill(contactPills, 'data-contact', '201142009426');
      }
    }

    if (name && nameEl) nameEl.value = name;
    if (pickup && pickupEl) {
      if (pickupPicker) pickupPicker.setValue(pickup);
      else pickupEl.value = pickup;
    }
    if (ret && returnEl) {
      if (returnPicker) returnPicker.setValue(ret);
      else returnEl.value = ret;
    }

    if (route) {
      activeRouteText = route;
    } else if (from && to) {
      activeRouteText = `${from} ← ${to}${dist ? ` (${dist})` : ''}`;
    }

    const autoNotes = [];
    if (notes) autoNotes.push(notes);
    if (country) autoNotes.push(`قادم من: ${country}`);
    if (flight) autoNotes.push(`رحلة طيران: ${flight}`);
    if (pnr) autoNotes.push(`رقم الحجز PNR: ${pnr}`);
    if (pax) autoNotes.push(`عدد الأفراد: ${pax}${visa === '1' ? ' (شامل الفيزا)' : ''}`);
    if (route && !notes?.includes(route)) autoNotes.push(`المسار: ${route}`);
    else if (from && to && !notes) autoNotes.push(`المسار: من ${from} إلى ${to}${dist ? ` — ${dist}` : ''}`);

    if (autoNotes.length && notesEl && !notesEl.value.trim()) {
      notesEl.value = autoNotes.join(' | ');
    }

    if (car && carEl) {
      const matchedOpt = Array.from(carEl.options).find((o) => o.value === car || o.value.includes(car));
      if (matchedOpt) {
        carEl.value = matchedOpt.value;
        window.EEUI?.refreshSelect(carEl);
      }
    }
    updateSummary();
  }

  const phoneError = document.getElementById('bookPhoneError');
  function normalizedPhone(raw) {
    return raw.trim().replace(/[٠-٩۰-۹]/g, digit => '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10)
      .replace(/[\s().-]/g, '');
  }

  function validatePhone() {
    const raw = readFullPhone();
    const compact = normalizedPhone(raw);
    const valid = !raw || /^\+?\d{7,15}$/.test(compact);
    phoneEl?.setAttribute('aria-invalid', String(!valid));
    if (phoneError) {
      phoneError.hidden = valid;
      phoneError.textContent = window.EETrip?.text('أدخل رقم جوال صحيحاً مع رمز الدولة.', 'Enter a valid phone number with country code.', 'Saisissez un numéro valide avec son indicatif.');
    }
    return valid;
  }
  phoneEl?.addEventListener('input', () => {
    if (phoneEl.getAttribute('aria-invalid') === 'true') validatePhone();
  });

  function validateBooking() {
    const nameField = nameEl?.closest('.field');
    if (nameEl && !nameEl.value.trim()) {
      nameField?.classList.add('has-error');
      nameEl.focus();
      return false;
    }
    if (!validatePhone()) {
      phoneEl.focus();
      return false;
    }
    if (!validateDates()) {
      window.EEUI?.showToast('تاريخ المغادرة يجب أن يكون بعد تاريخ الوصول');
      return false;
    }
    return true;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateBooking()) return;
    const waNumber = contactEl?.value || '201142009426';
    const message = buildWhatsAppMessage();
    const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener');
  });

  const online = document.getElementById('onlineBooking');
  const submitOnline = document.getElementById('requestBooking');
  const orderStatus = document.getElementById('bookingStatus');
  const trackingId = new URLSearchParams(location.search).get('request');
  const t = window.EETrip.text;
  let requestId = null;

  function showOrderStatus(order) {
    const tracking = new URL('/booking', location.origin);
    tracking.searchParams.set('request', order.id);
    const state = order.status === 'confirmed'
      ? t('مؤكد من الفريق', 'Confirmed by the team', 'Confirmée par l’équipe')
      : t('بانتظار رد الفريق', 'Awaiting team review', 'En attente de l’équipe');
    const drvSteps = [
      ['assigned', 'تم التكليف'],
      ['on_the_way', 'في الطريق'],
      ['arrived', 'وصل السائق'],
      ['in_progress', 'الرحلة جارية'],
      ['completed', 'مكتملة']
    ];
    const curStep = Math.max(0, drvSteps.findIndex(([k]) => k === (order.driverStatus || 'assigned')));
    const pct = Math.round((curStep / (drvSteps.length - 1)) * 100);

    orderStatus.innerHTML = `
      <div style="display:grid;gap:10px;text-align:start;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
          <strong>${state} <span dir="ltr" style="opacity:.8;">#${String(order.id).slice(0, 8)}</span></strong>
          <a href="${tracking.href}" style="color:#eebc45;">${t('رابط المتابعة', 'Tracking link')}</a>
        </div>
        ${order.driverName ? `
          <div style="font-size:12.5px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 10px;background:rgba(238,188,69,.08);border:1px solid rgba(238,188,69,.25);border-radius:4px;">
            <span>السائق المكلّف: <strong style="color:#eebc45;">${order.driverName}</strong></span>
            <a href="/support" class="btn-copy" style="min-height:30px;padding:4px 10px;font-size:11.5px;text-decoration:none;">تواصل مباشر (DM)</a>
          </div>
          <div>
            <div style="height:4px;background:#1a1a1a;border-radius:2px;overflow:hidden;margin-bottom:5px;">
              <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#eebc45,#34d399);"></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--titanium-dim);">
              ${drvSteps.map(([, lbl], i) => `<span style="${i <= curStep ? 'color:#eebc45;font-weight:800;' : ''}">${lbl}</span>`).join('')}
            </div>
          </div>
        ` : ''}
        ${order.driverStatus === 'completed' ? (order.rating > 0 ? `
          <div style="font-size:12.5px;color:#34d399;">شكراً لتقييمك: ${'★'.repeat(order.rating)}${'☆'.repeat(5 - order.rating)} ${order.ratingNote ? `— ${order.ratingNote}` : ''}</div>
        ` : `
          <div id="tripRateBox" style="padding:10px;border:1px solid rgba(238,188,69,.28);border-radius:4px;background:#080808;display:grid;gap:8px;">
            <strong style="font-size:12.5px;color:#eebc45;">قيّم رحلتك مع ${order.driverName || 'السائق'}:</strong>
            <div style="display:flex;gap:6px;" id="tripRateStars">
              ${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-rate-val="${n}" class="btn-copy" style="min-height:32px;padding:0 10px;width:auto;color:#eebc45;">${n} ★</button>`).join('')}
            </div>
            <input id="tripRateNote" class="ee-input" placeholder="ملاحظة سريعة (اختياري)..." style="height:36px;font-size:12px;">
          </div>
        `) : ''}
      </div>
    `;
    orderStatus.hidden = false;

    orderStatus.querySelectorAll('[data-rate-val]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rating = Number(btn.dataset.rateVal);
        const note = document.getElementById('tripRateNote')?.value?.trim() || '';
        const r = await fetch(`/api/booking-requests/${encodeURIComponent(order.id)}/rate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rating, note })
        });
        if (r.ok) {
          showOrderStatus({ ...order, rating, ratingNote: note });
        }
      });
    });
  }

  let bookingControls = { bookingSystemEnabled: true, onlineBookingEnabled: true, whatsappBookingEnabled: true, bookingDisabledMessage: '' };
  const waSubmitBtn = document.querySelector('button[type="submit"][form="bookingForm"]');

  fetch('/api/customer/auth/me')
    .then((r) => r.ok ? r.json() : null)
    .then((me) => {
      if (!me?.authenticated || !me.customer) return;
      if (nameEl && !nameEl.value.trim() && me.customer.name) {
        nameEl.value = me.customer.name;
      }
      if (phoneEl && !phoneEl.value.trim() && me.customer.phone) {
        phoneEl.value = me.customer.phone;
      }
      customerWalletUsd = Number(me.customer.walletBalanceUsd) || 0;
      if (walletUseWrap && walletBalanceLabel && customerWalletUsd > 0) {
        walletBalanceLabel.textContent = `$${customerWalletUsd}`;
        walletUseWrap.hidden = false;
      }
      updateSummary();
    })
    .catch(() => {});

  fetch('/api/booking-controls')
    .then((r) => r.ok ? r.json() : bookingControls)
    .then((ctrl) => {
      bookingControls = ctrl || bookingControls;
      if (!bookingControls.bookingSystemEnabled) {
        if (waSubmitBtn) waSubmitBtn.hidden = true;
        online.hidden = true;
        const banner = document.createElement('div');
        banner.className = 'booking-paused-banner';
        banner.textContent = bookingControls.bookingDisabledMessage || t('نظام الحجز متوقف مؤقتاً من الإدارة، يرجى المحاولة لاحقاً.', 'Booking is temporarily paused by management. Please try again later.', 'La réservation est temporairement suspendue.');
        waSubmitBtn?.parentNode?.insertBefore(banner, waSubmitBtn);
      } else {
        if (!bookingControls.whatsappBookingEnabled && waSubmitBtn) {
          waSubmitBtn.hidden = true;
        }
        if (!bookingControls.onlineBookingEnabled) {
          online.hidden = true;
        }
      }
    })
    .catch(() => {});

  if (trackingId) {
    fetch('/api/booking-requests/' + encodeURIComponent(trackingId))
      .then(response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(showOrderStatus)
      .catch(() => {
        orderStatus.textContent = t('تعذر عرض حالة الطلب.', 'Unable to load the request status.', 'Impossible d’afficher le statut.');
        orderStatus.hidden = false;
      });
  } else {
    fetch('/api/booking-requests/status')
      .then(response => response.json())
      .then(({ enabled }) => {
        if (bookingControls.bookingSystemEnabled && bookingControls.onlineBookingEnabled) {
          online.hidden = !enabled;
        } else {
          online.hidden = true;
        }
      })
      .catch(() => {});
  }

  submitOnline.addEventListener('click', async () => {
    if (!validateBooking()) return;
    if (!normalizedPhone(phoneEl.value)) {
      phoneEl.setAttribute('aria-invalid', 'true');
      phoneError.hidden = false;
      phoneError.textContent = t('رقم الجوال مطلوب عند إرسال الطلب من الموقع.', 'A phone number is required for online requests.', 'Un numéro est requis pour les demandes en ligne.');
      phoneEl.focus();
      return;
    }
    submitOnline.disabled = true;
    requestId ||= crypto.randomUUID();
    try {
      const response = await fetch('/api/booking-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: requestId,
          name: nameEl.value.trim(),
          phone: normalizedPhone(readFullPhone()),
          carName: carEl?.value || '',
          extraCars: extraCars.filter(Boolean),
          rentalOption: activeRentalOption,
          couponCode: appliedCoupon?.code || '',
          useWallet: Boolean(useWalletCheck?.checked),
          serviceType: serviceEl?.value?.includes('باقة') ? 'both' : serviceEl?.value?.includes('المطار') || serviceEl?.value?.includes('كمفورت') ? 'comfort' : 'car',
          pickupDate: pickupEl?.value || '',
          dropoffLocation: addressEl?.value?.trim() || '',
          priceUsd: Number(document.getElementById('summaryEstimate')?.dataset.usd) || 0,
          airportTier: activeAirportTier,
          passengers: Number(paxEl?.value) || 1,
          luggage: Number(luggageEl?.value) || 0,
          flightTicket: flightTicketEl?.value?.trim() || '',
          details: buildWhatsAppMessage()
        })
      });
      if (!response.ok) throw new Error();
      showOrderStatus(await response.json());
    } catch {
      orderStatus.textContent = t('تعذر إرسال الطلب. حاول مجدداً أو تابع عبر واتساب.', 'Could not submit. Retry or continue on WhatsApp.', 'Échec de l’envoi. Réessayez ou utilisez WhatsApp.');
      orderStatus.hidden = false;
      submitOnline.disabled = false;
    }
  });

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(buildWhatsAppMessage());
        window.EEUI?.showToast('تم نسخ تفاصيل الحجز بنجاح');
      } catch (_) {
        window.EEUI?.showToast('تعذر النسخ التلقائي');
      }
    });
  }

  document.getElementById('saveTrip')?.addEventListener('click', () => {
    window.EETrip.save(new URLSearchParams(window.EETrip.currentBooking()), true);
    window.EEUI.showToast(window.EETrip.text('تم حفظ الخطة على هذا الجهاز', 'Plan saved on this device', 'Plan enregistré sur cet appareil'));
  });
  document.addEventListener('ee:currency-change', () => {
    const estEl = document.getElementById('summaryEstimate');
    if (estEl && estEl.dataset.usd && window.EEI18N) {
      const usdVal = Number(estEl.dataset.usd);
      if (Number.isFinite(usdVal) && usdVal > 0) {
        const formatted = window.EEI18N.formatMoney(usdVal);
        estEl.textContent = formatted;
        const row = estEl.closest('.summary-row');
        if (row) {
          row.classList.remove('row-updated');
          void row.offsetWidth;
          row.classList.add('row-updated');
        }
        if (notesEl && /التقدير:\s*[^|]+/.test(notesEl.value)) {
          notesEl.value = notesEl.value.replace(/التقدير:\s*[^|]+/, `التقدير: ${formatted} `);
        }
      }
    }
  });
  document.addEventListener('ee:lang-change', () => {
    for (const option of carEl.options) {
      if (carLabels.has(option.value)) option.textContent = `${tr(option.value)} — ${tr(carLabels.get(option.value))}`;
    }
    window.EEUI?.refreshSelect(carEl);
    updateSummary();
  });
  applyUrlParams();
  updateSummary();
})();
