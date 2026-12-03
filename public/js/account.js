(function () {
  const root = document.getElementById('accountRoot');
  if (!root) return;

  let activeTab = 'login';
  let pendingOtpEmail = '';
  let pendingOtpPurpose = 'verify_email';
  const nextUrl = new URLSearchParams(window.location.search).get('next') || '';

  const modalBackdrop = document.getElementById('accModalBackdrop');
  const modalTitleEl = document.getElementById('accModalTitle');
  const modalBodyEl = document.getElementById('accModalBody');
  const modalCloseBtn = document.getElementById('accModalClose');

  function openAccModal(title, html) {
    if (!modalBackdrop) return;
    modalTitleEl.textContent = title;
    modalBodyEl.innerHTML = html;
    modalBackdrop.classList.add('open');
    modalBackdrop.setAttribute('aria-hidden', 'false');
  }

  function closeAccModal() {
    if (!modalBackdrop) return;
    modalBackdrop.classList.remove('open');
    modalBackdrop.setAttribute('aria-hidden', 'true');
    modalBodyEl.innerHTML = '';
  }

  modalCloseBtn?.addEventListener('click', closeAccModal);
  modalBackdrop?.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeAccModal();
  });

  async function navigateAfterAuth(customerObj) {
    if (nextUrl === '/driver' && customerObj?.isAdmin && ['driver', 'developer', 'super_admin'].includes(customerObj.adminRole)) {
      try {
        const chk = await fetch('/api/driver/me', { cache: 'no-store' });
        if (chk.ok) { window.location.replace('/driver'); return; }
      } catch {}
    }
    if (nextUrl === '/admin' && customerObj?.isAdmin) {
      window.location.replace(customerObj.adminRole === 'driver' ? '/driver' : '/admin');
      return;
    }
    window.location.reload();
  }

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'حدث خطأ غير متوقع.');
      err.data = data;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function showMsg(msg, isError) {
    const el = document.getElementById('accMsg');
    if (!el) return;
    el.textContent = msg;
    el.className = `acc-msg show ${isError ? 'err' : 'ok'}`;
  }

  function renderAuthView(googleEnabled, errorParam, registrationEnabled = true) {
    if (!registrationEnabled) activeTab = 'login';
    root.innerHTML = `
      <div class="acc-shell">
        <div class="acc-card ticks">
          <span class="tk" aria-hidden="true"></span>
          ${!registrationEnabled ? '<div class="acc-reg-closed">إنشاء الحسابات الجديدة متوقف حالياً من الإدارة — يمكنك تسجيل الدخول بحسابك المسجل.</div>' : ''}
          ${googleEnabled ? `
            <a href="/api/customer/auth/google" class="acc-google-btn">
              <svg width="20" height="20" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"/></svg>
              المتابعة عبر Google
            </a>
            <div class="acc-divider">أو عبر البريد الإلكتروني</div>
          ` : ''}

          <div class="acc-tabs" role="tablist" style="${!registrationEnabled ? 'grid-template-columns:1fr;' : ''}">
            <button type="button" class="acc-tab ${activeTab === 'login' ? 'active' : ''}" data-acc-tab="login">تسجيل الدخول</button>
            ${registrationEnabled ? `<button type="button" class="acc-tab ${activeTab === 'register' ? 'active' : ''}" data-acc-tab="register">حساب جديد</button>` : ''}
          </div>

          <div id="accMsg" class="acc-msg" role="status"></div>
          <div id="accFormBody"></div>
        </div>
      </div>
    `;

    if (errorParam === 'registration_disabled') {
      showMsg('إنشاء الحسابات الجديدة متوقف حالياً من الإدارة.', true);
    } else if (errorParam === 'account_suspended') {
      showMsg('هذا الحساب موقوف حالياً. تواصل مع الإدارة للمساعدة.', true);
    } else if (errorParam === 'google_already_linked') {
      showMsg('حساب Google هذا مرتبط بحساب آخر بالفعل.', true);
    } else if (errorParam) {
      showMsg('تعذر إتمام تسجيل الدخول عبر Google، يرجى المحاولة مرة أخرى.', true);
    }

    root.querySelectorAll('[data-acc-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        activeTab = b.dataset.accTab;
        pendingOtpEmail = '';
        renderAuthView(googleEnabled, null, registrationEnabled);
      });
    });

    const body = document.getElementById('accFormBody');

    if (pendingOtpEmail) {
      body.innerHTML = `
        <form id="otpVerifyForm" class="acc-form-anim">
          <p style="font-size:13.5px;color:var(--titanium);margin-top:0;">تم إرسال رمز تحقق مكوّن من 6 أرقام إلى <strong dir="ltr">${esc(pendingOtpEmail)}</strong></p>
          <div class="field" style="margin-bottom:16px;">
            <label>رمز التحقق (OTP)</label>
            <div class="acc-otp-boxes" id="otpBoxes">
              ${[0,1,2,3,4,5].map((i) => `<input type="text" class="acc-otp-box" maxlength="1" inputmode="numeric" data-otp-idx="${i}" aria-label="رقم ${i + 1}">`).join('')}
            </div>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">تأكيد الرمز والدخول</button>
          <button type="button" id="resendOtpBtn" class="btn-copy" style="width:100%;margin-top:10px;">إعادة إرسال الرمز</button>
        </form>
      `;
      const boxes = Array.from(document.querySelectorAll('.acc-otp-box'));
      boxes[0]?.focus();
      boxes.forEach((box, i) => {
        box.addEventListener('input', () => {
          box.value = box.value.replace(/\D/g, '').slice(-1);
          box.classList.toggle('filled', Boolean(box.value));
          if (box.value && boxes[i + 1]) boxes[i + 1].focus();
        });
        box.addEventListener('keydown', (e) => {
          if (e.key === 'Backspace' && !box.value && boxes[i - 1]) boxes[i - 1].focus();
        });
        box.addEventListener('paste', (e) => {
          const digits = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
          if (!digits) return;
          e.preventDefault();
          digits.split('').forEach((d, idx) => {
            if (boxes[idx]) {
              boxes[idx].value = d;
              boxes[idx].classList.add('filled');
            }
          });
          boxes[Math.min(5, digits.length - 1)]?.focus();
        });
      });

      document.getElementById('otpVerifyForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = boxes.map((b) => b.value).join('');
        try {
          const resp = await api('/api/customer/auth/verify-otp', {
            method: 'POST',
            body: JSON.stringify({
              email: pendingOtpEmail,
              code,
              purpose: pendingOtpPurpose
            })
          });
          navigateAfterAuth(resp.customer);
        } catch (err) {
          showMsg(err.message, true);
        }
      });
      document.getElementById('resendOtpBtn').addEventListener('click', async () => {
        try {
          await api('/api/customer/auth/resend-otp', {
            method: 'POST',
            body: JSON.stringify({ email: pendingOtpEmail, purpose: pendingOtpPurpose })
          });
          showMsg('تم إرسال رمز تحقق جديد إلى بريدك الإلكتروني.', false);
        } catch (err) {
          showMsg(err.message, true);
        }
      });
      return;
    }

    const eyeSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';

    if (activeTab === 'login') {
      body.innerHTML = `
        <form id="custLoginForm" class="acc-form-anim">
          <div class="field" style="margin-bottom:12px;">
            <label for="clEmail">البريد الإلكتروني</label>
            <input type="email" id="clEmail" class="ee-input" dir="ltr" placeholder="name@example.com" required>
          </div>
          <div class="field" style="margin-bottom:16px;">
            <label for="clPass">كلمة المرور</label>
            <div class="acc-pass-wrap">
              <input type="password" id="clPass" class="ee-input" dir="ltr" placeholder="••••••••" style="padding-left:42px;padding-right:12px;" required>
              <button type="button" class="acc-pass-toggle" data-toggle-pass="clPass" aria-label="إظهار كلمة المرور">${eyeSvg}</button>
            </div>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">تسجيل الدخول</button>
        </form>
      `;
      body.querySelectorAll('[data-toggle-pass]').forEach((tBtn) => {
        tBtn.addEventListener('click', () => {
          const inp = document.getElementById(tBtn.dataset.togglePass);
          if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
        });
      });

      document.getElementById('custLoginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const resp = await api('/api/customer/auth/login', {
            method: 'POST',
            body: JSON.stringify({
              email: document.getElementById('clEmail').value.trim(),
              password: document.getElementById('clPass').value
            })
          });
          navigateAfterAuth(resp.customer);
        } catch (err) {
          if (err.data?.requiresVerification) {
            pendingOtpEmail = err.data.email;
            pendingOtpPurpose = err.data.purpose || 'verify_email';
            renderAuthView(googleEnabled, null, registrationEnabled);
            showMsg(err.message, false);
            return;
          }
          showMsg(err.message, true);
        }
      });
    } else {
      body.innerHTML = `
        <form id="custRegForm">
          <div class="field" style="margin-bottom:12px;">
            <label for="crName">الاسم الكامل</label>
            <input type="text" id="crName" class="ee-input" placeholder="الاسم الكريم" required>
          </div>
          <div class="field" style="margin-bottom:12px;">
            <label for="crEmail">البريد الإلكتروني</label>
            <input type="email" id="crEmail" class="ee-input" dir="ltr" placeholder="name@example.com" required>
          </div>
          <div class="field" style="margin-bottom:12px;">
            <label for="crPhone">رقم الجوال (اختياري)</label>
            <input type="tel" id="crPhone" data-ee-phone class="ee-input" dir="ltr" placeholder="114 200 9426">
          </div>
          <div class="field" style="margin-bottom:16px;">
            <label for="crPass">كلمة المرور (8 أحرف على الأقل)</label>
            <input type="password" id="crPass" class="ee-input" dir="ltr" placeholder="••••••••" required>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">إنشاء حساب وإرسال رمز التحقق</button>
        </form>
      `;
      window.EEUI?.initPhonePickers?.();
      document.getElementById('custRegForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const phoneInput = document.getElementById('crPhone');
          const phone = phoneInput?.value.trim()
            ? (window.EEUI?.getFullPhone ? window.EEUI.getFullPhone(phoneInput) : phoneInput.value.trim())
            : '';
          const email = document.getElementById('crEmail').value.trim();
          await api('/api/customer/auth/register', {
            method: 'POST',
            body: JSON.stringify({
              name: document.getElementById('crName').value.trim(),
              email,
              phone,
              password: document.getElementById('crPass').value
            })
          });
          pendingOtpEmail = email;
          pendingOtpPurpose = 'verify_email';
          renderAuthView(googleEnabled, null, registrationEnabled);
        } catch (err) {
          showMsg(err.message, true);
        }
      });
    }
  }

  function getCountryList() {
    const base = window.EEUI?.PHONE_COUNTRIES || [
      { iso: 'eg', name: 'مصر', code: '+20' },
      { iso: 'sa', name: 'السعودية', code: '+966' },
      { iso: 'ae', name: 'الإمارات', code: '+971' },
      { iso: 'kw', name: 'الكويت', code: '+965' },
      { iso: 'qa', name: 'قطر', code: '+974' },
      { iso: 'bh', name: 'البحرين', code: '+973' },
      { iso: 'om', name: 'عُمان', code: '+968' }
    ];
    return base;
  }

  function splitPhoneAndDial(rawPhone, savedDial) {
    const countries = getCountryList();
    const clean = String(rawPhone || '').trim();
    const sorted = [...countries].sort((a, b) => b.code.length - a.code.length);
    const matched = sorted.find((c) => clean.startsWith(c.code))
      || countries.find((c) => c.code === savedDial)
      || countries[0];
    const localNum = clean.startsWith(matched.code) ? clean.slice(matched.code.length).trim() : clean.replace(/^\+/, '');
    return { dial: matched.code, iso: matched.iso, localNum };
  }

  async function renderDashboard(customer, deniedAdmin = false) {
    const [bookingsData, sessionsData, walletData] = await Promise.all([
      api('/api/customer/bookings').catch(() => ({ bookings: [], refunds: [] })),
      api('/api/customer/sessions').catch(() => ({ sessions: [] })),
      api('/api/customer/wallet').catch(() => ({ balanceUsd: customer.walletBalanceUsd || 0, transactions: [] }))
    ]);
    const walletBal = Number(walletData?.balanceUsd ?? customer.walletBalanceUsd ?? 0);
    const walletTx = Array.isArray(walletData?.transactions) ? walletData.transactions : [];
    let sessions = sessionsData.sessions || [];
    const countries = getCountryList();
    const { dial, iso, localNum } = splitPhoneAndDial(customer.phone, customer.phoneCountry);

    const expDate = customer.sessionExpiresAt
      ? new Date(customer.sessionExpiresAt).toLocaleDateString('ar-EG', { dateStyle: 'medium' })
      : '7 أيام';

    const avatarInitial = esc((customer.name || '88').slice(0, 1).toUpperCase());
    const avatarHtml = customer.avatarUrl
      ? `<img src="${esc(customer.avatarUrl)}" alt="${esc(customer.name)}" referrerpolicy="no-referrer" onerror="this.remove();this.parentNode.textContent='${avatarInitial}';">`
      : avatarInitial;

    const currentCountryUpper = String(customer.country || 'EG').toUpperCase();
    const countryObj = countries.find((c) => c.iso.toUpperCase() === currentCountryUpper) || countries[0];

    const _qp = new URLSearchParams(window.location.search);
    const _linked = _qp.get('linked');
    const _err = _qp.get('error');
    root.innerHTML = `
      <div class="acc-dash">
        ${deniedAdmin ? '<div class="acc-msg show err">حسابك مسجل بنجاح كعميل، ولا يمتلك صلاحية الوصول إلى لوحة الإدارة.</div>' : ''}
        ${_linked === 'google' ? '<div class="acc-msg show ok">تم ربط حساب Google بحسابك بنجاح.</div>' : ''}
        ${_err === 'google_already_linked' ? '<div class="acc-msg show err">حساب Google هذا مرتبط بحساب آخر بالفعل.</div>' : _err ? '<div class="acc-msg show err">تعذر إتمام الربط عبر Google، يرجى المحاولة مرة أخرى.</div>' : ''}

        <section class="acc-profile-card ticks">
          <span class="tk" aria-hidden="true"></span>
          <div class="acc-profile-identity">
            <div class="acc-profile-avatar">
              <div class="acc-avatar" id="custAvatarPreview">${avatarHtml}</div>
              <button type="button" id="custAvatarEditBtn" class="acc-avatar-edit">
                <svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
                <span>تخصيص الأفتار</span>
              </button>
            </div>
            <div class="acc-profile-details">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <h2 style="margin:0;font-size:21px;color:var(--white);">${esc(customer.name)}</h2>
                <span style="font-size:11px;font-weight:800;padding:3px 9px;border-radius:999px;background:rgba(52,211,153,.14);color:#34d399;border:1px solid rgba(52,211,153,.3);">موثّق</span>
                ${customer.hasGoogle ? '<span style="font-size:11px;font-weight:800;padding:3px 9px;border-radius:999px;background:rgba(238,188,69,.14);color:var(--ice);border:1px solid rgba(238,188,69,.3);">Google</span>' : ''}
                ${customer.isAdmin ? `<span style="font-size:11px;font-weight:800;padding:3px 9px;border-radius:999px;background:rgba(238,188,69,.18);color:var(--ice);border:1px solid rgba(238,188,69,.42);">${esc(customer.adminRoleLabel || 'مشرف')}</span>` : ''}
              </div>
              <div class="acc-profile-email"><bdi dir="ltr">${esc(customer.email)}</bdi></div>
              <div style="margin-top:7px;font-size:12px;color:var(--ice);display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span>الجوال المحفوظ: <bdi dir="ltr">${esc(customer.phone || 'غير مضاف')}</bdi></span>
                <span style="display:inline-flex;align-items:center;gap:5px;">· <img src="https://flagcdn.com/w80/${esc(countryObj.iso)}.png" alt="" style="width:18px;height:13px;border-radius:2px;object-fit:contain;flex-shrink:0;"> ${esc(countryObj.name)}</span>
                <span>· الجلسة محفوظة حتى: ${esc(expDate)}</span>
              </div>
            </div>
          </div>
          <div class="acc-profile-actions">
            ${customer.isAdmin ? `<a href="${customer.adminRole === 'driver' ? '/driver' : '/admin'}" class="btn btn-primary" style="text-decoration:none;">${customer.adminRole === 'driver' ? 'منصة السائق ومهامي' : 'لوحة الإدارة'}</a>` : ''}
            <a href="/booking" class="btn ${customer.isAdmin ? 'btn-copy' : 'btn-primary'}" style="text-decoration:none;">حجز جديد</a>
            ${!customer.hasGoogle ? '<a href="/api/customer/auth/google?mode=link" class="btn-copy" style="text-decoration:none;">ربط بـ Google</a>' : (customer.hasPassword ? '<button type="button" id="custUnlinkGoogleBtn" class="btn-copy">فك ربط Google</button>' : '')}
            <button type="button" id="custLogoutBtn" class="btn-copy">تسجيل الخروج</button>
          </div>
        </section>

        <div class="acc-stat-row">
          <div class="acc-stat">
            <span class="acc-stat-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg></span>
            <div><strong>${esc(bookingsData.bookings.length)}</strong><span>إجمالي حجوزاتك</span></div>
          </div>
          <div class="acc-stat">
            <span class="acc-stat-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg></span>
            <div><strong>${esc(bookingsData.refunds.length)}</strong><span>طلبات الاسترجاع</span></div>
          </div>
          <div class="acc-stat">
            <span class="acc-stat-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg></span>
            <div><strong id="accDevicesCount">${esc(sessions.length)}</strong><span>الأجهزة النشطة الآن</span></div>
          </div>
          <div class="acc-stat">
            <span class="acc-stat-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"></rect><line x1="2" y1="10" x2="22" y2="10"></line></svg></span>
            <div><strong dir="ltr" style="color:#eebc45;">$${esc(walletBal)}</strong><span>رصيد المحفظة</span></div>
          </div>
        </div>

        <div class="acc-settings-grid">
          <section class="acc-settings-card">
            <div class="acc-card-head">
              <span class="acc-card-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg></span>
              <div>
                <h3>إعدادات الحساب والأمان</h3>
                <small>الاسم الكامل، الدولة، الجوال والتحقق الأمني</small>
              </div>
            </div>
            <form id="custProfileForm" class="acc-settings-form">
              <div class="acc-profile-fields">
                <div class="field">
                  <label for="pfName">الاسم الكامل</label>
                  <input type="text" id="pfName" class="ee-input" value="${esc(customer.name)}" required>
                </div>
                <div class="field">
                  <label id="pfCountryLabel">الدولة</label>
                  <div class="acc-country-wrap" id="accCountryWrap">
                    <input type="hidden" id="pfCountry" value="${esc(countryObj.iso.toUpperCase())}">
                    <button type="button" class="acc-country-btn" id="accCountryBtn" aria-labelledby="pfCountryLabel accCountryLabel" aria-haspopup="listbox" aria-expanded="false">
                      <span class="acc-country-val">
                        <img class="acc-country-flag" id="accCountryFlag" src="https://flagcdn.com/w80/${esc(countryObj.iso)}.png" alt="${esc(countryObj.iso.toUpperCase())}">
                        <span id="accCountryLabel">${esc(countryObj.name)}</span>
                      </span>
                      <svg class="acc-country-chev" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>
                    </button>
                    <div class="acc-country-menu" id="accCountryMenu" role="listbox">
                      <input type="search" class="ee-input acc-country-search" id="accCountrySearch" placeholder="ابحث عن الدولة...">
                      <div class="acc-country-list" id="accCountryList"></div>
                    </div>
                  </div>
                </div>
                <div class="field acc-profile-phone">
                  <label for="pfPhone">رقم الجوال</label>
                  <input type="tel" id="pfPhone" data-ee-phone data-dial-code="${esc(dial)}" data-iso="${esc(iso)}" class="ee-input" dir="ltr" value="${esc(localNum)}" placeholder="114 200 9426">
                </div>
              </div>
              <div class="acc-security-row">
                <label class="acc-toggle-card">
                  <span><strong style="display:block;font-size:13.5px;">التحقق عند تسجيل الدخول (OTP)</strong><small style="color:var(--titanium-dim);">اطلب رمز تحقق بعد إدخال كلمة المرور.</small></span>
                  <span class="acc-switch">
                    <input type="checkbox" id="pfOtpEnabled" ${customer.otpEnabled !== false ? 'checked' : ''}>
                    <span class="acc-switch-track" aria-hidden="true"></span>
                  </span>
                </label>
              </div>
              <div class="acc-form-actions">
                <button type="submit" class="btn btn-primary">حفظ الإعدادات</button>
              </div>
              <div id="profMsg" class="acc-msg" role="status"></div>
            </form>
          </section>

          <section class="acc-settings-card">
            <div class="acc-card-head">
              <span class="acc-card-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg></span>
              <div>
                <h4>${customer.hasPassword ? 'تغيير كلمة المرور' : 'تعيين كلمة مرور للحساب'}</h4>
                <small>استخدم كلمة مرور قوية لا تقل عن 8 أحرف</small>
              </div>
            </div>
            <form id="custPassForm" class="acc-settings-form">
              <div class="acc-password-fields">
                ${customer.hasPassword ? `
                  <div class="field">
                    <label for="pfCurrPass">كلمة المرور الحالية</label>
                    <input type="password" id="pfCurrPass" class="ee-input" dir="ltr" autocomplete="current-password" required>
                  </div>
                ` : ''}
                <div class="field">
                  <label for="pfNewPass">كلمة المرور الجديدة (8 أحرف على الأقل)</label>
                  <input type="password" id="pfNewPass" class="ee-input" dir="ltr" autocomplete="new-password" required>
                </div>
              </div>
              <div class="acc-form-actions">
                <button type="submit" class="btn-copy acc-password-submit">${customer.hasPassword ? 'تحديث كلمة المرور' : 'حفظ كلمة المرور'}</button>
              </div>
              <div id="passMsg" class="acc-msg" role="status"></div>
            </form>
          </section>
        </div>

        <section class="acc-list-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div>
              <h3 style="margin:0;color:var(--ice);">الأجهزة المتصلة بحسابك (${sessions.length})</h3>
              <p style="margin:4px 0 0;font-size:12.5px;color:var(--titanium-dim);">يمكنك معرفة كل جهاز متصل بحسابك وطرد أي جهاز بعد التأكيد برمز تحقق OTP لبريدك.</p>
            </div>
          </div>
          <div id="devMsg" class="acc-msg" role="status" style="margin-top:12px;"></div>
          <div id="accDevicesList"></div>
        </section>

        <section class="acc-list-card">
          <h3 style="margin:0;color:var(--ice);">حجوزاتي (${bookingsData.bookings.length})</h3>
          ${bookingsData.bookings.length ? bookingsData.bookings.map((b) => `
            <div class="acc-item">
              <div style="display:flex;justify-content:space-between;gap:8px;font-size:13px;">
                <strong dir="ltr">#${esc(String(b.id).slice(0, 8))}</strong>
                <span style="color:var(--ice);">${esc(b.status)}</span>
              </div>
              <pre style="white-space:pre-wrap;margin:8px 0 0;font-family:inherit;font-size:13px;color:var(--titanium);">${esc(b.details)}</pre>
            </div>
          `).join('') : `
            <div class="acc-empty">
              <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
              <span>لا توجد حجوزات مرتبطة بحسابك حتى الآن.</span>
              <a href="/booking" class="btn btn-primary" style="text-decoration:none;height:40px;padding:0 18px;font-size:13px;">ابدأ حجزك الأول</a>
            </div>
          `}
        </section>

        <section class="acc-list-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <h3 style="margin:0;color:var(--ice);">محفظة العميل (<bdi dir="ltr">$${esc(walletBal)}</bdi>)</h3>
            <span style="font-size:12px;color:var(--titanium-dim);">يُضاف الرصيد يدوياً من الإدارة ويمكن استخدامه مباشرة في الحجوزات</span>
          </div>
          ${walletTx.length ? walletTx.map((tx) => `
            <div class="acc-item" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;font-size:13px;">
              <div>
                <strong style="color:${tx.type === 'credit' ? '#34d399' : '#f87171'};" dir="ltr">${tx.type === 'credit' ? '+' : '-'}$${esc(tx.amount_usd)}</strong>
                <span style="margin-inline-start:8px;color:var(--titanium);">${esc(tx.description || (tx.type === 'credit' ? 'إضافة رصيد' : 'خصم حجز'))}</span>
              </div>
              <div style="font-size:12px;color:var(--titanium-dim);" dir="ltr">الرصيد بعد العملية: $${esc(tx.balance_after)} · ${esc(String(tx.created_at || '').slice(0, 10))}</div>
            </div>
          `).join('') : `
            <div class="acc-empty">
              <svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"></rect><line x1="2" y1="10" x2="22" y2="10"></line></svg>
              <span>لا توجد حركات مالية في المحفظة حتى الآن.</span>
            </div>
          `}
        </section>

        <section class="acc-list-card">
          <h3 style="margin:0;color:var(--ice);">طلبات الاسترجاع (${bookingsData.refunds.length})</h3>
          ${bookingsData.refunds.length ? bookingsData.refunds.map((r) => `
            <div class="acc-item" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:13px;">
              <strong dir="ltr">${esc(r.reference_code)}</strong>
              <span>الحجز: <bdi dir="ltr">${esc(r.booking_ref)}</bdi></span>
              <span style="color:var(--ice);">${esc(r.status)}</span>
            </div>
          `).join('') : `
            <div class="acc-empty">
              <svg viewBox="0 0 24 24"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
              <span>لا توجد طلبات استرجاع مسجلة.</span>
            </div>
          `}
        </section>
      </div>
    `;

    window.EEUI?.initPhonePickers?.();

    // Custom Flag Country Picker
    const cWrap = document.getElementById('accCountryWrap');
    const cBtn = document.getElementById('accCountryBtn');
    const cSearch = document.getElementById('accCountrySearch');
    const cList = document.getElementById('accCountryList');
    const cInput = document.getElementById('pfCountry');
    const cFlag = document.getElementById('accCountryFlag');
    const cLbl = document.getElementById('accCountryLabel');

    function renderCountryList(q = '') {
      const term = q.trim().toLowerCase();
      const filtered = countries.filter((c) => !term || `${c.name} ${c.en || ''} ${c.iso} ${c.code}`.toLowerCase().includes(term));
      cList.innerHTML = filtered.map((c) => {
        const up = c.iso.toUpperCase();
        const isSel = cInput.value === up;
        return `
          <button type="button" class="acc-country-opt ${isSel ? 'active' : ''}" data-ciso="${esc(up)}" data-clbl="${esc(c.name)}">
            <span class="acc-country-opt-main">
              <img class="acc-country-flag" src="https://flagcdn.com/w80/${esc(c.iso)}.png" alt="${esc(up)}">
              <span>${esc(c.name)}</span>
            </span>
            <span class="en" dir="ltr" style="font-size:11.5px;color:var(--titanium-dim);">${esc(c.code)}</span>
          </button>
        `;
      }).join('') || '<div style="padding:12px;text-align:center;font-size:12px;color:var(--titanium-dim);">لا توجد دولة مطابقة</div>';

      cList.querySelectorAll('.acc-country-opt').forEach((opt) => {
        opt.addEventListener('click', () => {
          const up = opt.dataset.ciso;
          const isoLow = up.toLowerCase();
          cInput.value = up;
          cFlag.src = `https://flagcdn.com/w80/${isoLow}.png`;
          cFlag.alt = up;
          cLbl.textContent = opt.dataset.clbl;
          cWrap.classList.remove('open');
          cBtn.setAttribute('aria-expanded', 'false');
        });
      });
    }

    cBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const opening = !cWrap.classList.contains('open');
      cWrap.classList.toggle('open', opening);
      cBtn.setAttribute('aria-expanded', String(opening));
      if (opening) {
        cSearch.value = '';
        renderCountryList('');
        setTimeout(() => cSearch.focus(), 20);
      }
    });
    cSearch?.addEventListener('click', (e) => e.stopPropagation());
    cSearch?.addEventListener('input', () => renderCountryList(cSearch.value));
    document.addEventListener('click', (e) => {
      if (cWrap && !cWrap.contains(e.target)) {
        cWrap.classList.remove('open');
        cBtn?.setAttribute('aria-expanded', 'false');
      }
    });

    const devicesListEl = document.getElementById('accDevicesList');
    const devMsgEl = document.getElementById('devMsg');

    function renderDevicesList() {
      const cntEl = document.getElementById('accDevicesCount');
      if (cntEl) cntEl.textContent = String(sessions.length);
      devicesListEl.innerHTML = sessions.length ? sessions.map((s) => {
        const isMobile = /iphone|ipad|android/i.test(s.deviceLabel || '');
        const lastSeen = s.lastSeenAt ? new Date(s.lastSeenAt).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
        return `
          <div class="acc-device-card">
            <div class="acc-device-main">
              <span class="acc-device-ico" aria-hidden="true">
                ${isMobile
                  ? '<svg viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect><line x1="12" y1="18" x2="12.01" y2="18"></line></svg>'
                  : '<svg viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>'
                }
              </span>
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong style="font-size:14px;color:var(--white);">${esc(s.deviceLabel)}</strong>
                  ${s.isCurrent ? '<span style="font-size:11px;font-weight:800;padding:2px 9px;border-radius:999px;background:rgba(52,211,153,.14);color:#34d399;border:1px solid rgba(52,211,153,.3);">هذا الجهاز</span>' : ''}
                </div>
                <div style="font-size:12px;color:var(--titanium-dim);margin-top:3px;">
                  <span>IP: <bdi dir="ltr">${esc(s.ip)}</bdi></span>
                  <span> · آخر نشاط: ${esc(lastSeen)}</span>
                </div>
              </div>
            </div>
            <div>
              ${s.isCurrent
                ? '<span style="font-size:12px;color:var(--titanium-dim);">الجلسة الحالية</span>'
                : `<button type="button" class="acc-kick-btn" data-kick-sid="${esc(s.id)}" data-kick-lbl="${esc(s.deviceLabel)}">طرد الجهاز (OTP)</button>`
              }
            </div>
          </div>
        `;
      }).join('') : '<div class="acc-empty"><span>لا توجد جلسات أخرى مسجلة.</span></div>';

      devicesListEl.querySelectorAll('[data-kick-sid]').forEach((kBtn) => {
        kBtn.addEventListener('click', async () => {
          const sid = kBtn.dataset.kickSid;
          const lbl = kBtn.dataset.kickLbl;
          kBtn.disabled = true;
          try {
            await api('/api/customer/sessions/request-kick-otp', {
              method: 'POST',
              body: JSON.stringify({ sessionId: sid })
            });
            openAccModal('تأكيد طرد الجهاز برمز OTP', `
              <p style="font-size:13px;color:var(--titanium);margin-top:0;line-height:1.7;">تم إرسال رمز تحقق مكوّن من 6 أرقام إلى <strong dir="ltr">${esc(customer.email)}</strong> لطرد الجهاز:<br><strong style="color:var(--ice);">${esc(lbl)}</strong></p>
              <div id="kickOtpMsg" class="acc-msg" role="status"></div>
              <form id="kickOtpForm">
                <div class="field" style="margin-bottom:16px;">
                  <label>أدخل رمز OTP لتنفيذ الطرد</label>
                  <div class="acc-otp-boxes">
                    ${[0,1,2,3,4,5].map((i) => `<input type="text" class="acc-otp-box kick-otp-box" maxlength="1" inputmode="numeric" data-idx="${i}">`).join('')}
                  </div>
                </div>
                <button type="submit" class="btn btn-primary" style="width:100%;">تأكيد طرد الجهاز الآن</button>
              </form>
            `);
            const boxes = Array.from(document.querySelectorAll('.kick-otp-box'));
            boxes[0]?.focus();
            boxes.forEach((box, i) => {
              box.addEventListener('input', () => {
                box.value = box.value.replace(/\D/g, '').slice(-1);
                box.classList.toggle('filled', Boolean(box.value));
                if (box.value && boxes[i + 1]) boxes[i + 1].focus();
              });
              box.addEventListener('keydown', (e) => {
                if (e.key === 'Backspace' && !box.value && boxes[i - 1]) boxes[i - 1].focus();
              });
              box.addEventListener('paste', (e) => {
                const digits = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
                if (!digits) return;
                e.preventDefault();
                digits.split('').forEach((d, idx) => {
                  if (boxes[idx]) {
                    boxes[idx].value = d;
                    boxes[idx].classList.add('filled');
                  }
                });
                boxes[Math.min(5, digits.length - 1)]?.focus();
              });
            });

            document.getElementById('kickOtpForm').addEventListener('submit', async (ev) => {
              ev.preventDefault();
              const kMsg = document.getElementById('kickOtpMsg');
              const code = boxes.map((b) => b.value).join('');
              try {
                await api('/api/customer/sessions/kick', {
                  method: 'POST',
                  body: JSON.stringify({ sessionId: sid, code })
                });
                closeAccModal();
                const fresh = await api('/api/customer/sessions');
                sessions = fresh.sessions || [];
                renderDevicesList();
                if (devMsgEl) {
                  devMsgEl.textContent = `تم طرد الجهاز (${lbl}) وإنهاء جلسته بنجاح.`;
                  devMsgEl.className = 'acc-msg show ok';
                }
              } catch (err) {
                kMsg.textContent = err.message;
                kMsg.className = 'acc-msg show err';
              }
            });
          } catch (err) {
            if (devMsgEl) {
              devMsgEl.textContent = err.message;
              devMsgEl.className = 'acc-msg show err';
            }
          } finally {
            kBtn.disabled = false;
          }
        });
      });
    }
    renderDevicesList();

    document.getElementById('custAvatarEditBtn').addEventListener('click', () => {
      const hasGooglePic = Boolean(customer.googleAvatarUrl);
      const initChar = esc((customer.name || '88').slice(0, 1).toUpperCase());
      openAccModal('تخصيص صورة الأفتار', `
        <div id="avMsg" class="acc-msg" role="status"></div>
        <div class="field" style="margin-bottom:14px;">
          <label>رفع صورة خاصة (من جهازك)</label>
          <input type="file" id="avFileInput" accept="image/png,image/jpeg,image/webp" class="ee-input" style="padding:10px;">
        </div>
        <div class="acc-avatar-opts">
          <button type="button" id="avGoogleBtn" class="acc-avatar-opt ${customer.avatarStyle === 'google' ? 'active' : ''}" ${hasGooglePic ? '' : 'disabled'}>
            <span class="acc-avatar-opt-left">
              <span class="acc-av-mini">
                ${hasGooglePic
                  ? `<img src="${esc(customer.googleAvatarUrl)}" alt="Google">`
                  : '<svg viewBox="0 0 24 24" style="width:20px;height:20px;"><path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"/></svg>'
                }
              </span>
              <span>
                <strong style="display:block;font-size:13.5px;">استخدام صورة حساب Google</strong>
                <small style="color:var(--titanium-dim);font-size:11.5px;">${hasGooglePic ? 'استيراد صورتك من Google مباشرة' : 'سجّل الدخول عبر Google لاستيراد صورتك'}</small>
              </span>
            </span>
          </button>

          <button type="button" id="avResetBtn" class="acc-avatar-opt ${!customer.avatarUrl ? 'active' : ''}">
            <span class="acc-avatar-opt-left">
              <span class="acc-av-mini">${initChar}</span>
              <span>
                <strong style="display:block;font-size:13.5px;">الأفتار الافتراضي بالحرف (${initChar})</strong>
                <small style="color:var(--titanium-dim);font-size:11.5px;">الحرف الأول من اسمك بإطار ذهبي</small>
              </span>
            </span>
          </button>
        </div>
      `);

      const avMsg = document.getElementById('avMsg');

      async function saveAvatarPayload(payload) {
        try {
          const res = await api('/api/customer/avatar', { method: 'POST', body: JSON.stringify(payload) });
          customer.avatarUrl = res.avatarUrl || '';
          customer.avatarStyle = res.avatarStyle || 'default';
          closeAccModal();
          window.EEUI?.refreshAuthNav?.();
          await renderDashboard(customer);
        } catch (err) {
          avMsg.textContent = err.message;
          avMsg.className = 'acc-msg show err';
        }
      }

      document.getElementById('avFileInput').addEventListener('change', (ev) => {
        const file = ev.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 256;
            canvas.height = 256;
            const ctx = canvas.getContext('2d');
            const minSide = Math.min(img.width, img.height);
            const sx = (img.width - minSide) / 2;
            const sy = (img.height - minSide) / 2;
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 256, 256);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
            saveAvatarPayload({ mode: 'upload', dataUrl });
          };
          img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
      });

      document.getElementById('avGoogleBtn')?.addEventListener('click', () => saveAvatarPayload({ mode: 'google' }));
      document.getElementById('avResetBtn')?.addEventListener('click', () => saveAvatarPayload({ mode: 'reset' }));
    });

    document.getElementById('custProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msgEl = document.getElementById('profMsg');
      const phoneEl = document.getElementById('pfPhone');
      const fullPhone = phoneEl?.value.trim()
        ? (window.EEUI?.getFullPhone ? window.EEUI.getFullPhone(phoneEl) : phoneEl.value.trim())
        : '';
      const phoneCountry = phoneEl?.dataset?.dialCode || '+20';
      const country = document.getElementById('pfCountry')?.value || 'EG';
      try {
        await api('/api/customer/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            name: document.getElementById('pfName').value.trim(),
            phone: fullPhone,
            phoneCountry,
            country,
            otpEnabled: document.getElementById('pfOtpEnabled').checked
          })
        });
        customer.name = document.getElementById('pfName').value.trim();
        customer.phone = fullPhone;
        customer.phoneCountry = phoneCountry;
        customer.country = country;
        window.EEUI?.refreshAuthNav?.();
        msgEl.textContent = 'تم حفظ بيانات الحساب والدولة وإعدادات OTP بنجاح.';
        msgEl.className = 'acc-msg show ok';
      } catch (err) {
        msgEl.textContent = err.message;
        msgEl.className = 'acc-msg show err';
      }
    });

    document.getElementById('custPassForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msgEl = document.getElementById('passMsg');
      try {
        await api('/api/customer/password', {
          method: 'POST',
          body: JSON.stringify({
            currentPassword: document.getElementById('pfCurrPass')?.value || '',
            newPassword: document.getElementById('pfNewPass').value
          })
        });
        msgEl.textContent = 'تم حفظ كلمة المرور بنجاح.';
        msgEl.className = 'acc-msg show ok';
        e.target.reset();
      } catch (err) {
        msgEl.textContent = err.message;
        msgEl.className = 'acc-msg show err';
      }
    });

    document.getElementById('custUnlinkGoogleBtn')?.addEventListener('click', async () => {
      try {
        await api('/api/customer/auth/google/unlink', { method: 'POST' });
        showMsg('تم فك ربط حساب Google بنجاح.');
        setTimeout(() => window.location.reload(), 650);
      } catch (err) {
        showMsg(err.message || 'تعذر فك ربط Google', true);
      }
    });

    document.getElementById('custLogoutBtn').addEventListener('click', async () => {
      await api('/api/customer/auth/logout', { method: 'POST' });
      window.location.reload();
    });
  }

  async function init() {
    const errParam = new URLSearchParams(window.location.search).get('error');
    try {
      const me = await api('/api/customer/auth/me');
      if (me.authenticated && me.customer) {
        if (nextUrl === '/driver' && me.customer.isAdmin && ['driver', 'developer', 'super_admin'].includes(me.customer.adminRole)) {
          try {
            const chk = await fetch('/api/driver/me', { cache: 'no-store' });
            if (chk.ok) { window.location.replace('/driver'); return; }
          } catch {}
        }
        if (nextUrl === '/admin' && me.customer.isAdmin) {
          window.location.replace(me.customer.adminRole === 'driver' ? '/driver' : '/admin');
          return;
        }
        await renderDashboard(me.customer, nextUrl === '/admin' && !me.customer.isAdmin);
      } else {
        renderAuthView(Boolean(me.googleEnabled), errParam, me.registrationEnabled !== false);
      }
    } catch {
      renderAuthView(false, errParam);
    }
  }

  init();
})();
