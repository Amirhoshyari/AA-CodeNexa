
const API_URL = 'https://aa-codenexa.onrender.com/api/v1';

const elements = {
  form: document.getElementById('projectRequestForm'),
  fullName: document.getElementById('fullName'),
  email: document.getElementById('email'),
  phone: document.getElementById('phone'),
  projectTitle: document.getElementById('projectTitle'),
  serviceId: document.getElementById('serviceId'),
  description: document.getElementById('description'),
  budgetMin: document.getElementById('budgetMin'),
  budgetMax: document.getElementById('budgetMax'),
  preferredDeadline: document.getElementById('preferredDeadline'),
  submitButton: document.getElementById('submitRequestButton'),
  status: document.getElementById('requestStatus'),
  result: document.getElementById('requestResult'),
  reference: document.getElementById('requestReference'),
};

// =====================================
// API
// =====================================

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_URL}${endpoint}`, options);

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error('پاسخ سرور معتبر نیست.');
  }

  if (!response.ok || !result.success) {
    const error = new Error(
      result.message || `خطای سرور: ${response.status}`
    );

    error.details = result.errors || null;
    error.status = response.status;

    throw error;
  }

  return result.data;
}

// =====================================
// Status
// =====================================

function showStatus(message, type = 'info') {
  elements.status.textContent = message;
  elements.status.className = `request-status ${type}`;
}

function showResult(message) {
  elements.reference.textContent = message;
  elements.result.hidden = false;
}

// =====================================
// Services
// =====================================

function loadServiceOptions(services) {
  elements.serviceId.replaceChildren();

  const defaultOption = document.createElement('option');
  defaultOption.value = '';
  defaultOption.textContent = 'خدمت موردنظر را انتخاب کنید';

  elements.serviceId.appendChild(defaultOption);

  if (!Array.isArray(services) || services.length === 0) {
    elements.serviceId.disabled = true;
    showStatus('در حال حاضر خدمتی برای انتخاب وجود ندارد.', 'error');
    return;
  }

  services.forEach((service) => {
    const option = document.createElement('option');

    option.value = String(service.id);
    option.textContent =
      service.title_fa || service.title_en || `خدمت شماره ${service.id}`;

    elements.serviceId.appendChild(option);
  });

  elements.serviceId.disabled = false;
}

async function loadServices() {
  try {
    const data = await apiRequest('/services');

    loadServiceOptions(data.services);
  } catch (error) {
    console.error('Services Error:', error);

    elements.serviceId.replaceChildren();

    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'دریافت خدمات ناموفق بود';

    elements.serviceId.appendChild(option);
    elements.serviceId.disabled = true;

    showStatus(
      'دریافت فهرست خدمات با مشکل مواجه شد. صفحه را دوباره بارگذاری کنید.',
      'error'
    );
  }
}

// =====================================
// Date
// =====================================

function setMinimumDeadline() {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');

  elements.preferredDeadline.min = `${year}-${month}-${day}`;
}

// =====================================
// Validation
// =====================================

function validateBudgets() {
  const minValue = elements.budgetMin.value.trim();
  const maxValue = elements.budgetMax.value.trim();

  if (
    minValue !== '' &&
    maxValue !== '' &&
    Number(maxValue) < Number(minValue)
  ) {
    showStatus(
      'حداکثر بودجه نمی‌تواند کمتر از حداقل بودجه باشد.',
      'error'
    );

    elements.budgetMax.focus();
    return false;
  }

  return true;
}

// =====================================
// Form Payload
// =====================================

function createPayload() {
  const formData = new FormData(elements.form);

  const budgetMin = String(
    formData.get('budget_min') || ''
  ).trim();

  const budgetMax = String(
    formData.get('budget_max') || ''
  ).trim();

  const serviceId = String(
    formData.get('service_id') || ''
  ).trim();

  return {
    full_name: String(formData.get('full_name') || '').trim(),
    email: String(formData.get('email') || '').trim(),
    phone: String(formData.get('phone') || '').trim(),
    project_title: String(formData.get('project_title') || '').trim(),
    service_id: serviceId ? Number(serviceId) : null,
    description: String(formData.get('description') || '').trim(),
    budget_min: budgetMin === '' ? null : Number(budgetMin),
    budget_max: budgetMax === '' ? null : Number(budgetMax),
    preferred_deadline:
      String(formData.get('preferred_deadline') || '').trim() || null,
  };
}

// =====================================
// Submit
// =====================================

async function submitProjectRequest(event) {
  event.preventDefault();

  if (!elements.form.reportValidity()) {
    return;
  }

  if (!validateBudgets()) {
    return;
  }

  const payload = createPayload();

  elements.submitButton.disabled = true;
  elements.submitButton.textContent = 'در حال ثبت درخواست...';

  elements.result.hidden = true;

  showStatus('درخواست شما در حال ارسال است...', 'info');

  try {
    const data = await apiRequest('/project-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    elements.form.reset();

    showStatus(
      'درخواست شما با موفقیت ثبت شد.',
      'success'
    );

    const request = data?.request || data?.projectRequest || null;

    if (request?.id) {
      showResult(`کد پیگیری درخواست شما: ${request.id}`);
    } else {
      showResult('درخواست شما در سامانه ثبت شده است.');
    }

    setMinimumDeadline();

  } catch (error) {
    console.error('Project Request Error:', error);

    let message =
      error.message || 'ثبت درخواست ناموفق بود. دوباره تلاش کنید.';

    if (error.details) {
      const validationMessages = Object.values(error.details)
        .flat()
        .filter(Boolean);

      if (validationMessages.length > 0) {
        message += ` ${validationMessages.join(' ')}`;
      }
    }

    showStatus(message, 'error');

  } finally {
    elements.submitButton.disabled = false;
    elements.submitButton.textContent = 'ثبت درخواست پروژه';
  }
}

// =====================================
// Initialize
// =====================================

function initializeProjectRequestPage() {
  if (!elements.form) {
    console.error('Project request form was not found.');
    return;
  }

  setMinimumDeadline();

  elements.form.addEventListener(
    'submit',
    submitProjectRequest
  );

  loadServices();
}

initializeProjectRequestPage();
