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

  let activeRouteText = '';
  const tr = value => window.EEI18N.t(value);
  const carLabels = new Map();

  // Load fleet cars independently for standalone /booking
  if (carEl && carEl.options.length <= 1) {
    try {
      const res = await fetch('/api/fleet');
      const fleetData = await res.json();
      (fleetData.cars || []).forEach((car) => {
        const opt = document.createElement('option');
        opt.value = car.name;
        carLabels.set(car.name, car.categoryLabel);
        opt.textContent = `${tr(car.name)} — ${tr(car.categoryLabel)}`;
        carEl.appendChild(opt);
      });
    } catch (_) {}
  }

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

  function updateSummary() {
    if (sumService && serviceEl) sumService.textContent = tr(serviceEl.value);
    if (sumCar && carEl) sumCar.textContent = tr(carEl.value || 'تُحدد لاحقاً');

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
    lines.push(`• السيارة المطلوبة: ${car}`);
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
    const link = document.createElement('a');
    link.href = tracking;
    link.textContent = t('افتح رابط المتابعة', 'Open tracking link', 'Ouvrir le suivi');
    const idCode = document.createElement('span');
    idCode.dir = 'ltr';
    idCode.style.opacity = '.85';
    idCode.textContent = ` #${String(order.id).slice(0, 8)} `;
    orderStatus.replaceChildren(`${state}`, idCode, ' · ', link);
    orderStatus.hidden = false;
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
