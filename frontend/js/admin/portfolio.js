
const API_URL = 'https://aa-codenexa.onrender.com/api/v1';

const elements = {
  table: document.getElementById('projectsTableBody'),
  count: document.getElementById('projectCount'),
  status: document.getElementById('pageStatus'),
  modal: document.getElementById('projectModal'),
  form: document.getElementById('projectForm'),
  modalTitle: document.getElementById('modalTitle'),
  addButton: document.getElementById('addProjectButton'),
  refreshButton: document.getElementById('refreshButton'),
  closeButton: document.getElementById('closeModalButton'),
  cancelButton: document.getElementById('cancelModalButton'),
  saveButton: document.getElementById('saveProjectButton'),
  toast: document.getElementById('toast'),
  logoutButton: document.getElementById('logoutButton'),
};

const fields = {
  id: document.getElementById('projectId'),
  titleFa: document.getElementById('titleFa'),
  titleEn: document.getElementById('titleEn'),
  slug: document.getElementById('slug'),
  category: document.getElementById('category'),
  descriptionFa: document.getElementById('descriptionFa'),
  descriptionEn: document.getElementById('descriptionEn'),
  coverImage: document.getElementById('coverImage'),
  projectUrl: document.getElementById('projectUrl'),
  displayOrder: document.getElementById('displayOrder'),
};

let projects = [];
let isSaving = false;
let toastTimer;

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

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    elements.toast.classList.remove('show');
  }, 3500);
}

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.className = isError
    ? 'status-message error'
    : 'status-message';
}

function createCell(value) {
  const cell = document.createElement('td');
  cell.textContent = value ?? '—';
  return cell;
}

function createActionButton(label, className, callback) {
  const button = document.createElement('button');

  button.type = 'button';
  button.className = `action-button ${className || ''}`.trim();
  button.textContent = label;

  button.addEventListener('click', callback);

  return button;
}

function renderProjects() {
  elements.table.replaceChildren();

  if (elements.count) {
    elements.count.textContent =
      `${projects.length.toLocaleString('fa-IR')} پروژه`;
  }

  if (projects.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');

    cell.colSpan = 6;
    cell.className = 'empty-row';
    cell.textContent = 'هنوز نمونه‌کاری ثبت نشده است.';

    row.append(cell);
    elements.table.append(row);

    return;
  }

  for (const project of projects) {
    const row = document.createElement('tr');

    row.append(
      createCell(project.title_fa),
      createCell(project.title_en),
      createCell(project.category),
      createCell(project.display_order)
    );

    const statusCell = document.createElement('td');
    const badge = document.createElement('span');

    badge.className = project.is_published
      ? 'status-badge published'
      : 'status-badge draft';

    badge.textContent = project.is_published
      ? 'منتشرشده'
      : 'پیش‌نویس';

    statusCell.append(badge);
    row.append(statusCell);

    const actionsCell = document.createElement('td');
    const actionGroup = document.createElement('div');

    actionGroup.className = 'action-group';

    actionGroup.append(
      createActionButton(
        'ویرایش',
        '',
        () => openEditModal(project)
      ),
      createActionButton(
        project.is_published ? 'لغو انتشار' : 'انتشار',
        project.is_published ? 'danger' : '',
        () => togglePublish(project)
      )
    );

    actionsCell.append(actionGroup);
    row.append(actionsCell);

    elements.table.append(row);
  }
}

async function loadProjects() {
  setStatus('در حال دریافت نمونه‌کارها...');

  try {
    const result = await apiRequest('/admin/portfolio');

    if (
      !result.success ||
      !Array.isArray(result.data?.projects)
    ) {
      throw new Error('پاسخ سرور معتبر نیست.');
    }

    projects = result.data.projects;

    renderProjects();

    setStatus(
      `${projects.length.toLocaleString('fa-IR')} نمونه‌کار دریافت شد.`
    );
  } catch (error) {
    setStatus(
      error.status === 401 || error.status === 403
        ? 'دسترسی مدیر تأیید نشد. دوباره وارد حساب مدیر شوید.'
        : error.message,
      true
    );
  }
}

function openModal() {
  elements.modal.classList.add('open');
  elements.modal.setAttribute('aria-hidden', 'false');
}

