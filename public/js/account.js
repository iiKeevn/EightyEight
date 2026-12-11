(function () {
  // English for the portal: reuses the site's translation engine (loaded before this file).
  const I = window.EEI18N;
  if (!I || !I.extend) return;
  I.extend({
    'نسيت كلمة المرور؟': 'Forgot your password?',
    'اكتب بريدك الإلكتروني وراح نرسل لك رمز من 6 أرقام لتعيين كلمة مرور جديدة.': 'Enter your email and we will send you a 6-digit code to set a new password.',
    'إرسال الرمز': 'Send code',
    'رجوع لتسجيل الدخول': 'Back to sign in',
    'رمز التحقق': 'Verification code',
    'كلمة المرور الجديدة (8 أحرف على الأقل)': 'New password (at least 8 characters)',
    'حفظ كلمة المرور الجديدة': 'Save new password',
    'إعادة إرسال الرمز': 'Resend code',
    'إذا كان البريد مسجلاً عندنا وصلك الرمز الحين. تفقد الوارد والرسائل غير المرغوبة.': 'If this email is registered, your code is on its way. Check your inbox and spam folder.',
    'تم إرسال رمز جديد إلى بريدك.': 'A new code was sent to your email.',
    'تم تغيير كلمة المرور. سجّل دخولك بكلمتك الجديدة.': 'Your password was changed. Sign in with your new password.',
    'بوابة العملاء': 'Client Portal',
    'بوابة العملاء — EIGHTY EIGHT': 'Client Portal — EIGHTY EIGHT',
    'سجّل دخولك لتتابع رحلاتك ورصيدك، وتتعبّى بياناتك تلقائياً في كل حجز.': 'Sign in to follow your trips and balance, and have your details filled in automatically on every booking.',
    'رحلتك القادمة جاهزة تحت.': 'Your next trip is below.',
    'ما عندك رحلة قادمة حالياً.': 'You have no upcoming trip right now.',
    'جاهزين لأول رحلة معك.': 'Ready for your first trip with us.',
    'أو عبر البريد الإلكتروني': 'or with email',
    'حساب جديد': 'New account',
    'البريد الإلكتروني': 'Email',
    'كلمة المرور': 'Password',
    'إظهار كلمة المرور': 'Show password',
    'الاسم الكريم': 'Full name',
    'كلمة المرور (8 أحرف على الأقل)': 'Password (at least 8 characters)',
    'إنشاء حساب وإرسال رمز التحقق': 'Create account and send code',
    'رمز التحقق (OTP)': 'Verification code (OTP)',
    'تأكيد الرمز والدخول': 'Confirm code and sign in',
    'إعادة إرسال الرمز': 'Resend code',
    'تم إرسال رمز تحقق جديد إلى بريدك الإلكتروني.': 'A new verification code was sent to your email.',
    'حدث خطأ غير متوقع.': 'An unexpected error occurred.',
    'إنشاء الحسابات الجديدة متوقف حالياً من الإدارة — يمكنك تسجيل الدخول بحسابك المسجل.': 'New sign-ups are currently paused. You can still sign in with your existing account.',
    'إنشاء الحسابات الجديدة متوقف حالياً من الإدارة.': 'New sign-ups are currently paused.',
    'هذا الحساب موقوف حالياً. تواصل مع الإدارة للمساعدة.': 'This account is currently suspended. Contact us for help.',
    'حساب Google هذا مرتبط بحساب آخر بالفعل.': 'This Google account is already linked to another account.',
    'حساب Google هذا مرتبط بحساب آخر.': 'This Google account is already linked to another account.',
    'تعذر إتمام تسجيل الدخول عبر Google، يرجى المحاولة مرة أخرى.': 'Google sign-in could not be completed. Please try again.',
    'تعذر الربط عبر Google، حاول مرة ثانية.': 'Could not link Google. Please try again.',
    'تم ربط حساب Google بحسابك.': 'Your Google account is now linked.',
    'تم فك ربط حساب Google بنجاح.': 'Google account unlinked.',
    'تعذر فك ربط Google': 'Could not unlink Google',
    'بانتظار المراجعة': 'Awaiting review',
    'تواصلنا معك': 'We contacted you',
    'مؤكد': 'Confirmed',
    'مكتمل': 'Completed',
    'ملغي': 'Cancelled',
    'السائق في الطريق إليك': 'Driver is on the way',
    'السائق وصل لموقعك': 'Driver has arrived',
    'الرحلة جارية الآن': 'Trip in progress',
    'قيد المراجعة': 'Under review',
    'تمت الموافقة': 'Approved',
    'تم الاسترجاع': 'Refunded',
    'مرفوض': 'Rejected',
    'الموعد يُحدد مع الفريق': 'Time to be set with the team',
    'اليوم ·': 'Today ·',
    'غداً ·': 'Tomorrow ·',
    'اليوم': 'Today',
    'غداً': 'Tomorrow',
    'خدمة المطار': 'Airport service',
    'سيارة بسائق': 'Car with driver',
    'رحلة': 'Flight',
    'جهاز مسجل دخول': 'signed-in devices',
    'من': 'From',
    'إلى': 'To',
    'الاستلام': 'Pickup',
    'استلمنا الطلب': 'Received',
    'تم التأكيد': 'Confirmed',
    'في الطريق': 'On the way',
    'اكتملت': 'Done',
    'حسابك مسجل كعميل، ولا يملك صلاحية الدخول للوحة الإدارة.': 'Your account is a customer account and cannot access the admin panel.',
    'منصة السائق': 'Driver platform',
    'لوحة الإدارة': 'Admin panel',
    'رحلتك القادمة': 'Your next trip',
    'مراحل الحجز': 'Booking stages',
    'متابعة الحجز والمحادثة': 'Track booking & chat',
    'متابعة الحجز': 'Track booking',
    'عرض التفاصيل': 'View details',
    'واتساب': 'WhatsApp',
    'احجز رحلتك الجاية': 'Book your next trip',
    'احجز رحلتك الأولى': 'Book your first trip',
    'سيارة بسائق أو استقبال مطار، خلال دقيقتين.': 'A car with driver or airport pickup, in two minutes.',
    'أقسام الحساب': 'Account sections',
    'حجوزاتي': 'My bookings',
    'المحفظة': 'Wallet',
    'حسابي': 'My account',
    'ما عندك حجوزات ثانية غير رحلتك القادمة.': 'You have no other bookings besides your next trip.',
    'تصفية الحجوزات': 'Filter bookings',
    'ما عندك حجوزات بعد. أول حجز تسويه يطلع هنا مع كل تحديثاته.': 'No bookings yet. Your first booking will appear here with every update.',
    'ما عندك حجوزات حالية.': 'You have no current bookings.',
    'لا توجد حجوزات هنا.': 'No bookings here.',
    'طلبات الاسترجاع': 'Refund requests',
    'رصيدك الحالي': 'Your current balance',
    'تضيفه الإدارة لحسابك، ويُخصم تلقائياً من حجوزاتك القادمة.': 'Added to your account by our team and deducted automatically from your upcoming bookings.',
    'آخر الحركات': 'Recent activity',
    'إضافة رصيد': 'Credit added',
    'خصم من حجز': 'Booking deduction',
    'لا توجد حركات في المحفظة بعد.': 'No wallet activity yet.',
    'تغيير الصورة': 'Change photo',
    'الاسم': 'Name',
    'الدولة': 'Country',
    'ابحث عن الدولة...': 'Search country...',
    'لا توجد دولة مطابقة': 'No matching country',
    'رقم الجوال': 'Phone number',
    '— نربط به حجوزاتك ونتواصل معك عليه': '— we link your bookings to it and contact you on it',
    'حفظ البيانات': 'Save details',
    'تغيير كلمة المرور': 'Change password',
    'تعيين كلمة مرور': 'Set a password',
    'للدخول بالبريد بدون Google': 'To sign in by email without Google',
    'كلمة المرور الحالية': 'Current password',
    'كلمة المرور الجديدة (8 أحرف على الأقل)': 'New password (at least 8 characters)',
    'تحديث كلمة المرور': 'Update password',
    'حفظ كلمة المرور': 'Save password',
    'تم حفظ كلمة المرور بنجاح.': 'Password saved.',
    'الأمان والأجهزة': 'Security & devices',
    'رمز تحقق عند الدخول': 'Verification code on sign-in',
    'نرسل رمزاً لبريدك بعد كلمة المرور.': 'We email you a code after your password.',
    'ربط حساب Google': 'Link Google account',
    'فك ربط Google': 'Unlink Google',
    'تسجيل الخروج': 'Sign out',
    'ملخص الحساب': 'Account summary',
    'حجوزاتك': 'Your bookings',
    'رحلات مكتملة': 'Completed trips',
    'رصيد المحفظة': 'Wallet balance',
    'احجز رحلة جديدة': 'Book a new trip',
    'تحتاج مساعدة؟': 'Need help?',
    'فريقنا متاح على مدار الساعة.': 'Our team is available around the clock.',
    'مركز الدعم': 'Support center',
    'هذا الجهاز': 'This device',
    'الجلسة الحالية': 'Current session',
    'إخراج هذا الجهاز': 'Sign this device out',
    'لا توجد جلسات أخرى مسجلة.': 'No other sessions.',
    'تم حفظ بياناتك.': 'Your details were saved.',
    'تم تفعيل رمز التحقق عند الدخول.': 'Sign-in verification code turned on.',
    'تم إيقاف رمز التحقق عند الدخول.': 'Sign-in verification code turned off.',
    'تخصيص صورة الأفتار': 'Customize your avatar',
    'رفع صورة خاصة (من جهازك)': 'Upload your own photo',
    'استخدام صورة حساب Google': 'Use your Google photo',
    'الأفتار الافتراضي بالحرف': 'Default letter avatar',
    'الحرف الأول من اسمك بإطار ذهبي': 'The first letter of your name in a gold frame',
    'إدارة الحساب': 'Manage account',
    'تأكيد طرد الجهاز الآن': 'Confirm sign-out of device',
    'تم طرد الجهاز': 'Device signed out',
    'أدخل رمز OTP لتنفيذ الطرد': 'Enter the OTP code to continue',
    'مصر': 'Egypt',
    'السعودية': 'Saudi Arabia',
    'الإمارات': 'United Arab Emirates',
    'الكويت': 'Kuwait',
    'قطر': 'Qatar',
    'البحرين': 'Bahrain',
    'عُمان': 'Oman'
  });
  I.addPatterns([
    [/^أهلاً،\s*(.+)$/, (n) => `Welcome, ${n}`],
    [/^(?:الحالية|حالية أخرى)\s*\((\d+)\)$/, (n) => `Current (${n})`],
    [/^السابقة\s*\((\d+)\)$/, (n) => `Past (${n})`],
    [/^الكل\s*\((\d+)\)$/, (n) => `All (${n})`],
    [/^(\d+)\s*أيام$/, (n) => `${n} days`],
    [/^(\d+)\s*(?:ركاب|راكب)$/, (n) => `${n} ${Number(n) === 1 ? 'passenger' : 'passengers'}`],
    [/^رحلة\s+(.+)$/, (f) => `Flight ${f}`],
    [/^السائق:\s*(.+)$/, (n) => `Driver: ${n}`],
    [/^للحجز\s+(.+)$/, (r) => `For booking ${r}`],
    [/^(\d+)\s*جهاز مسجل دخول$/, (n) => `${n} signed-in device${Number(n) === 1 ? '' : 's'}`],
    [/^[·\s]*آخر نشاط:\s*(.+)$/, (d) => `· Last active: ${d}`],
    [/^تم إرسال رمز تحقق مكوّن من 6 أرقام إلى\s*(.+)$/, (m) => `A 6-digit verification code was sent to ${m}`],
    [/^المتابعة عبر\s*(.+)$/, (m) => `Continue with ${m}`],
    [/^مرحباً، استفسار عن حجزي\s*(.+)$/, (r) => `Hello, I have a question about my booking ${r}`]
  ]);
})();
(function () {
  const root = document.getElementById('accountRoot');
  if (!root) return;

  let activeTab = 'login';
  let pendingOtpEmail = '';
  let pendingOtpPurpose = 'verify_email';
  const nextUrl = new URLSearchParams(window.location.search).get('next') || '';
  const formReturnUrl = /^\/f\/[a-z0-9_-]{2,60}$/.test(nextUrl) ? nextUrl : '';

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
    if (formReturnUrl) { window.location.replace(formReturnUrl); return; }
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

  // Password reset: '' = off, 'email' = asking for the address, 'code' = code + new password.
  let resetStep = '';
  let resetEmail = '';

  function renderAuthView(googleEnabled, errorParam, registrationEnabled = true) {
    if (!registrationEnabled) activeTab = 'login';
    root.innerHTML = `
      <div class="acc-shell">
        <div class="acc-card ticks">
          <span class="tk" aria-hidden="true"></span>
          ${!registrationEnabled ? '<div class="acc-reg-closed">إنشاء الحسابات الجديدة متوقف حالياً من الإدارة — يمكنك تسجيل الدخول بحسابك المسجل.</div>' : ''}
          ${googleEnabled ? `
            <a href="/api/customer/auth/google${formReturnUrl ? `?next=${encodeURIComponent(formReturnUrl)}` : ''}" class="acc-google-btn">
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
        resetStep = '';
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
          if (pendingOtpPurpose === 'verify_email') {
            window.eeTrack?.('CompleteRegistration', { contents: [{ content_id: 'account', content_type: 'product', content_name: 'Customer account' }], currency: 'USD' });
          }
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

    if (resetStep) {
      if (resetStep === 'email') {
        body.innerHTML = `
          <form id="resetEmailForm" class="acc-form-anim">
            <p style="font-size:13.5px;color:var(--titanium);margin-top:0;">اكتب بريدك الإلكتروني وراح نرسل لك رمز من 6 أرقام لتعيين كلمة مرور جديدة.</p>
            <div class="field" style="margin-bottom:16px;">
              <label for="rsEmail">البريد الإلكتروني</label>
              <input type="email" id="rsEmail" class="ee-input" dir="ltr" placeholder="name@example.com" value="${esc(resetEmail)}" required>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">إرسال الرمز</button>
            <button type="button" id="rsBack" class="btn-copy" style="width:100%;margin-top:10px;">رجوع لتسجيل الدخول</button>
          </form>`;
        document.getElementById('rsBack').addEventListener('click', () => { resetStep = ''; renderAuthView(googleEnabled, null, registrationEnabled); });
        document.getElementById('resetEmailForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          const email = document.getElementById('rsEmail').value.trim();
          try {
            await api('/api/customer/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
            resetEmail = email;
            resetStep = 'code';
            renderAuthView(googleEnabled, null, registrationEnabled);
            showMsg('إذا كان البريد مسجلاً عندنا وصلك الرمز الحين. تفقد الوارد والرسائل غير المرغوبة.', false);
          } catch (err) { showMsg(err.message, true); }
        });
      } else {
        body.innerHTML = `
          <form id="resetCodeForm" class="acc-form-anim">
            <p style="font-size:13.5px;color:var(--titanium);margin-top:0;">أدخل الرمز المرسل إلى <strong dir="ltr">${esc(resetEmail)}</strong> ثم كلمة المرور الجديدة.</p>
            <div class="field" style="margin-bottom:12px;">
              <label for="rsCode">رمز التحقق</label>
              <input type="text" id="rsCode" class="ee-input" dir="ltr" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="123456" required>
            </div>
            <div class="field" style="margin-bottom:16px;">
              <label for="rsPass">كلمة المرور الجديدة (8 أحرف على الأقل)</label>
              <div class="acc-pass-wrap">
                <input type="password" id="rsPass" class="ee-input" dir="ltr" placeholder="••••••••" minlength="8" style="padding-left:42px;padding-right:12px;" required>
                <button type="button" class="acc-pass-toggle" id="rsToggle" aria-label="إظهار كلمة المرور">👁</button>
              </div>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">حفظ كلمة المرور الجديدة</button>
            <button type="button" id="rsResend" class="btn-copy" style="width:100%;margin-top:10px;">إعادة إرسال الرمز</button>
            <button type="button" id="rsBack" class="btn-copy" style="width:100%;margin-top:10px;">رجوع لتسجيل الدخول</button>
          </form>`;
        document.getElementById('rsToggle').addEventListener('click', () => { const i = document.getElementById('rsPass'); i.type = i.type === 'password' ? 'text' : 'password'; });
        document.getElementById('rsBack').addEventListener('click', () => { resetStep = ''; renderAuthView(googleEnabled, null, registrationEnabled); });
        document.getElementById('rsResend').addEventListener('click', async () => {
          try {
            await api('/api/customer/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: resetEmail }) });
            showMsg('تم إرسال رمز جديد إلى بريدك.', false);
          } catch (err) { showMsg(err.message, true); }
        });
        document.getElementById('resetCodeForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await api('/api/customer/auth/reset-password', {
              method: 'POST',
              body: JSON.stringify({ email: resetEmail, code: document.getElementById('rsCode').value.trim(), newPassword: document.getElementById('rsPass').value })
            });
            resetStep = '';
            activeTab = 'login';
            renderAuthView(googleEnabled, null, registrationEnabled);
            showMsg('تم تغيير كلمة المرور. سجّل دخولك بكلمتك الجديدة.', false);
          } catch (err) { showMsg(err.message, true); }
        });
      }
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
          <button type="button" id="clForgot" class="acc-forgot-link" style="display:block;margin:12px auto 0;background:none;border:0;color:var(--ice,#eebc45);font:inherit;font-size:13px;cursor:pointer;text-decoration:underline;">نسيت كلمة المرور؟</button>
        </form>
      `;
      document.getElementById('clForgot').addEventListener('click', () => {
        resetEmail = document.getElementById('clEmail').value.trim();
        resetStep = 'email';
        renderAuthView(googleEnabled, null, registrationEnabled);
      });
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

  // Customer-facing wording for booking and trip states.
  const BOOKING_STATUS = {
    pending: { label: 'بانتظار المراجعة', tone: 'wait' },
    contacted: { label: 'تواصلنا معك', tone: 'info' },
    confirmed: { label: 'مؤكد', tone: 'ok' },
    completed: { label: 'مكتمل', tone: 'done' },
    cancelled: { label: 'ملغي', tone: 'off' }
  };
  const TRIP_STATUS = { en_route: 'السائق في الطريق إليك', arrived: 'السائق وصل لموقعك', in_progress: 'الرحلة جارية الآن' };
  const REFUND_STATUS = { pending: 'قيد المراجعة', approved: 'تمت الموافقة', refunded: 'تم الاسترجاع', rejected: 'مرفوض' };
  const SUPPORT_WA = '201142009426';
  const localYmd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  function isActiveBooking(b) {
    return b.status !== 'cancelled' && b.status !== 'completed' && b.driverStatus !== 'completed';
  }
  function tripStep(b) {
    if (b.status === 'completed' || b.driverStatus === 'completed') return 3;
    if (TRIP_STATUS[b.driverStatus]) return 2;
    if (b.status === 'confirmed') return 1;
    return 0;
  }
  function statusChip(b) {
    if (isActiveBooking(b) && TRIP_STATUS[b.driverStatus]) return `<span class="acc-chip is-live">${esc(TRIP_STATUS[b.driverStatus])}</span>`;
    const s = BOOKING_STATUS[b.status] || BOOKING_STATUS.pending;
    return `<span class="acc-chip is-${s.tone}">${esc(s.label)}</span>`;
  }
  function fmtTripDate(b) {
    if (!b.pickupDate) return 'الموعد يُحدد مع الفريق';
    const d = new Date(`${b.pickupDate}T12:00:00`);
    if (Number.isNaN(d.getTime())) return b.pickupDate;
    const today = localYmd(new Date());
    const tomorrow = localYmd(new Date(Date.now() + 86400000));
    const day = b.pickupDate === today ? 'اليوم' : b.pickupDate === tomorrow ? 'غداً' : d.toLocaleDateString(window.EEI18N?.getLang?.() === 'en' ? 'en-GB' : 'ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
    return `${day}${b.pickupTime ? ` · <bdi dir="ltr">${esc(b.pickupTime)}</bdi>` : ''}`;
  }
  function bookingTitle(b) {
    if (b.car) return b.car;
    if (b.serviceType === 'comfort' || /airport|مطار/i.test(b.serviceType || '')) return 'خدمة المطار';
    return 'سيارة بسائق';
  }
  // Pickup → drop-off as a small two-stop timeline; long Arabic addresses wrap inside it.
  function routeLine(b) {
    if (!b.pickupLocation && !b.dropoffLocation) return '';
    const stop = (label, v) => (v ? `<li><i aria-hidden="true"></i><small>${label}</small><span>${esc(v)}</span></li>` : '');
    return `<ol class="acc-route">${stop(b.dropoffLocation ? 'من' : 'الاستلام', b.pickupLocation)}${stop('إلى', b.dropoffLocation)}</ol>`;
  }
  function tripFacts(b, withDriver) {
    const f = [];
    if (b.durationDays > 1) f.push(`${b.durationDays} أيام`);
    if (b.passengers > 0) f.push(`${b.passengers} ${b.passengers > 10 ? 'راكب' : b.passengers > 2 ? 'ركاب' : 'راكب'}`);
    if (b.flight) f.push(`رحلة <bdi dir="ltr">${esc(b.flight)}</bdi>`);
    if (withDriver && b.driverName) f.push(`السائق: ${esc(b.driverName)}`);
    return f.length ? `<div class="acc-facts">${f.map((x) => `<span>${x}</span>`).join('')}</div>` : '';
  }
  const trackUrl = (b) => `/booking?request=${encodeURIComponent(b.id)}`;

  function nextTrip(bookings) {
    const today = localYmd(new Date());
    const active = bookings.filter(isActiveBooking);
    const live = active.find((b) => TRIP_STATUS[b.driverStatus]);
    if (live) return live;
    const dated = active.filter((b) => b.pickupDate && b.pickupDate >= today).sort((a, c) => `${a.pickupDate}${a.pickupTime}`.localeCompare(`${c.pickupDate}${c.pickupTime}`));
    return dated[0] || active.find((b) => !b.pickupDate) || null;
  }

  function bookingCard(b) {
    return `
      <article class="acc-bk">
        <div class="acc-bk-top">
          <div style="min-width:0;">
            <strong>${esc(bookingTitle(b))}</strong>
            <div class="acc-bk-date">${fmtTripDate(b)}</div>
          </div>
          ${statusChip(b)}
        </div>
        ${routeLine(b)}
        ${tripFacts(b, false)}
        <div class="acc-bk-foot">
          <span class="acc-bk-ref" dir="ltr">#${esc(String(b.id).slice(0, 8))}</span>
          ${b.priceUsd > 0 ? `<span class="acc-bk-price" dir="ltr">$${esc(b.priceUsd)}</span>` : ''}
          <a class="acc-link" href="${trackUrl(b)}">${isActiveBooking(b) ? 'متابعة الحجز' : 'عرض التفاصيل'}</a>
        </div>
      </article>`;
  }

  async function renderDashboard(customer, deniedAdmin = false) {
    const [bookingsData, sessionsData, walletData] = await Promise.all([
      api('/api/customer/bookings').catch(() => ({ bookings: [], refunds: [] })),
      api('/api/customer/sessions').catch(() => ({ sessions: [] })),
      api('/api/customer/wallet').catch(() => ({ balanceUsd: customer.walletBalanceUsd || 0, transactions: [] }))
    ]);
    const bookings = bookingsData.bookings || [];
    const refunds = bookingsData.refunds || [];
    const walletBal = Number(walletData?.balanceUsd ?? customer.walletBalanceUsd ?? 0);
    const walletTx = Array.isArray(walletData?.transactions) ? walletData.transactions : [];
    let sessions = sessionsData.sessions || [];
    const countries = getCountryList();
    const { dial, iso, localNum } = splitPhoneAndDial(customer.phone, customer.phoneCountry);

    const avatarInitial = esc((customer.name || '88').slice(0, 1).toUpperCase());
    const avatarHtml = customer.avatarUrl
      ? `<img src="${esc(customer.avatarUrl)}" alt="${esc(customer.name)}" referrerpolicy="no-referrer" onerror="this.remove();this.parentNode.textContent='${avatarInitial}';">`
      : avatarInitial;

    const currentCountryUpper = String(customer.country || 'EG').toUpperCase();
    const countryObj = countries.find((c) => c.iso.toUpperCase() === currentCountryUpper) || countries[0];
    const firstName = String(customer.name || '').trim().split(/\s+/)[0] || 'بك';

    const upcoming = nextTrip(bookings);
    // The next trip already has its own card above, so the list doesn't repeat it.
    const activeList = bookings.filter((b) => isActiveBooking(b) && b !== upcoming);
    const pastList = bookings.filter((b) => !isActiveBooking(b));
    const listAll = bookings.filter((b) => b !== upcoming);
    const step = upcoming ? tripStep(upcoming) : 0;
    const STEPS = ['استلمنا الطلب', 'تم التأكيد', 'في الطريق', 'اكتملت'];

    const _qp = new URLSearchParams(window.location.search);
    const _linked = _qp.get('linked');
    const _err = _qp.get('error');
    const validTabs = ['bookings', 'wallet', 'account'];
    let tab = validTabs.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'bookings';
    if (_linked || _err) tab = 'account';
    let bkFilter = activeList.length ? 'active' : pastList.length ? 'past' : 'all';

    // Keep the site's own page banner (same as every other page); it carries the greeting.
    const band = document.querySelector('.page-hero-band');
    if (band) {
      band.removeAttribute('hidden');
      const bh = band.querySelector('h1'); const bp = band.querySelector('p');
      if (bh) bh.textContent = `أهلاً، ${firstName}`;
      if (bp) bp.textContent = upcoming ? 'رحلتك القادمة جاهزة تحت.' : bookings.length ? 'ما عندك رحلة قادمة حالياً.' : 'جاهزين لأول رحلة معك.';
      band.querySelector('.acc-hello-link')?.remove();
      if (customer.isAdmin) bp?.insertAdjacentHTML('afterend', `<a href="${customer.adminRole === 'driver' ? '/driver' : '/admin'}" class="acc-hello-link">${customer.adminRole === 'driver' ? 'منصة السائق' : 'لوحة الإدارة'}</a>`);
    }

    root.innerHTML = `
      <div class="acc-dash">
        ${deniedAdmin ? '<div class="acc-msg show err">حسابك مسجل كعميل، ولا يملك صلاحية الدخول للوحة الإدارة.</div>' : ''}

        <div class="acc-layout">
        <div class="acc-main">
        ${upcoming ? `
          <div class="acc-next" role="region" aria-label="رحلتك القادمة">
            <div class="acc-next-head">
              <span class="acc-next-kicker">رحلتك القادمة</span>
              ${statusChip(upcoming)}
            </div>
            <div class="acc-next-main">
              <div class="acc-next-when">${fmtTripDate(upcoming)}</div>
              <strong class="acc-next-car">${esc(bookingTitle(upcoming))}</strong>
            </div>
            ${routeLine(upcoming)}
            ${tripFacts(upcoming, true)}
            <ol class="acc-steps" aria-label="مراحل الحجز">
              ${STEPS.map((s, i) => `<li class="${i < step ? 'is-done' : i === step ? 'is-now' : ''}"${i === step ? ' aria-current="step"' : ''}><span></span>${s}</li>`).join('')}
            </ol>
            <div class="acc-next-actions">
              <a href="${trackUrl(upcoming)}" class="btn btn-primary" style="text-decoration:none;">متابعة الحجز والمحادثة</a>
              <a href="https://wa.me/${SUPPORT_WA}?text=${encodeURIComponent(`مرحباً، استفسار عن حجزي #${String(upcoming.id).slice(0, 8)}`)}" target="_blank" rel="noopener" class="btn-copy" style="text-decoration:none;">واتساب</a>
            </div>
          </div>
        ` : `
          <a href="/booking" class="acc-newtrip">
            <span><strong>${bookings.length ? 'احجز رحلتك الجاية' : 'احجز رحلتك الأولى'}</strong><small>سيارة بسائق أو استقبال مطار، خلال دقيقتين.</small></span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>
          </a>
        `}

        <div class="acc-tabbar" role="tablist" aria-label="أقسام الحساب">
          <button type="button" role="tab" class="acc-tabbtn" data-dash-tab="bookings">حجوزاتي <b>${bookings.length}</b></button>
          <button type="button" role="tab" class="acc-tabbtn" data-dash-tab="wallet">المحفظة <b dir="ltr">$${esc(walletBal)}</b></button>
          <button type="button" role="tab" class="acc-tabbtn" data-dash-tab="account">حسابي</button>
        </div>

        <div class="acc-pane" data-dash-pane="bookings" role="tabpanel">
          ${!listAll.length && upcoming ? `
            <div class="acc-empty"><span>ما عندك حجوزات ثانية غير رحلتك القادمة.</span></div>
          ` : listAll.length ? `
            <div class="acc-pills" role="group" aria-label="تصفية الحجوزات">
              <button type="button" class="acc-pill" data-bk-filter="active">${upcoming ? 'حالية أخرى' : 'الحالية'} (${activeList.length})</button>
              <button type="button" class="acc-pill" data-bk-filter="past">السابقة (${pastList.length})</button>
              <button type="button" class="acc-pill" data-bk-filter="all">الكل (${listAll.length})</button>
            </div>
            <div class="acc-bk-list" id="accBkList"></div>
          ` : `
            <div class="acc-empty">
              <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
              <span>ما عندك حجوزات بعد. أول حجز تسويه يطلع هنا مع كل تحديثاته.</span>
            </div>
          `}
          ${refunds.length ? `
            <div class="acc-subhead">طلبات الاسترجاع</div>
            ${refunds.map((r) => `
              <div class="acc-bk acc-refund">
                <div class="acc-bk-top">
                  <div><strong dir="ltr">${esc(r.reference_code)}</strong><div class="acc-bk-date">للحجز <bdi dir="ltr">${esc(r.booking_ref)}</bdi></div></div>
                  <span class="acc-chip is-${r.status === 'rejected' ? 'off' : r.status === 'pending' ? 'wait' : 'ok'}">${esc(REFUND_STATUS[r.status] || r.status)}</span>
                </div>
              </div>`).join('')}
          ` : ''}
        </div>

        <div class="acc-pane" data-dash-pane="wallet" role="tabpanel" hidden>
          <div class="acc-wallet">
            <span>رصيدك الحالي</span>
            <strong dir="ltr">$${esc(walletBal)}</strong>
            <small>تضيفه الإدارة لحسابك، ويُخصم تلقائياً من حجوزاتك القادمة.</small>
          </div>
          ${walletTx.length ? `<div class="acc-subhead">آخر الحركات</div>${walletTx.map((tx) => `
            <div class="acc-tx">
              <div>
                <strong>${esc(tx.description || (tx.type === 'credit' ? 'إضافة رصيد' : 'خصم من حجز'))}</strong>
                <small dir="ltr">${esc(String(tx.created_at || '').slice(0, 10))}</small>
              </div>
              <b class="${tx.type === 'credit' ? 'is-in' : 'is-out'}" dir="ltr">${tx.type === 'credit' ? '+' : '−'}$${esc(Math.abs(Number(tx.amount_usd) || 0))}</b>
            </div>`).join('')}` : '<div class="acc-empty"><span>لا توجد حركات في المحفظة بعد.</span></div>'}
        </div>

        <div class="acc-pane" data-dash-pane="account" role="tabpanel" hidden>
          ${_linked === 'google' ? '<div class="acc-msg show ok">تم ربط حساب Google بحسابك.</div>' : ''}
          ${_err === 'google_already_linked' ? '<div class="acc-msg show err">حساب Google هذا مرتبط بحساب آخر.</div>' : _err ? '<div class="acc-msg show err">تعذر الربط عبر Google، حاول مرة ثانية.</div>' : ''}

          <div class="acc-block">
            <div class="acc-block-head">
              <div class="acc-avatar acc-avatar-sm" id="custAvatarPreview">${avatarHtml}</div>
              <div style="min-width:0;">
                <strong>${esc(customer.name)}</strong>
                <div class="acc-sub"><bdi dir="ltr">${esc(customer.email)}</bdi>${customer.hasGoogle ? ' · Google' : ''}</div>
              </div>
              <button type="button" id="custAvatarEditBtn" class="acc-avatar-edit" style="margin:0 auto 0 0;">تغيير الصورة</button>
            </div>
            <form id="custProfileForm" class="acc-settings-form">
              <div class="acc-profile-fields">
                <div class="field">
                  <label for="pfName">الاسم</label>
                  <input type="text" id="pfName" class="ee-input" value="${esc(customer.name)}" required>
                </div>
                <div class="field">
                  <label id="pfCountryLabel">الدولة</label>
                  <div class="acc-country-wrap" id="accCountryWrap">
                    <input type="hidden" id="pfCountry" value="${esc(countryObj.iso.toUpperCase())}">
                    <button type="button" class="acc-country-btn" id="accCountryBtn" aria-labelledby="pfCountryLabel accCountryLabel" aria-haspopup="listbox" aria-expanded="false">
                      <span class="acc-country-val">
                        <img class="acc-country-flag" id="accCountryFlag" src="/assets/admin-flags/${esc(countryObj.iso)}.png" alt="${esc(countryObj.iso.toUpperCase())}">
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
                  <label for="pfPhone">رقم الجوال <small style="color:var(--titanium-dim);font-weight:500;">— نربط به حجوزاتك ونتواصل معك عليه</small></label>
                  <input type="tel" id="pfPhone" data-ee-phone data-dial-code="${esc(dial)}" data-iso="${esc(iso)}" class="ee-input" dir="ltr" value="${esc(localNum)}" placeholder="114 200 9426">
                </div>
              </div>
              <div id="profMsg" class="acc-msg" role="status"></div>
              <div class="acc-form-actions"><button type="submit" class="btn btn-primary">حفظ البيانات</button></div>
            </form>
          </div>

          <details class="acc-fold">
            <summary>${customer.hasPassword ? 'تغيير كلمة المرور' : 'تعيين كلمة مرور'}<small>للدخول بالبريد بدون Google</small></summary>
            <form id="custPassForm" class="acc-settings-form">
              <div class="acc-password-fields">
                ${customer.hasPassword ? `
                  <div class="field">
                    <label for="pfCurrPass">كلمة المرور الحالية</label>
                    <input type="password" id="pfCurrPass" class="ee-input" dir="ltr" autocomplete="current-password" required>
                  </div>` : ''}
                <div class="field">
                  <label for="pfNewPass">كلمة المرور الجديدة (8 أحرف على الأقل)</label>
                  <input type="password" id="pfNewPass" class="ee-input" dir="ltr" autocomplete="new-password" minlength="8" required>
                </div>
              </div>
              <div id="passMsg" class="acc-msg" role="status"></div>
              <div class="acc-form-actions"><button type="submit" class="btn-copy acc-password-submit">${customer.hasPassword ? 'تحديث كلمة المرور' : 'حفظ كلمة المرور'}</button></div>
            </form>
          </details>

          <details class="acc-fold">
            <summary>الأمان والأجهزة<small><span id="accDevicesCount">${esc(sessions.length)}</span> جهاز مسجل دخول</small></summary>
            <div class="acc-settings-form">
              <label class="acc-toggle-card">
                <span><strong style="display:block;font-size:13.5px;">رمز تحقق عند الدخول</strong><small style="color:var(--titanium-dim);">نرسل رمزاً لبريدك بعد كلمة المرور.</small></span>
                <span class="acc-switch">
                  <input type="checkbox" id="pfOtpEnabled" ${customer.otpEnabled !== false ? 'checked' : ''}>
                  <span class="acc-switch-track" aria-hidden="true"></span>
                </span>
              </label>
              <div id="devMsg" class="acc-msg" role="status"></div>
              <div id="accDevicesList"></div>
            </div>
          </details>

          <div class="acc-account-foot">
            ${!customer.hasGoogle ? '<a href="/api/customer/auth/google?mode=link" class="btn-copy" style="text-decoration:none;">ربط حساب Google</a>' : (customer.hasPassword ? '<button type="button" id="custUnlinkGoogleBtn" class="btn-copy">فك ربط Google</button>' : '')}
            <button type="button" id="custLogoutBtn" class="btn-copy acc-logout">تسجيل الخروج</button>
          </div>
        </div>

        </div>

        <aside class="acc-aside" aria-label="ملخص الحساب">
          <div class="acc-stats">
            <div><b>${bookings.length}</b><span>حجوزاتك</span></div>
            <div><b>${bookings.filter((b) => b.status === 'completed' || b.driverStatus === 'completed').length}</b><span>رحلات مكتملة</span></div>
            <div><b dir="ltr">$${esc(walletBal)}</b><span>رصيد المحفظة</span></div>
          </div>
          <a href="/booking" class="btn btn-primary acc-aside-cta" style="text-decoration:none;">احجز رحلة جديدة</a>
          <div class="acc-help">
            <div><strong>تحتاج مساعدة؟</strong><span>فريقنا متاح على مدار الساعة.</span></div>
            <div class="acc-help-actions">
              <a href="https://wa.me/${SUPPORT_WA}" target="_blank" rel="noopener" class="btn-copy" style="text-decoration:none;">واتساب</a>
              <a href="/support" class="btn-copy" style="text-decoration:none;">مركز الدعم</a>
            </div>
          </div>
        </aside>
        </div>
      </div>
    `;

    // Tabs (remembered in the URL hash) and booking filters.
    function showTab(k) {
      tab = k;
      root.querySelectorAll('[data-dash-tab]').forEach((b) => { const on = b.dataset.dashTab === k; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
      root.querySelectorAll('[data-dash-pane]').forEach((p) => { p.hidden = p.dataset.dashPane !== k; });
      if (location.hash.slice(1) !== k) history.replaceState(null, '', `${location.pathname}${location.search}#${k}`);
    }
    function drawBookings() {
      const list = document.getElementById('accBkList');
      if (!list) return;
      root.querySelectorAll('[data-bk-filter]').forEach((b) => b.classList.toggle('active', b.dataset.bkFilter === bkFilter));
      const shown = bkFilter === 'active' ? activeList : bkFilter === 'past' ? pastList : listAll;
      list.innerHTML = shown.length ? shown.map(bookingCard).join('') : `<div class="acc-empty"><span>${bkFilter === 'active' ? 'ما عندك حجوزات حالية.' : 'لا توجد حجوزات هنا.'}</span></div>`;
    }
    root.querySelector('.acc-tabbar').addEventListener('click', (e) => { const b = e.target.closest('[data-dash-tab]'); if (b) showTab(b.dataset.dashTab); });
    root.querySelector('.acc-tabbar').addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const btns = [...root.querySelectorAll('[data-dash-tab]')];
      const i = btns.indexOf(document.activeElement);
      if (i < 0) return;
      const next = btns[(i + (e.key === 'ArrowLeft' ? 1 : -1) + btns.length) % btns.length];
      next.focus();
      showTab(next.dataset.dashTab);
    });
    root.querySelectorAll('[data-bk-filter]').forEach((b) => b.addEventListener('click', () => { bkFilter = b.dataset.bkFilter; drawBookings(); }));
    // Back/forward or a link to #wallet etc. switches tabs without a reload.
    window.onhashchange = () => { const k = location.hash.slice(1); if (validTabs.includes(k) && k !== tab) showTab(k); };
    showTab(tab);
    drawBookings();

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
              <img class="acc-country-flag" src="/assets/admin-flags/${esc(c.iso)}.png" alt="${esc(up)}">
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
          cFlag.src = `/assets/admin-flags/${isoLow}.png`;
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
        const lastSeen = s.lastSeenAt ? new Date(s.lastSeenAt).toLocaleString(window.EEI18N?.getLang?.() === 'en' ? 'en-GB' : 'ar-EG', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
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
                : `<button type="button" class="acc-kick-btn" data-kick-sid="${esc(s.id)}" data-kick-lbl="${esc(s.deviceLabel)}">إخراج هذا الجهاز</button>`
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

    // The 2-step switch lives under Security but saves through the same profile endpoint, right away.
    let otpOnly = false;
    document.getElementById('pfOtpEnabled')?.addEventListener('change', () => {
      otpOnly = true;
      document.getElementById('custProfileForm').requestSubmit();
    });
    document.getElementById('custProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const wasOtpOnly = otpOnly;
      otpOnly = false;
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
        msgEl.textContent = 'تم حفظ بياناتك.';
        msgEl.className = 'acc-msg show ok';
        if (wasOtpOnly) {
          msgEl.className = 'acc-msg';
          const dm = document.getElementById('devMsg');
          if (dm) { dm.textContent = document.getElementById('pfOtpEnabled').checked ? 'تم تفعيل رمز التحقق عند الدخول.' : 'تم إيقاف رمز التحقق عند الدخول.'; dm.className = 'acc-msg show ok'; }
        }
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
        if (formReturnUrl) { window.location.replace(formReturnUrl); return; }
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
