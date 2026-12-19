
const API_URL = 'https://aa-codenexa.onrender.com/api/v1';

const elements = {
  sidebar: document.getElementById('sidebar'),
  logout: document.getElementById('logoutButton'),
  menu: document.getElementById('menuButton'),

  addButton: document.getElementById('addServiceButton'),
  formPanel: document.getElementById('serviceFormPanel'),
  formTitle: document.getElementById('formTitle'),
  form: document.getElementById('serviceForm'),

  serviceId: document.getElementById('serviceId'),
  titleFa: document.getElementById('titleFa'),
  titleEn: document.getElementById('titleEn'),
  slug: document.getElementById('slug'),
  displayOrder: document.getElementById('displayOrder'),
  descriptionFa: document.getElementById('descriptionFa'),
  descriptionEn: document.getElementById('descriptionEn'),

  saveButton: document.getElementById('saveServiceButton'),
  cancelButton: document.getElementById('cancelFormButton'),
  cancelButtonSecondary: document.getElementById(
    'cancelFormButtonSecondary'
  ),

  loading: document.getElementById('loading'),
  error: document.getElementById('errorMessage'),
  table: document.getElementById('servicesTableBody'),
  empty: document.getElementById('emptyState'),
  toast: document.getElementById('toast'),
};

let services = [];
let isSaving = false;
let isLoading = false;
let toastTimeout = null;

// API request
async function apiRequest(endpoint, options = {}) {
  let response;

  try {
    response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });
  } catch {
    throw new Error('ارتباط با سرور برقرار نشد. اتصال بک‌اند را بررسی کنید.');
  }

  const result = await response.json().catch(() => ({}));

  if (!response.ok || result.success === false) {
    const error = new Error(
      result.message || 'درخواست با خطا مواجه شد.'
    );

    error.status = response.status;
    throw error;
  }

  return result;
}

// HTML escaping
function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  })[char]);
}

// Notifications
function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('show');

  clearTimeout(toastTimeout);

  toastTimeout = setTimeout(() => {
    elements.toast.classList.remove('show');
  }, 3000);
}

// Error management
function showError(message) {
  elements.error.textContent = message;
  elements.error.hidden = false;
}

function hideError() {
  elements.error.textContent = '';
  elements.error.hidden = true;
}

// Form management
function closeForm() {
  if (isSaving) return;

  elements.form.reset();
  elements.serviceId.value = '';

  elements.formTitle.textContent = 'افزودن خدمت جدید';
  elements.formPanel.hidden = true;

  hideError();
}

function openCreateForm() {
  elements.form.reset();
  elements.serviceId.value = '';
  elements.displayOrder.value = '0';

  elements.formTitle.textContent = 'افزودن خدمت جدید';

  hideError();

  elements.formPanel.hidden = false;

  elements.formPanel.scrollIntoView({
    behavior: 'smooth',
    block: 'start',
  });

  elements.titleFa.focus();
}

function openEditForm(service) {
  elements.form.reset();

  elements.serviceId.value = service.id;
  elements.titleFa.value = service.title_fa || '';
  elements.titleEn.value = service.title_en || '';
  elements.slug.value = service.slug || '';

  elements.displayOrder.value = service.display_order ?? 0;

  elements.descriptionFa.value = service.description_fa || '';
  elements.descriptionEn.value = service.description_en || '';

  elements.formTitle.textContent = 'ویرایش خدمت';

  hideError();

  elements.formPanel.hidden = false;

  elements.formPanel.scrollIntoView({
    behavior: 'smooth',
    block: 'start',
  });

  elements.titleFa.focus();
}

// Form data
function getFormData() {
  return {
    title_fa: elements.titleFa.value.trim(),
    title_en: elements.titleEn.value.trim(),
    slug: elements.slug.value.trim(),
    description_fa: elements.descriptionFa.value.trim(),
    description_en: elements.descriptionEn.value.trim(),
    display_order: Number(elements.displayOrder.value),
  };
}