function closeModal() {
  if (isSaving) return;

  elements.modal.classList.remove('open');
  elements.modal.setAttribute('aria-hidden', 'true');
}

function closeModalAfterSave() {
  elements.modal.classList.remove('open');
  elements.modal.setAttribute('aria-hidden', 'true');

  resetForm();
}

function resetForm() {
  elements.form.reset();

  fields.id.value = '';
  fields.displayOrder.value = '0';
}

function openAddModal() {
  resetForm();

  elements.modalTitle.textContent = 'افزودن نمونه‌کار جدید';
  elements.saveButton.textContent = 'ذخیره نمونه‌کار';

  openModal();
}

function openEditModal(project) {
  resetForm();

  fields.id.value = project.id;
  fields.titleFa.value = project.title_fa ?? '';
  fields.titleEn.value = project.title_en ?? '';
  fields.slug.value = project.slug ?? '';
  fields.category.value = project.category ?? '';
  fields.descriptionFa.value = project.description_fa ?? '';
  fields.descriptionEn.value = project.description_en ?? '';
  fields.coverImage.value = project.cover_image ?? '';
  fields.projectUrl.value = project.project_url ?? '';
  fields.displayOrder.value = project.display_order ?? 0;

  elements.modalTitle.textContent = 'ویرایش نمونه‌کار';
  elements.saveButton.textContent = 'ذخیره تغییرات';

  openModal();
}

function getFormData() {
  return {
    title_fa: fields.titleFa.value.trim(),
    title_en: fields.titleEn.value.trim(),
    slug: fields.slug.value.trim(),
    category: fields.category.value.trim() || null,
    description_fa: fields.descriptionFa.value.trim() || null,
    description_en: fields.descriptionEn.value.trim() || null,
    cover_image: fields.coverImage.value.trim() || null,
    project_url: fields.projectUrl.value.trim() || null,
    display_order: Number(fields.displayOrder.value),
  };
}

async function saveProject(event) {
  event.preventDefault();

  if (isSaving || !elements.form.reportValidity()) {
    return;
  }

  const id = fields.id.value;

  const endpoint = id
    ? `/admin/portfolio/${encodeURIComponent(id)}`
    : '/admin/portfolio';

  const method = id ? 'PATCH' : 'POST';

  isSaving = true;
  elements.saveButton.disabled = true;
  elements.saveButton.textContent = 'در حال ذخیره...';

  try {
    const result = await apiRequest(endpoint, {
      method,
      body: JSON.stringify(getFormData()),
    });

    showToast(result.message || 'نمونه‌کار ذخیره شد.');

    closeModalAfterSave();

    await loadProjects();
  } catch (error) {
    showToast(error.message);
  } finally {
    isSaving = false;
    elements.saveButton.disabled = false;
    elements.saveButton.textContent = id
      ? 'ذخیره تغییرات'
      : 'ذخیره نمونه‌کار';
  }
}

async function togglePublish(project) {
  const nextState = !project.is_published;

  const action = nextState
    ? 'منتشر شود'
    : 'از انتشار خارج شود';

  // تأیید کاربر قبل از تغییر وضعیت
  if (
    !window.confirm(
      `نمونه‌کار «${project.title_fa}» ${action}؟`
    )
  ) {
    return;
  }

  try {
    const result = await apiRequest(
      `/admin/portfolio/${encodeURIComponent(project.id)}/publish`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          is_published: nextState,
        }),
      }
    );

    showToast(result.message || 'وضعیت انتشار تغییر کرد.');

    await loadProjects();
  } catch (error) {
    showToast(error.message);
  }
}

async function logout() {
  try {
    await apiRequest('/auth/logout', {
      method: 'POST',
    });

    window.location.href = '../login.html';
  } catch (error) {
    showToast(error.message);
  }
}

elements.addButton.addEventListener('click', openAddModal);
elements.refreshButton?.addEventListener('click', loadProjects);
elements.closeButton.addEventListener('click', closeModal);
elements.cancelButton.addEventListener('click', closeModal);
elements.form.addEventListener('submit', saveProject);
elements.logoutButton.addEventListener('click', logout);

elements.modal.addEventListener('click', (event) => {
  if (event.target === elements.modal) {
    closeModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeModal();
  }
});

loadProjects();
