(function initStaffBookings() {
  const form = document.getElementById('staffAccess');
  const tokenInput = document.getElementById('staffToken');
  const feedback = document.getElementById('staffStatus');
  const orders = document.getElementById('staffOrders');
  const endpoint = '/api/booking-requests';
  let authorization;
  let currentOrders = [];
  const tr = text => window.EEI18N.t(text);

  async function request(url, method = 'GET') {
    const response = await fetch(url, { method, headers: { Authorization: authorization }, cache: 'no-store' });
    if (!response.ok) throw new Error(tr('تعذر تنفيذ العملية. تحقق من رمز الدخول أو أعد المحاولة.'));
    return response.json();
  }

  function showOrders(items) {
    orders.replaceChildren();
    feedback.textContent = items.length ? '' : tr('لا توجد طلبات بعد.');
    for (const item of items) {
      const card = document.createElement('article');
      card.className = 'comfort-card';
      const title = document.createElement('h2');
      title.textContent = item.details.name;
      const details = document.createElement('p');
      details.textContent = item.details.details;
      const state = document.createElement('p');
      state.textContent = `${item.id} · ${tr(item.status === 'confirmed' ? 'مؤكد' : 'بانتظار المراجعة')}`;
      const confirm = document.createElement('button');
      confirm.type = 'button';
      confirm.className = 'btn btn-primary';
      confirm.textContent = tr('تأكيد الطلب');
      confirm.hidden = item.status === 'confirmed';
      confirm.addEventListener('click', async () => {
        confirm.disabled = true;
        try {
          await request(endpoint + '/' + encodeURIComponent(item.id), 'PATCH');
          item.status = 'confirmed';
          state.textContent = `${item.id} · ${tr('مؤكد')}`;
          confirm.hidden = true;
        } catch (error) {
          feedback.textContent = error.message;
          confirm.disabled = false;
        }
      });
      card.append(title, state, details, confirm);
      orders.append(card);
    }
  }

  document.querySelectorAll('[data-staff-lang]').forEach(button => {
    button.addEventListener('click', () => window.EEI18N.setLang(button.dataset.staffLang));
  });
  document.addEventListener('ee:lang-change', () => {
    if (currentOrders.length) showOrders(currentOrders);
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (tokenInput.value) authorization = 'Bearer ' + tokenInput.value;
    tokenInput.value = '';
    orders.replaceChildren();
    feedback.textContent = tr('جارٍ تحميل الطلبات…');
    try {
      showOrders(await request(endpoint));
      tokenInput.required = false;
    } catch (error) {
      feedback.textContent = error.message;
    }
  });
})();
