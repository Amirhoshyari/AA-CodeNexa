
const API_URL = 'https://aa-codenexa.onrender.com/api/v1';

const elements = {
  table: document.getElementById('messagesTableBody'),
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
  modal: document.getElementById('messageModal'),
  modalClose: document.getElementById('closeMessageModal'),
  modalFooterClose: document.getElementById('closeMessageModalFooter'),
  detailName: document.getElementById('detailName'),
  detailEmail: document.getElementById('detailEmail'),
  detailSubject: document.getElementById('detailSubject'),
  detailDate: document.getElementById('detailDate'),
  detailMessage: document.getElementById('detailMessage'),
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

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  })[char]);
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('show');

  setTimeout(() => {
    elements.toast.classList.remove('show');
  }, 3000);
}

function formatDate(value) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('fa-IR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

// Open message details
function openMessageDetails(message) {
  elements.detailName.textContent = message.full_name || '—';
  elements.detailEmail.textContent = message.email || '—';
  elements.detailSubject.textContent =
    message.subject || 'بدون موضوع';
  elements.detailDate.textContent = formatDate(message.created_at);

  elements.detailMessage.textContent =
    message.message || 'متنی برای این پیام ثبت نشده است.';

  elements.modal.hidden = false;
  document.body.classList.add('modal-open');

  elements.modalClose.focus();
}

// Close message details
function closeMessageDetails() {
  elements.modal.hidden = true;
  document.body.classList.remove('modal-open');
}

// Render messages
function renderMessages(messages) {
  elements.table.innerHTML = '';

  if (!messages.length) {
    elements.empty.hidden = false;
    return;
  }

  elements.empty.hidden = true;

  for (const message of messages) {
    const row = document.createElement('tr');

    row.innerHTML = `
      <td>${escapeHTML(message.full_name)}</td>
      <td>${escapeHTML(message.email)}</td>
      <td>${escapeHTML(message.subject || 'بدون موضوع')}</td>
      <td>${escapeHTML(formatDate(message.created_at))}</td>

      <td>
        <span class="read-status ${message.is_read ? 'read' : ''}">
          ${message.is_read ? 'خوانده‌شده' : 'جدید'}
        </span>
      </td>

      <td class="message-actions">
        <button class="details-button" type="button">
          مشاهده جزئیات
        </button>

        ${
          message.is_read
            ? '<span class="read-action-placeholder">خوانده‌شده</span>'
            : '<button class="read-button" type="button">علامت‌گذاری به‌عنوان خوانده‌شده</button>'
        }
      </td>
    `;

    row.querySelector('.details-button').addEventListener(
      'click',
      () => openMessageDetails(message)
    );

    if (!message.is_read) {
      const readButton = row.querySelector('.read-button');

      readButton.addEventListener('click', async () => {
        readButton.disabled = true;
        readButton.textContent = 'در حال ثبت...';

        try {
          await apiRequest(
            `/admin/contacts/${encodeURIComponent(message.id)}/read`,
            { method: 'PATCH' }
          );

          message.is_read = true;
          renderMessages(messages);

          showToast('پیام خوانده‌شده علامت‌گذاری شد.');
        } catch (error) {
          readButton.disabled = false;
          readButton.textContent =
            'علامت‌گذاری به‌عنوان خوانده‌شده';

          showToast(error.message);
        }
      });
    }

    elements.table.appendChild(row);
  }
}

// Load messages
async function loadMessages() {
  elements.loading.hidden = false;
  elements.error.hidden = true;
  elements.empty.hidden = true;
  elements.table.innerHTML = '';

  elements.previous.disabled = true;
  elements.next.disabled = true;
  elements.refresh.disabled = true;

  try {
    const result = await apiRequest(
      `/admin/contacts?page=${currentPage}&limit=${PAGE_SIZE}`
    );

    const data = result.data || {};
    const messages = data.messages || [];
    const pagination = data.pagination || {};

    const total = Number(pagination.total) || 0;

    totalPages = Math.max(
      1,
      Math.ceil(total / PAGE_SIZE)
    );

    if (currentPage > totalPages) {
      currentPage = totalPages;
      return await loadMessages();
    }

    renderMessages(messages);

    elements.pageInfo.textContent =
      `صفحه ${currentPage} از ${totalPages}`;

    elements.previous.disabled = currentPage <= 1;
    elements.next.disabled = currentPage >= totalPages;

  } catch (error) {
    elements.error.textContent =
      error.status === 401 || error.status === 403
        ? 'دسترسی مدیر تأیید نشد. دوباره وارد شوید.'
        : error.message;

    elements.error.hidden = false;

  } finally {
    elements.loading.hidden = true;
    elements.refresh.disabled = false;
  }
}

// Refresh
elements.refresh.addEventListener('click', loadMessages);

// Pagination
elements.previous.addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--;
    loadMessages();
  }
});

elements.next.addEventListener('click', () => {
  if (currentPage < totalPages) {
    currentPage++;
    loadMessages();
  }
});

// Modal buttons
elements.modalClose.addEventListener(
  'click',
  closeMessageDetails
);

elements.modalFooterClose.addEventListener(
  'click',
  closeMessageDetails
);

elements.modal.addEventListener('click', (event) => {
  if (event.target.matches('[data-close-modal]')) {
    closeMessageDetails();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !elements.modal.hidden) {
    closeMessageDetails();
  }
});

// Mobile menu
elements.menu?.addEventListener('click', () => {
  elements.sidebar?.classList.toggle('open');
});

// Logout
elements.logout?.addEventListener('click', async () => {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
    window.location.href = 'login.html';
  } catch (error) {
    showToast(error.message);
  }
});

// Initial load
loadMessages();
