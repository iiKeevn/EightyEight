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
  const chkAirportArrival = document.getElementById('chkAirportArrival');
  const chkAirportDeparture = document.getElementById('chkAirportDeparture');
  const durationDaysEl = document.getElementById('bookDurationDays');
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
  const couponInput = document.getElementById('bookCouponCode');
  const applyCouponBtn = document.getElementById('applyCouponBtn');
  const couponFeedback = document.getElementById('couponFeedback');
  const walletUseWrap = document.getElementById('walletUseWrap');
  const useWalletCheck = document.getElementById('useWalletCheck');
  const walletBalanceLabel = document.getElementById('walletBalanceLabel');

  let pricingRules = { weeklyDiscountPct: 12, weekendMultiplierPct: 0 };
  let dynamicPackages = [];
  const packagesGridEl = document.getElementById('dynamicPackagesGrid');
  const carPreviewEl = document.getElementById('selectedCarPreview');

  // Load fleet cars + comfort tiers + dynamic pricing rules + booking packages
  try {
    const [fRes, cRes, pRes, pkgRes] = await Promise.all([
      fetch('/api/fleet'),
      fetch('/api/comfort'),
      fetch('/api/pricing-rules'),
      fetch('/api/booking-packages').catch(() => null)
    ]);
    const fleetData = await fRes.json().catch(() => ({}));
    const cData = await cRes.json().catch(() => ({}));
    const pData = await pRes.json().catch(() => ({}));
    const pkgData = pkgRes ? await pkgRes.json().catch(() => ({})) : {};
    if (cData && (cData.tiers || cData.pricing)) comfortCfg = cData;
    if (pData?.rules) pricingRules = { ...pricingRules, ...pData.rules };
    if (Array.isArray(pkgData?.packages)) dynamicPackages = pkgData.packages;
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

  function applyPackageChoice(pkgId) {
    const pkg = dynamicPackages.find((x) => x.id === pkgId);
    if (!pkg) return;
    activePackage = pkg.id;
    const srvMap = {
      car: 'سيارة بسائق خاص VIP',
      reception: 'استقبال المطار',
      farewell: 'توديع المطار',
      both: 'باقة سيارة + خدمة المطار'
    };
    if (serviceEl && srvMap[pkg.service]) {
      serviceEl.value = srvMap[pkg.service];
      setActivePill(servicePills, 'data-service', serviceEl.value);
    }
    if (pkg.airportTier && tierPills) {
      activeAirportTier = pkg.airportTier === 'vip' ? 'vip' : 'comfort';
      setActivePill(tierPills, 'data-airport-tier', activeAirportTier);
    }
    if (pkg.defaultCar && carEl && carObjects.has(pkg.defaultCar)) {
      carEl.value = pkg.defaultCar;
      window.EEUI?.refreshSelect(carEl);
    }
    packagesGridEl?.querySelectorAll('.bk-pkg-card').forEach((c) => {
      c.classList.toggle('active', c.dataset.pkgId === pkg.id);
    });
    updateSummary();
    window.EEUI?.showToast(`تم اختيار باقة: ${pkg.title}`);
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (packagesGridEl && dynamicPackages.length) {
    packagesGridEl.innerHTML = dynamicPackages.map((pk) => `
      <article class="comfort-card bk-pkg-card" data-pkg-id="${String(pk.id).replace(/"/g, '')}">
        <div>
          <div class="bk-pkg-top">
            ${pk.badge ? `<span class="bk-pkg-badge">${pk.badge}</span>` : '<span></span>'}
            ${Number(pk.priceUsd) > 0 ? `<span class="bk-pkg-price" dir="ltr">${window.EEI18N ? window.EEI18N.formatMoney(pk.priceUsd) : `$${pk.priceUsd}`}</span>` : ''}
          </div>
          <h3>${pk.title}</h3>
          <p>${pk.description || ''}</p>
          ${Array.isArray(pk.features) && pk.features.length ? `<ul class="bk-pkg-feats">${pk.features.map((f) => `<li>${f}</li>`).join('')}</ul>` : ''}
        </div>
        <button type="button" class="btn-copy" data-pick-pkg="${String(pk.id).replace(/"/g, '')}">اختر الباقة</button>
      </article>
    `).join('');
  }
  packagesGridEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-pkg]');
    if (!btn) return;
    applyPackageChoice(btn.dataset.pickPkg);
  });

  function setBtnLoading(btn, isLoading, loadingText = 'جارٍ التحميل...') {
    if (!btn) return;
    if (isLoading) {
      if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add('is-loading');
      btn.textContent = loadingText;
    } else {
      btn.disabled = false;
      btn.classList.remove('is-loading');
      if (btn.dataset.origHtml) {
        btn.innerHTML = btn.dataset.origHtml;
        delete btn.dataset.origHtml;
      }
    }
  }

  function renderExtraCars() {
    if (!extraCarsList) return;
    extraCarsList.innerHTML = '';
    extraCars.forEach((val, idx) => {
      const carObj = carObjects.get(val);
      const row = document.createElement('div');
      row.className = 'bk-added-car';
      const rate = Number(carObj?.dailyRateUsd) || 0;
      const rateTxt = rate > 0 ? (window.EEI18N ? window.EEI18N.formatMoney(rate) : `$${rate}`) : 'حسب المسار';
      row.innerHTML = `
        <img src="${carObj?.image || '/assets/fleet/mercedes-s500.jpg'}" alt="${val}">
        <div style="flex:1;min-width:0;">
          <strong style="display:block;color:#fff;font-size:13px;">${tr(val)}</strong>
          <small style="color:var(--titanium-dim);font-size:11.5px;">${tr(carObj?.categoryLabel || 'VIP')} · ${rateTxt}/اليوم</small>
        </div>
      `;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn-copy';
      del.style.cssText = 'min-height:32px;padding:4px 10px;width:auto;font-size:12px;color:#f87171;border-color:rgba(248,113,113,.3);';
      del.textContent = 'إزالة';
      del.addEventListener('click', () => {
        extraCars.splice(idx, 1);
        renderExtraCars();
        updateSummary();
      });
      row.appendChild(del);
      extraCarsList.appendChild(row);
    });
  }

  addExtraCarBtn?.addEventListener('click', () => {
    const picked = carEl?.value;
    if (!picked || picked === 'تُحدد لاحقاً / غير مطلوب') {
      const fallback = fleetList[0]?.name;
      if (!fallback) return;
      extraCars.push(fallback);
    } else if (!extraCars.includes(picked)) {
      extraCars.push(picked);
    } else {
      window.EEUI?.showToast('هذه السيارة مضافة بالفعل');
      return;
    }
    renderExtraCars();
    updateSummary();
    window.EEUI?.showToast('تمت إضافة السيارة إلى الحجز');
  });

  durationDaysEl?.addEventListener('input', updateSummary);
  chkAirportArrival?.addEventListener('change', updateSummary);
  chkAirportDeparture?.addEventListener('change', updateSummary);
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
    setBtnLoading(applyCouponBtn, true, 'جارٍ التحقق...');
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
      setBtnLoading(applyCouponBtn, false);
    }
  });

  window.EEUI?.enhanceSelect(carEl, { searchable: true, searchPlaceholder: 'ابحث عن سيارة من الأسطول...' });
  const pickupPicker = window.EEUI?.enhanceDateInput(pickupEl);
  const returnPicker = window.EEUI?.enhanceDateInput(returnEl);

  const SERVICE_MAP = {
    car: 'سيارة بسائق خاص VIP',
    reception: 'استقبال المطار',
    farewell: 'توديع المطار',
    both: 'باقة سيارة + خدمة المطار'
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
    if (pickupEl?.value && returnEl?.value && validateDates()) {
      const d1 = new Date(pickupEl.value);
      const d2 = new Date(returnEl.value);
      const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
      if (diff >= 0) return Math.max(1, diff);
    }
    const manual = Number(durationDaysEl?.value || 0);
    return manual >= 1 ? manual : null;
  }

  function fmtDateShort(iso) {
    const date = new Date(iso + 'T00:00:00');
    return Number.isNaN(date.valueOf()) ? iso : new Intl.DateTimeFormat(window.EEI18N.getLang(), { dateStyle: 'medium', calendar: 'gregory' }).format(date);
  }

  function calcSubtotalUsd() {
    const srvVal = serviceEl?.value || '';
    const hasAirport = srvVal.includes('الاستقبال القياسي') || srvVal.includes('المطار') || srvVal.includes('باقة');
    const days = calcDays() || 1;
    const pax = Math.max(1, Number(paxEl?.value) || 1);
    let mainRate = carRates.get(carEl?.value || '') || 0;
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
      const airCount = Math.max(1, (chkAirportArrival?.checked ? 1 : 0) + (chkAirportDeparture?.checked ? 1 : 0));
      totalUsd += airBase * airCount;
      if (visaCheck?.checked && (chkAirportArrival?.checked || (!chkAirportDeparture?.checked && !srvVal.includes('توديع')))) {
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
    if (carPreviewEl && carEl) {
      const carObj = carObjects.get(carEl.value || '');
      if (carObj) {
        const rate = Number(carObj.dailyRateUsd) || 0;
        const rateStr = rate > 0 ? (window.EEI18N ? window.EEI18N.formatMoney(rate) : `$${rate}`) : 'حسب المسار';
        carPreviewEl.innerHTML = `
          <img src="${carObj.image || '/assets/fleet/mercedes-s500.jpg'}" alt="${carObj.name}">
          <div style="flex:1;min-width:0;">
            <strong style="display:block;color:#fff;font-size:13.5px;">${tr(carObj.name)}</strong>
            <small style="color:var(--titanium-dim);font-size:12px;">${tr(carObj.categoryLabel || 'VIP')} · بسائق خاص محترف · ${carObj.seats || 4} ركاب</small>
          </div>
          <div style="color:#eebc45;font-weight:800;font-size:13px;" dir="ltr">${rateStr}/اليوم</div>
        `;
        carPreviewEl.hidden = false;
      } else {
        carPreviewEl.hidden = true;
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
    const hasAirport = srvVal.includes('الاستقبال القياسي') || srvVal.includes('المطار') || srvVal.includes('باقة');
    const hasCar = srvVal.includes('سيارة') || srvVal.includes('باقة');
    if (tierWrap) {
      tierWrap.hidden = !hasAirport;
      tierWrap.style.display = hasAirport ? 'grid' : 'none';
    }
    const carFieldWrap = document.getElementById('bookCarFieldWrap');
    if (carFieldWrap) carFieldWrap.style.display = hasCar ? '' : 'none';
    const visaWrapLabel = visaCheck?.closest('label');
    if (visaWrapLabel) {
      const showVisa = Boolean(chkAirportArrival?.checked);
      visaWrapLabel.style.display = showVisa ? '' : 'none';
      if (!showVisa && visaCheck) visaCheck.checked = false;
    }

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
    const service = serviceEl?.value || 'سيارة بسائق خاص VIP';
    const car = carEl?.value || 'تُحدد لاحقاً';
    const hasAirport = service.includes('الاستقبال القياسي') || service.includes('المطار') || service.includes('باقة');
    const tierTxt = hasAirport ? (activeAirportTier === 'vip' ? 'مميزة VIP (صالة كبار الشخصيات)' : 'الاستقبال القياسي (الإنهاء الفوري)') : '';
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
    const packageLabels = { airport: 'استقبال مطار VIP + سيارة فاخرة', family: 'باقة العائلات وكبار الشخصيات', day: 'سيارة بسائق خاص ليوم كامل' };
    if (Object.hasOwn(packageLabels, activePackage)) lines.push(`• الباقة: ${packageLabels[activePackage]}`);
    return lines.join('\n');
  }

  if (servicePills && serviceEl) {
    servicePills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-service]');
      if (!btn) return;
      const val = btn.dataset.service;
      serviceEl.value = val;
      setActivePill(servicePills, 'data-service', val);
      if (chkAirportArrival && chkAirportDeparture) {
        if (val.includes('باقة')) {
          chkAirportArrival.checked = true;
          chkAirportDeparture.checked = true;
        } else if (val.includes('استقبال')) {
          chkAirportArrival.checked = true;
          chkAirportDeparture.checked = false;
        } else if (val.includes('توديع')) {
          chkAirportArrival.checked = false;
          chkAirportDeparture.checked = true;
        } else {
          chkAirportArrival.checked = false;
          chkAirportDeparture.checked = false;
        }
      }
      updateSummary();
    });
  }

  [chkAirportArrival, chkAirportDeparture].forEach((chk) => {
    chk?.addEventListener('change', () => {
      const srvVal = serviceEl?.value || '';
      const arr = Boolean(chkAirportArrival?.checked);
      const dep = Boolean(chkAirportDeparture?.checked);
      if (!arr && !dep) {
        serviceEl.value = 'سيارة بسائق خاص VIP';
        setActivePill(servicePills, 'data-service', serviceEl.value);
      } else if (!srvVal.includes('باقة')) {
        if (arr && !dep) {
          serviceEl.value = 'استقبال المطار';
          setActivePill(servicePills, 'data-service', serviceEl.value);
        } else if (!arr && dep) {
          serviceEl.value = 'توديع المطار';
          setActivePill(servicePills, 'data-service', serviceEl.value);
        }
      }
      updateSummary();
    });
  });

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
      family: t('الاستقبال القياسي وسيارة عائلية','Comfort and family car','Confort et voiture familiale'),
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
  let isCustomerAuth = false;
  const ACTIVE_BOOKING_KEY = 'ee_active_booking_id';
  const pinnedCard = document.getElementById('pinnedBookingCard');
  const authRequiredBanner = document.getElementById('authRequiredBanner');
  const bookingLayoutEl = document.querySelector('.booking-layout');
  const bookingPackagesEl = document.querySelector('.booking-packages');
  let bookingMsgPoll = null;
  let editOpen = false;

  function setBookingFormLocked(locked) {
    if (bookingLayoutEl) bookingLayoutEl.style.display = locked ? 'none' : '';
    if (bookingPackagesEl) bookingPackagesEl.style.display = locked ? 'none' : '';
  }

  function escHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function showOrderStatus(order) {
    if (!order || !order.id) return;
    try { localStorage.setItem(ACTIVE_BOOKING_KEY, order.id); } catch {}

    const tracking = new URL('/booking', location.origin);
    tracking.searchParams.set('request', order.id);
    const state = order.status === 'completed'
      ? t('مكتمل', 'Completed', 'Terminée')
      : order.status === 'confirmed'
        ? t('مؤكد من الفريق', 'Confirmed by the team', 'Confirmée par l’équipe')
        : order.status === 'contacted'
          ? t('تم التواصل معك', 'Contacted', 'Contacté')
          : order.status === 'cancelled'
            ? t('ملغي', 'Cancelled')
            : t('بانتظار تأكيد الفريق', 'Awaiting team review', 'En attente de l’équipe');
    const stateColor = (order.status === 'confirmed' || order.status === 'completed') ? '#34d399' : order.status === 'contacted' ? '#38bdf8' : order.status === 'cancelled' ? '#f87171' : '#eebc45';
    const drvSteps = [
      ['assigned', 'تم التكليف'],
      ['en_route', 'في الطريق'],
      ['arrived', 'وصل السائق'],
      ['in_progress', 'الرحلة جارية'],
      ['completed', 'مكتملة']
    ];
    const normDrvSt = order.driverStatus === 'on_the_way' ? 'en_route' : (order.driverStatus || 'assigned');
    const curStep = Math.max(0, drvSteps.findIndex(([k]) => k === normDrvSt));
    const pct = Math.round((curStep / (drvSteps.length - 1)) * 100);

    const targetEl = pinnedCard || orderStatus;
    targetEl.innerHTML = `
      <div class="booking-form-card ticks" style="padding:20px;border:1px solid rgba(238,188,69,.38);background:linear-gradient(180deg,rgba(238,188,69,.06),rgba(10,10,11,.96));display:grid;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;border-bottom:1px solid rgba(255,255,255,.08);padding-bottom:12px;">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span style="display:inline-flex;align-items:center;padding:3px 10px;border-radius:3px;font-size:11.5px;font-weight:800;background:${stateColor}22;color:${stateColor};border:1px solid ${stateColor}55;">${escHtml(state)}</span>
            <strong style="color:#fff;font-size:15.5px;">حجزك المثبت <span dir="ltr" style="color:#eebc45;">#${escHtml(String(order.id).slice(0, 8))}</span></strong>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${order.status !== 'cancelled' && order.driverStatus !== 'completed' ? `<button type="button" id="toggleEditBookingBtn" class="btn-copy" style="min-height:34px;padding:4px 12px;font-size:12px;width:auto;">${editOpen ? 'إغلاق التعديل' : 'تعديل الحجز'}</button>` : ''}
            <a href="${tracking.href}" class="btn-copy" style="min-height:34px;padding:4px 12px;font-size:12px;width:auto;text-decoration:none;">رابط المتابعة</a>
            ${order.status !== 'cancelled' && order.driverStatus !== 'completed' ? `<button type="button" id="cancelPinnedBookingBtn" class="btn-copy" style="min-height:34px;padding:4px 12px;font-size:12px;width:auto;color:#f87171;border-color:rgba(248,113,113,.35);">إلغاء الحجز</button>` : `<button type="button" id="newBookingResetBtn" class="btn-copy" style="min-height:34px;padding:4px 12px;font-size:12px;width:auto;">حجز رحلة جديدة</button>`}
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;font-size:12.5px;">
          <div style="padding:10px;background:#09090a;border:1px solid rgba(255,255,255,.07);border-radius:4px;"><span style="color:var(--titanium-dim);display:block;font-size:11px;">السيارة المطلوبة</span><strong style="color:#fff;">${escHtml(order.carName || 'تُحدد لاحقاً')}</strong></div>
          <div style="padding:10px;background:#09090a;border:1px solid rgba(255,255,255,.07);border-radius:4px;"><span style="color:var(--titanium-dim);display:block;font-size:11px;">التاريخ</span><strong style="color:#fff;" dir="ltr">${escHtml(order.pickupDate || 'يُحدد بالتنسيق')}</strong></div>
          <div style="padding:10px;background:#09090a;border:1px solid rgba(255,255,255,.07);border-radius:4px;"><span style="color:var(--titanium-dim);display:block;font-size:11px;">الوجهة / الإقامة</span><strong style="color:#fff;">${escHtml(order.dropoffLocation || '—')}</strong></div>
          <div style="padding:10px;background:#09090a;border:1px solid rgba(255,255,255,.07);border-radius:4px;"><span style="color:var(--titanium-dim);display:block;font-size:11px;">الركاب / الحقائب</span><strong style="color:#fff;">${escHtml(order.passengers || 1)} ركاب · ${escHtml(order.luggage || 0)} حقائب</strong></div>
        </div>

        ${Array.isArray(order.days) && order.days.length ? `
          <div style="padding:12px;border:1px solid rgba(255,255,255,.08);border-radius:4px;background:#09090b;display:grid;gap:8px;">
            <strong style="font-size:12.5px;color:#eebc45;">جدول الأيام التفصيلي (${order.days.length} ${order.days.length > 1 ? 'أيام' : 'يوم'})</strong>
            <div style="display:grid;gap:6px;">
              ${order.days.map((d) => {
                const isDone = d.status === 'completed';
                return `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 10px;border-radius:4px;background:#0f0f12;border:1px solid ${isDone ? 'rgba(52,211,153,.3)' : 'rgba(255,255,255,.06)'};font-size:12px;">
                    <div>
                      <strong style="color:#fff;">اليوم ${d.dayNumber}</strong>
                      ${d.date ? `<span style="color:var(--titanium-dim);margin-inline-start:6px;" dir="ltr">${escHtml(d.date)}</span>` : ''}
                      ${d.driverName ? `<span style="color:#eebc45;margin-inline-start:8px;">• السائق: ${escHtml(d.driverName)}</span>` : ''}
                      ${d.notes ? `<span style="color:var(--titanium-dim);margin-inline-start:8px;">(${escHtml(d.notes)})</span>` : ''}
                    </div>
                    <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:3px;background:${isDone ? 'rgba(52,211,153,.14)' : 'rgba(238,188,69,.12)'};color:${isDone ? '#34d399' : '#eebc45'};">${isDone ? 'منتهي ✓' : 'مجدول / نشط'}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${editOpen ? `
          <form id="editPinnedBookingForm" style="padding:14px;background:#070708;border:1px solid rgba(238,188,69,.28);border-radius:4px;display:grid;gap:10px;">
            <strong style="color:#eebc45;font-size:13px;">تعديل بيانات الحجز</strong>
            <div class="form-grid">
              <div class="field"><label>السيارة</label><input id="edBookCar" class="ee-input" value="${escHtml(order.carName || '')}"></div>
              <div class="field"><label>تاريخ الوصول / الاستلام</label><input id="edBookDate" type="date" class="ee-input" value="${escHtml(order.pickupDate || '')}" dir="ltr"></div>
              <div class="field"><label>عنوان الإقامة / الوجهة</label><input id="edBookDrop" class="ee-input" value="${escHtml(order.dropoffLocation || '')}"></div>
              <div class="field"><label>رقم الرحلة / الطيران</label><input id="edBookFlt" class="ee-input" value="${escHtml(order.flightTicket || '')}"></div>
              <div class="field"><label>عدد الأشخاص</label><input id="edBookPax" type="number" min="1" max="15" class="ee-input" value="${escHtml(order.passengers || 1)}"></div>
              <div class="field"><label>عدد الشنط</label><input id="edBookLug" type="number" min="0" max="20" class="ee-input" value="${escHtml(order.luggage || 0)}"></div>
            </div>
            <div class="field"><label>ملاحظات</label><textarea id="edBookNotes" class="ee-textarea" rows="2">${escHtml(order.notes || '')}</textarea></div>
            <div style="display:flex;justify-content:flex-end;gap:8px;">
              <button type="submit" class="btn btn-primary" style="min-height:38px;padding:6px 18px;width:auto;">حفظ التعديلات</button>
            </div>
          </form>
        ` : ''}

        ${order.driverName ? `
          <div style="font-size:12.5px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:10px 12px;background:rgba(238,188,69,.08);border:1px solid rgba(238,188,69,.25);border-radius:4px;">
            <span>السائق المكلّف: <strong style="color:#eebc45;">${escHtml(order.driverName)}</strong></span>
            <span style="font-size:11.5px;color:var(--titanium-dim);">التحديث المباشر لحالة الرحلة</span>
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

        <div style="padding:12px;background:#070708;border:1px solid rgba(255,255,255,.08);border-radius:4px;display:grid;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:13px;color:#eebc45;">محادثة الحجز المباشرة والردود</strong>
            <small style="color:var(--titanium-dim);font-size:11px;">تحديث تلقائي كل 5 ثوانٍ</small>
          </div>
          <div id="bookingChatFeed" style="max-height:220px;overflow-y:auto;display:grid;gap:8px;padding:4px 2px;"></div>
          <form id="bookingChatForm" style="display:flex;gap:8px;">
            <input id="bookingChatInput" class="ee-input" placeholder="اكتب رسالتك أو استفسارك للفريق حول هذا الحجز..." style="flex:1;height:40px;" required>
            <button type="submit" class="btn btn-primary" style="min-height:40px;padding:0 18px;width:auto;">إرسال</button>
          </form>
        </div>

        ${order.driverStatus === 'completed' ? (order.rating > 0 ? `
          <div style="font-size:12.5px;color:#34d399;">شكراً لتقييمك: ${'★'.repeat(order.rating)}${'☆'.repeat(5 - order.rating)} ${order.ratingNote ? `— ${escHtml(order.ratingNote)}` : ''}</div>
        ` : `
          <div id="tripRateBox" style="padding:10px;border:1px solid rgba(238,188,69,.28);border-radius:4px;background:#080808;display:grid;gap:8px;">
            <strong style="font-size:12.5px;color:#eebc45;">قيّم رحلتك مع ${escHtml(order.driverName || 'السائق')}:</strong>
            <div style="display:flex;gap:6px;" id="tripRateStars">
              ${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-rate-val="${n}" class="btn-copy" style="min-height:32px;padding:0 10px;width:auto;color:#eebc45;">${n} ★</button>`).join('')}
            </div>
            <input id="tripRateNote" class="ee-input" placeholder="ملاحظة سريعة (اختياري)..." style="height:36px;font-size:12px;">
          </div>
        `) : ''}
      </div>
    `;
    targetEl.hidden = false;
    setBookingFormLocked(order.status !== 'cancelled' && order.driverStatus !== 'completed');

    const loadBookingMessages = async () => {
      try {
        const mr = await fetch(`/api/booking-requests/${encodeURIComponent(order.id)}/messages`);
        if (!mr.ok) return;
        const mj = await mr.json();
        const feed = document.getElementById('bookingChatFeed');
        if (!feed) return;
        const msgs = mj.messages || [];
        const custAvSrc = mj.customerAvatarUrl || window.__eeCustomerAvatarUrl || '/assets/avatar-customer.png?v=20261203-v7';
        const msgAvatar = (role, name) => {
          const isBrandSender = /EIGHTY\s*EIGHT|العمليات|الكونسيرج/i.test(String(name || ''));
          const isEmblem = role === 'staff' || role === 'driver';
          const src = role === 'staff'
            ? (isBrandSender ? '/assets/logo-square-512.png?v=20261203-v11' : '/assets/avatar-admin.png?v=20261203-v11')
            : role === 'driver'
              ? '/assets/avatar-driver.png?v=20261203-v11'
              : custAvSrc;
          if (isEmblem) {
            return `<img src="${escHtml(src)}" alt="${escHtml(name)}" title="${escHtml(name)}" style="width:32px;height:32px;object-fit:contain;background:transparent;flex:0 0 32px;">`;
          }
          return `<img src="${escHtml(src)}" alt="${escHtml(name)}" title="${escHtml(name)}" onerror="this.src='/assets/avatar-customer.png?v=20261203-v11'" style="width:30px;height:30px;border-radius:50%;object-fit:cover;border:1px solid rgba(238,188,69,.55);background:#050506;flex:0 0 30px;">`;
        };
        feed.innerHTML = msgs.length ? msgs.map((m) => {
          const isCust = m.sender_role === 'customer';
          const isDriver = m.sender_role === 'driver';
          const isSys = m.sender_role === 'system';
          if (isSys) {
            return `<div style="text-align:center;font-size:11px;color:var(--titanium-dim);padding:3px 0;">${escHtml(m.message)}</div>`;
          }
          const isSelf = isCust; // Customer viewing: own messages on LEFT (justify-self:end in RTL), others on RIGHT (justify-self:start)
          const bg = isSelf ? 'rgba(238,188,69,.12)' : (isDriver ? 'rgba(56,189,248,.10)' : '#121318');
          const border = isSelf ? 'rgba(238,188,69,.32)' : (isDriver ? 'rgba(56,189,248,.32)' : 'rgba(255,255,255,.1)');
          const nameColor = isSelf ? '#eebc45' : (isDriver ? '#38bdf8' : '#34d399');
          return `
            <div style="justify-self:${isSelf ? 'end' : 'start'};max-width:86%;display:flex;align-items:flex-end;gap:8px;flex-direction:${isSelf ? 'row-reverse' : 'row'};">
              ${msgAvatar(m.sender_role, m.sender_name)}
              <div style="padding:8px 12px;border-radius:6px;background:${bg};border:1px solid ${border};">
                <div style="font-size:11px;color:${nameColor};font-weight:700;margin-bottom:2px;">${escHtml(m.sender_name)}</div>
                <div style="font-size:13px;color:#fff;white-space:pre-wrap;line-height:1.5;">${escHtml(m.message)}</div>
              </div>
            </div>
          `;
        }).join('') : '<div style="font-size:12px;color:var(--titanium-dim);text-align:center;padding:12px;">لا توجد رسائل بعد. يمكنك بدء المحادثة مع الفريق هنا مباشرة.</div>';
        feed.scrollTop = feed.scrollHeight;
      } catch {}
    };

    clearInterval(bookingMsgPoll);
    loadBookingMessages();
    bookingMsgPoll = setInterval(loadBookingMessages, 5000);

    document.getElementById('toggleEditBookingBtn')?.addEventListener('click', () => {
      editOpen = !editOpen;
      showOrderStatus(order);
    });
    document.getElementById('newBookingResetBtn')?.addEventListener('click', () => {
      clearInterval(bookingMsgPoll);
      try { localStorage.removeItem(ACTIVE_BOOKING_KEY); } catch {}
      requestId = null;
      editOpen = false;
      targetEl.hidden = true;
      targetEl.innerHTML = '';
      setBookingFormLocked(false);
      if (submitOnline) setBtnLoading(submitOnline, false);
      window.EEUI?.showToast('يمكنك الآن إنشاء حجز جديد');
    });
    document.getElementById('cancelPinnedBookingBtn')?.addEventListener('click', async () => {
      const btn = document.getElementById('cancelPinnedBookingBtn');
      setBtnLoading(btn, true, 'جارٍ الإلغاء...');
      try {
        const r = await fetch(`/api/booking-requests/${encodeURIComponent(order.id)}/cancel`, { method: 'POST' });
        if (r.ok) {
          clearInterval(bookingMsgPoll);
          try { localStorage.removeItem(ACTIVE_BOOKING_KEY); } catch {}
          requestId = null;
          editOpen = false;
          targetEl.hidden = true;
          targetEl.innerHTML = '';
          setBookingFormLocked(false);
          window.EEUI?.showToast('تم إلغاء الحجز بنجاح، يمكنك حجز رحلة جديدة');
        } else {
          const j = await r.json().catch(() => ({}));
          window.EEUI?.showToast(j.error || 'تعذر إلغاء الحجز');
        }
      } finally {
        setBtnLoading(btn, false);
      }
    });
    document.getElementById('editPinnedBookingForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveBtn = e.target.querySelector('button[type="submit"]');
      setBtnLoading(saveBtn, true, 'جارٍ الحفظ...');
      try {
        const r = await fetch(`/api/booking-requests/${encodeURIComponent(order.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            carName: document.getElementById('edBookCar')?.value || '',
            pickupDate: document.getElementById('edBookDate')?.value || '',
            dropoffLocation: document.getElementById('edBookDrop')?.value || '',
            flightTicket: document.getElementById('edBookFlt')?.value || '',
            passengers: Number(document.getElementById('edBookPax')?.value) || 1,
            luggage: Number(document.getElementById('edBookLug')?.value) || 0,
            notes: document.getElementById('edBookNotes')?.value || ''
          })
        });
        if (r.ok) {
          const resJson = await r.json();
          editOpen = false;
          window.EEUI?.showToast('تم حفظ تعديلات الحجز بنجاح');
          showOrderStatus(resJson.booking || order);
        } else {
          window.EEUI?.showToast('تعذر حفظ التعديلات');
        }
      } finally {
        setBtnLoading(saveBtn, false);
      }
    });
    document.getElementById('bookingChatForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('bookingChatInput');
      const sendBtn = e.target.querySelector('button[type="submit"]');
      const msg = inp?.value?.trim();
      if (!msg) return;
      setBtnLoading(sendBtn, true, 'جارٍ الإرسال...');
      try {
        await fetch(`/api/booking-requests/${encodeURIComponent(order.id)}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: msg, asCustomer: true })
        });
        inp.value = '';
        await loadBookingMessages();
      } finally {
        setBtnLoading(sendBtn, false);
      }
    });

    targetEl.querySelectorAll('[data-rate-val]').forEach((btn) => {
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
  // Ad-platform events: the visitor starts filling the form / chooses WhatsApp.
  let checkoutTracked = false;
  document.getElementById('bookingForm')?.addEventListener('focusin', () => {
    if (checkoutTracked) return;
    checkoutTracked = true;
    window.eeTrack?.('InitiateCheckout', { contents: [{ content_id: 'booking', content_type: 'product', content_name: 'VIP booking' }], currency: 'USD' });
  });
  waSubmitBtn?.addEventListener('click', () => window.eeTrack?.('Contact', { contents: [{ content_id: 'booking', content_type: 'product', content_name: 'WhatsApp booking' }] }));

  // The "sign in required" banner shows only while the admin keeps that rule on and the visitor is a guest.
  let authChecked = false;
  function syncAuthBanner() {
    if (authRequiredBanner) authRequiredBanner.hidden = !(authChecked && !isCustomerAuth && bookingControls.bookingRequireLogin !== false);
  }
  fetch('/api/customer/auth/me')
    .then((r) => r.ok ? r.json() : null)
    .then((me) => {
      if (!me?.authenticated || !me.customer) {
        isCustomerAuth = false;
        authChecked = true;
        syncAuthBanner();
        return;
      }
      authChecked = true;
      isCustomerAuth = true;
      window.__eeCustomerAvatarUrl = me.customer.avatarUrl || me.customer.googleAvatarUrl || '';
      if (authRequiredBanner) authRequiredBanner.hidden = true;
      if (nameEl && !nameEl.value.trim() && me.customer.name) {
        nameEl.value = me.customer.name;
      }
      if (phoneEl && me.customer.phone) {
        phoneEl.value = me.customer.phone;
        phoneEl.readOnly = true;
        phoneEl.style.opacity = '0.88';
        phoneEl.title = 'رقم الجوال مربوط برقم حسابك';
      }
      customerWalletUsd = Number(me.customer.walletBalanceUsd) || 0;
      if (walletUseWrap && walletBalanceLabel && customerWalletUsd > 0) {
        walletBalanceLabel.textContent = `$${customerWalletUsd}`;
        walletUseWrap.hidden = false;
      }
      updateSummary();
      if (!trackingId) {
        fetch('/api/booking-requests/my-active')
          .then((r) => r.ok ? r.json() : null)
          .then((d) => {
            if (d?.booking) showOrderStatus(d.booking);
          })
          .catch(() => {});
      }
    })
    .catch(() => {});

  fetch('/api/booking-controls')
    .then((r) => r.ok ? r.json() : bookingControls)
    .then((ctrl) => {
      bookingControls = ctrl || bookingControls;
      syncAuthBanner();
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

  const savedActiveId = (() => { try { return localStorage.getItem(ACTIVE_BOOKING_KEY) || ''; } catch { return ''; } })();
  const initialOrderId = trackingId || savedActiveId;
  if (initialOrderId) {
    fetch('/api/booking-requests/' + encodeURIComponent(initialOrderId))
      .then(response => { if (!response.ok) throw new Error(); return response.json(); })
      .then((order) => {
        if (trackingId || order.status !== 'cancelled') showOrderStatus(order);
      })
      .catch(() => {
        if (trackingId) {
          orderStatus.textContent = t('تعذر عرض حالة الطلب.', 'Unable to load the request status.', 'Impossible d’afficher le statut.');
          orderStatus.hidden = false;
        }
      });
  }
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

  submitOnline.addEventListener('click', async () => {
    if (!isCustomerAuth && bookingControls.bookingRequireLogin !== false) {
      window.EEUI?.showToast('يرجى تسجيل الدخول أولاً لإتمام الحجز');
      if (authRequiredBanner) {
        authRequiredBanner.hidden = false;
        authRequiredBanner.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setTimeout(() => { window.location.href = '/account?next=/booking'; }, 700);
      return;
    }
    if (!validateBooking()) return;
    if (!normalizedPhone(phoneEl.value)) {
      phoneEl.setAttribute('aria-invalid', 'true');
      phoneError.hidden = false;
      phoneError.textContent = t('رقم الجوال مطلوب عند إرسال الطلب من الموقع.', 'A phone number is required for online requests.', 'Un numéro est requis pour les demandes en ligne.');
      phoneEl.focus();
      return;
    }
    setBtnLoading(submitOnline, true, 'جارٍ إرسال الطلب...');
    requestId ||= crypto.randomUUID();
    const cleanedExtras = extraCars.filter(Boolean);
    const chosenMainCar = (carEl?.value && carEl.value !== 'تُحدد لاحقاً / غير مطلوب') ? carEl.value : (cleanedExtras[0] || '');
    const remainingExtras = chosenMainCar ? cleanedExtras.filter((c) => c !== chosenMainCar) : cleanedExtras;
    try {
      const response = await fetch('/api/booking-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: requestId,
          name: nameEl.value.trim(),
          phone: normalizedPhone(readFullPhone()),
          carName: chosenMainCar,
          extraCars: remainingExtras,
          rentalOption: activeRentalOption,
          couponCode: appliedCoupon?.code || '',
          useWallet: Boolean(useWalletCheck?.checked),
          serviceType: serviceEl?.value?.includes('باقة') ? 'both' : serviceEl?.value === 'استقبال المطار' ? 'reception' : serviceEl?.value === 'توديع المطار' ? 'farewell' : (serviceEl?.value?.includes('المطار') || serviceEl?.value?.includes('الاستقبال القياسي')) ? 'comfort' : 'car',
          pickupDate: pickupEl?.value || '',
          dropoffLocation: addressEl?.value?.trim() || '',
          priceUsd: Number(document.getElementById('summaryEstimate')?.dataset.usd) || 0,
          airportTier: activeAirportTier,
          durationDays: calcDays() || Number(durationDaysEl?.value || 1) || 1,
          airportServices: [chkAirportArrival?.checked ? 'arrival' : '', chkAirportDeparture?.checked ? 'departure' : ''].filter(Boolean),
          includeCar: (serviceEl?.value || '').includes('سيارة') || (serviceEl?.value || '').includes('باقة'),
          includeAirport: (serviceEl?.value || '').includes('المطار') || (serviceEl?.value || '').includes('باقة'),
          passengers: Number(paxEl?.value) || 1,
          luggage: Number(luggageEl?.value) || 0,
          flightTicket: flightTicketEl?.value?.trim() || '',
          details: buildWhatsAppMessage()
        })
      });
      const resData = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.EEUI?.showToast(resData.error || 'يرجى تسجيل الدخول أولاً');
        setTimeout(() => { window.location.href = '/account?next=/booking'; }, 600);
        return;
      }
      if (response.status === 409 && resData.existingBookingId) {
        window.EEUI?.showToast(resData.error || 'لديك حجز نشط بالفعل');
        const exRes = await fetch(`/api/booking-requests/${encodeURIComponent(resData.existingBookingId)}`);
        if (exRes.ok) showOrderStatus(await exRes.json());
        return;
      }
      if (!response.ok) throw new Error(resData.error || 'Failed');
      showOrderStatus(resData);
      const trk = { contents: [{ content_id: String(resData.id || '').slice(0, 8), content_type: 'product', content_name: String(resData.carName || 'VIP booking') }], value: Number(resData.priceUsd) || 0, currency: 'USD' };
      window.eeTrack?.('SubmitForm', trk);
      window.eeTrack?.('PlaceAnOrder', trk);
    } catch {
      orderStatus.textContent = t('تعذر إرسال الطلب. حاول مجدداً أو تابع عبر واتساب.', 'Could not submit. Retry or continue on WhatsApp.', 'Échec de l’envoi. Réessayez ou utilisez WhatsApp.');
      orderStatus.hidden = false;
    } finally {
      setBtnLoading(submitOnline, false);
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
