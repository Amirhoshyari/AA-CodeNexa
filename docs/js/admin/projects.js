
const API_URL = 'https://aa-codenexa.onrender.com/api/v1';

const elements = {
  table: document.getElementById('projectsTableBody'),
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

function statusLabel(status) {
  const labels = {
    pending: 'در انتظار بررسی',
    reviewing: 'در حال بررسی',
    accepted: 'پذیرفته‌شده',
    rejected: 'رد شده',
    completed: 'تکمیل‌شده',
    cancelled: 'لغوشده',
  };

  return labels[status] || status || 'نامشخص';
}

function renderProjects(projects) {
  elements.table.innerHTML = '';

  if (!projects.length) {
    elements.empty.hidden = false;
    return;
  }

  elements.empty.hidden = true;

  for (const project of projects) {
    const row = document.createElement('tr');

    row.innerHTML = `
      <td>${escapeHTML(project.full_name)}</td>
      <td>${escapeHTML(project.project_title || 'بدون عنوان')}</td>
      <td>${escapeHTML(project.email)}</td>
      <td>${escapeHTML(project.budget_range || 'تعیین نشده')}</td>
      <td>
        <select class="status-select" aria-label="وضعیت درخواست">
          ${[
            'pending',
            'reviewing',
            'accepted',
            'rejected',
            'completed',
            'cancelled',
          ].map(status => `
            <option value="${status}" ${
              project.status === status ? 'selected' : ''
            }>
              ${statusLabel(status)}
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
          `/admin/project-requests/${encodeURIComponent(project.id)}/status`,
          {
            method: 'PATCH',
            body: JSON.stringify({ status: newStatus }),
          }
        );

        project.status = newStatus;
        showToast('وضعیت درخواست با موفقیت تغییر کرد.');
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

async function loadProjects() {
  elements.loading.hidden = false;
  elements.error.hidden = true;
  elements.empty.hidden = true;
  elements.table.innerHTML = '';

  elements.previous.disabled = true;
  elements.next.disabled = true;

  try {
    const offset = (currentPage - 1) * PAGE_SIZE;

    const result = await apiRequest(
      `/admin/project-requests?limit=${PAGE_SIZE}&offset=${offset}`
    );

    const data = result.data || {};
    const projects =
      data.requests ||
      data.project_requests ||
      data.items ||
      (Array.isArray(data) ? data : []);

    const pagination = data.pagination || {};

    totalPages = pagination.total
      ? Math.max(1, Math.ceil(pagination.total / PAGE_SIZE))
      : pagination.total_pages || currentPage;

    renderProjects(projects);

    elements.pageInfo.textContent = `صفحه ${currentPage}`;
    elements.previous.disabled = currentPage <= 1;
    elements.next.disabled =
      projects.length < PAGE_SIZE ||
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

elements.refresh.addEventListener('click', loadProjects);

elements.previous.addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--;
    loadProjects();
  }
});

elements.next.addEventListener('click', () => {
  if (currentPage < totalPages) {
    currentPage++;
    loadProjects();
  }
});

elements.menu?.addEventListener('click', () => {
  elements.sidebar?.classList.toggle('open');
});

elements.logout?.addEventListener('click', async () => {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
    window.location.href = 'login.html';
  } catch (error) {
    showToast(error.message);
  }
});

loadProjects();