// Render services
function renderServices() {
  elements.table.innerHTML = '';

  if (!services.length) {
    elements.empty.hidden = false;
    return;
  }

  elements.empty.hidden = true;

  for (const service of services) {
    const row = document.createElement('tr');

    row.innerHTML = `
      <td>${escapeHTML(service.title_fa)}</td>

      <td>${escapeHTML(service.title_en)}</td>

      <td dir="ltr">${escapeHTML(service.slug)}</td>

      <td>${escapeHTML(service.display_order ?? 0)}</td>

      <td>
        <span class="service-status ${
          service.is_active ? 'active' : 'inactive'
        }">
          ${service.is_active ? 'فعال' : 'غیرفعال'}
        </span>
      </td>

      <td class="service-actions">
        <button
          class="edit-button"
          type="button"
          data-action="edit"
        >
          ویرایش
        </button>

        <button
          class="status-button"
          type="button"
          data-action="status"
        >
          ${service.is_active ? 'غیرفعال کردن' : 'فعال کردن'}
        </button>
      </td>
    `;

    const editButton = row.querySelector('[data-action="edit"]');
    const statusButton = row.querySelector('[data-action="status"]');

    editButton.addEventListener('click', () => {
      openEditForm(service);
    });

    statusButton.addEventListener('click', () => {
      toggleServiceStatus(service, statusButton);
    });

    elements.table.appendChild(row);
  }
}

// Load services
async function loadServices() {
  if (isLoading) return;

  isLoading = true;

  elements.loading.hidden = false;
  elements.empty.hidden = true;
  elements.table.innerHTML = '';

  hideError();

  try {
    const result = await apiRequest('/admin/services');

    services = result.data?.services || [];

    renderServices();

  } catch (error) {
    services = [];

    elements.table.innerHTML = '';
    elements.empty.hidden = true;

    if (error.status === 401 || error.status === 403) {
      showError('دسترسی مدیر تأیید نشد. لطفاً دوباره وارد حساب مدیریت شوید.');
    } else {
      showError(error.message);
    }

  } finally {
    elements.loading.hidden = true;
    isLoading = false;
  }
}

// Save service
async function saveService(event) {
  event.preventDefault();

  if (isSaving) return;

  hideError();

  if (!elements.form.reportValidity()) {
    return;
  }

  const serviceId = elements.serviceId.value;
  const payload = getFormData();

  if (!Number.isFinite(payload.display_order) || payload.display_order < 0) {
    showError('ترتیب نمایش باید یک عدد معتبر و غیرمنفی باشد.');
    return;
  }

  const isEditing = Boolean(serviceId);

  const endpoint = isEditing
    ? `/admin/services/${encodeURIComponent(serviceId)}`
    : '/admin/services';

  isSaving = true;

  elements.saveButton.disabled = true;
  elements.saveButton.textContent = 'در حال ذخیره...';

  try {
    await apiRequest(endpoint, {
      method: isEditing ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });

    elements.form.reset();
    elements.serviceId.value = '';
    elements.formPanel.hidden = true;

    elements.formTitle.textContent = 'افزودن خدمت جدید';

    showToast(
      isEditing
        ? 'خدمت با موفقیت ویرایش شد.'
        : 'خدمت جدید با موفقیت ثبت شد.'
    );

    await loadServices();

  } catch (error) {
    showError(error.message);

  } finally {
    isSaving = false;

    elements.saveButton.disabled = false;
    elements.saveButton.textContent = 'ذخیره خدمت';
  }
}

// Change service status
async function toggleServiceStatus(service, button) {
  if (button.disabled) return;

  const nextStatus = !service.is_active;
  const action = nextStatus ? 'فعال' : 'غیرفعال';

  const confirmed = window.confirm(
    `آیا از ${action} کردن خدمت «${service.title_fa}» مطمئن هستید؟`
  );

  if (!confirmed) return;

  button.disabled = true;
  button.textContent = 'در حال انجام...';

  try {
    await apiRequest(
      `/admin/services/${encodeURIComponent(service.id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          is_active: nextStatus,
        }),
      }
    );

    showToast(
      nextStatus
        ? 'خدمت با موفقیت فعال شد.'
        : 'خدمت با موفقیت غیرفعال شد.'
    );

    await loadServices();

  } catch (error) {
    button.disabled = false;
    button.textContent = service.is_active
      ? 'غیرفعال کردن'
      : 'فعال کردن';

    showToast(error.message);
  }
}

// Add service
elements.addButton.addEventListener('click', openCreateForm);

// Submit form
elements.form.addEventListener('submit', saveService);

// Cancel buttons
elements.cancelButton.addEventListener('click', closeForm);

elements.cancelButtonSecondary.addEventListener(
  'click',
  closeForm
);

// Mobile menu
elements.menu?.addEventListener('click', () => {
  elements.sidebar?.classList.toggle('open');
});

// Logout
elements.logout?.addEventListener('click', async () => {
  elements.logout.disabled = true;

  try {
    await apiRequest('/auth/logout', {
      method: 'POST',
    });

    window.location.href = 'login.html';

  } catch (error) {
    showToast(error.message);
    elements.logout.disabled = false;
  }
});

// Initial load
loadServices();
