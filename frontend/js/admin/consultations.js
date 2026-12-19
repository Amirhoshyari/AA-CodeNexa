
const API_URL = 'https://aa-codenexa.onrender.com/api/v1';

const elements = {
  table: document.getElementById('consultationsTableBody'),
  loading: document.getElementById('loading'),
  error: document.getElementById('errorMessage'),
  empty: document.getElementById('emptyState'),
  refresh: document.getElementById('refreshButton'),
  previous: document.getElementById('previousButton'),
  next: document.getElementById('nextButton'),
  pageInfo: document.getElementById('pageInfo'),
  toast: document.getElementById('toast'),
  logout: document.getElementById('logoutButton'),
  menu: document.getElementById('menuButton'),
  sidebar: document.getElementById('sidebar'),
};

const PAGE_SIZE = 10;
let currentPage = 1;
let totalPages = 1;

const statuses = {
  pending: 'در انتظار بررسی',
  scheduled: 'زمان‌بندی شده',
  completed: 'تکمیل‌شده',
  cancelled: 'لغوشده',
};

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      result.message || 'ارتباط با سرور برقرار نشد.'
    );
    error.status = response.status;
    throw error;
  }

  return result;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('show');

  setTimeout(() => {
    elements.toast.classList.remove('show');
  }, 3000);
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  })[char]);
}

function renderConsultations(consultations) {
  elements.table.innerHTML = '';

  if (!consultations.length) {
    elements.empty.hidden = false;
    return;
  }

  elements.empty.hidden = true;

  for (const consultation of consultations) {
    const row = document.createElement('tr');

    row.innerHTML = `
      <td>${escapeHTML(consultation.full_name)}</td>
      <td>${escapeHTML(consultation.subject || 'بدون موضوع')}</td>
      <td>${escapeHTML(consultation.email)}</td>
      <td>${escapeHTML(consultation.phone || 'ثبت نشده')}</td>
      <td>
        <select class="status-select" aria-label="وضعیت مشاوره">
          ${Object.entries(statuses).map(([value, label]) => `
            <option value="${value}" ${
              consultation.status === value ? 'selected' : ''
            }>
              ${label}
            </option>
          `).join('')}
        </select>
      </td>
      <td>
        <button class="save-status" type="button">
          ذخیره وضعیت
        </button>
      </td>
    `;

    const select = row.querySelector('.status-select');
    const saveButton = row.querySelector('.save-status');

    saveButton.addEventListener('click', async () => {
      const newStatus = select.value;

      saveButton.disabled = true;
      saveButton.textContent = 'در حال ذخیره...';

      try {
        await apiRequest(
          `/admin/consultations/${encodeURIComponent(consultation.id)}/status`,
          {
            method: 'PATCH',
            body: JSON.stringify({ status: newStatus }),
          }
        );

        consultation.status = newStatus;
        showToast('وضعیت مشاوره با موفقیت تغییر کرد.');
      } catch (error) {
        showToast(error.message);
      } finally {
        saveButton.disabled = false;
        saveButton.textContent = 'ذخیره وضعیت';
      }
    });

    elements.table.appendChild(row);
  }
}

async function loadConsultations() {
  elements.loading.hidden = false;
  elements.error.hidden = true;
  elements.empty.hidden = true;
  elements.table.innerHTML = '';

  elements.previous.disabled = true;
  elements.next.disabled = true;

  try {
    const offset = (currentPage - 1) * PAGE_SIZE;

    const result = await apiRequest(
      `/admin/consultations?limit=${PAGE_SIZE}&offset=${offset}`
    );

    const data = result.data || {};

    const consultations =
      data.consultations ||
      data.items ||
      (Array.isArray(data) ? data : []);

    const pagination = data.pagination || {};

    totalPages = pagination.total
      ? Math.max(1, Math.ceil(pagination.total / PAGE_SIZE))
      : pagination.total_pages || currentPage;

    renderConsultations(consultations);

    elements.pageInfo.textContent = `صفحه ${currentPage}`;
    elements.previous.disabled = currentPage <= 1;
    elements.next.disabled =
      consultations.length < PAGE_SIZE ||
      currentPage >= totalPages;

  } catch (error) {
    elements.error.textContent =
      error.status === 401 || error.status === 403
        ? 'دسترسی مدیر تأیید نشد. دوباره وارد شوید.'
        : error.message;

    elements.error.hidden = false;
  } finally {
    elements.loading.hidden = true;
  }
}

elements.refresh.addEventListener('click', loadConsultations);

elements.previous.addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--;
    loadConsultations();
  }
});

elements.next.addEventListener('click', () => {
  if (currentPage < totalPages) {
    currentPage++;
    loadConsultations();
  }
});

elements.menu?.addEventListener('click', () => {
  elements.sidebar?.classList.toggle('open');
});

elements.logout?.addEventListener('click', async () => {
  try {
    await apiRequest('/auth/logout', {
      method: 'POST',
    });

    window.location.href = 'login.html';
  } catch (error) {
    showToast(error.message);
  }
});

loadConsultations();
