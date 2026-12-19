
const API_URL = 'https://aa-codenexa.onrender.com/api/v1';

const elements = {
  portfolioGrid: document.getElementById('portfolioGrid'),
  portfolioStatus: document.getElementById('portfolioStatus'),

  servicesGrid: document.getElementById('servicesGrid'),
  servicesStatus: document.getElementById('servicesStatus'),

  projectRequestForm: document.getElementById('projectRequestForm'),
  projectRequestStatus: document.getElementById('projectRequestStatus'),
  projectRequestSubmitButton: document.getElementById('projectRequestSubmitButton'),
  projectService: document.getElementById('projectService'),

  consultationForm: document.getElementById('consultationForm'),
  consultationStatus: document.getElementById('consultationStatus'),
  consultationSubmitButton: document.getElementById('consultationSubmitButton'),

  contactForm: document.getElementById('contactForm'),
  contactStatus: document.getElementById('contactStatus'),
  contactSubmitButton: document.getElementById('contactSubmitButton'),
};

// =====================================
// Helpers
// =====================================

function createElement(tag, className = '', text = '') {
  const element = document.createElement(tag);

  if (className) {
    element.className = className;
  }

  element.textContent = text;

  return element;
}

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_URL}${endpoint}`, options);

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error('پاسخ سرور معتبر نیست.');
  }

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || `خطای سرور: ${response.status}`
    );
  }

  return result.data;
}

function showStatus(element, message, type = 'info') {
  if (!element) return;

  element.textContent = message;
  element.className = `contact-status ${type}`;
}

function getNumberOrNull(value) {
  const normalized = String(value ?? '').trim();

  if (!normalized) return null;

  const number = Number(normalized);

  return Number.isFinite(number) ? number : NaN;
}

// =====================================
// Portfolio
// =====================================

function createPortfolioCard(project) {
  const card = createElement('article', 'portfolio-card');

  if (project.cover_image) {
    const image = document.createElement('img');

    image.className = 'portfolio-image';
    image.src = project.cover_image;
    image.alt = project.title_fa || project.title_en || 'نمونه‌کار CodeNexa';
    image.loading = 'lazy';

    image.addEventListener('error', () => {
      image.replaceWith(
        createElement('div', 'portfolio-placeholder', '✦')
      );
    });

    card.appendChild(image);
  } else {
    card.appendChild(
      createElement('div', 'portfolio-placeholder', '✦')
    );
  }

  const info = createElement('div', 'portfolio-info');

  const category = createElement(
    'span',
    'portfolio-category',
    project.category || 'Web Development'
  );

  const title = createElement(
    'h3',
    '',
    project.title_fa || project.title_en || 'نمونه‌کار بدون عنوان'
  );

  const description = createElement(
    'p',
    '',
    project.description_fa ||
      project.description_en ||
      'توضیحاتی برای این پروژه ثبت نشده است.'
  );

  info.append(category, title, description);

  if (project.project_url) {
    try {
      const url = new URL(project.project_url, window.location.origin);

      if (['http:', 'https:'].includes(url.protocol)) {
        const link = createElement(
          'a',
          'portfolio-link',
          'مشاهده پروژه ←'
        );

        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        info.appendChild(link);
      }
    } catch {
      console.warn('آدرس پروژه معتبر نیست.');
    }
  }

  card.appendChild(info);

  return card;
}

function renderPortfolio(projects) {
  elements.portfolioGrid.replaceChildren();

  if (!Array.isArray(projects) || projects.length === 0) {
    elements.portfolioGrid.appendChild(
      createElement(
        'div',
        'empty-state',
        'هنوز نمونه‌کاری برای نمایش منتشر نشده است.'
      )
    );

    elements.portfolioStatus.textContent = '';
    return;
  }

  const fragment = document.createDocumentFragment();

  projects.forEach((project) => {
    fragment.appendChild(createPortfolioCard(project));
  });

  elements.portfolioGrid.appendChild(fragment);

  elements.portfolioStatus.textContent =
    `${projects.length} نمونه‌کار منتشرشده`;
}

async function loadPortfolio() {
  try {
    elements.portfolioStatus.textContent =
      'در حال دریافت نمونه‌کارها...';

    const data = await apiRequest('/portfolio');

    renderPortfolio(data.projects);
  } catch (error) {
    console.error('Portfolio Error:', error);

    elements.portfolioStatus.textContent =
      'دریافت نمونه‌کارها با مشکل مواجه شد.';

    elements.portfolioGrid.replaceChildren();
  }
}

// =====================================
// Services
// =====================================

const serviceIcons = ['◈', '⌘', '✧', '⚙', '◇'];

function populateProjectServiceSelect(services) {
  const select = elements.projectService;

  if (!select) return;

  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'انتخاب خدمت (اختیاری)';

  select.replaceChildren(placeholder);

  services.forEach((service) => {
    if (service.id == null) return;

    const option = document.createElement('option');

    option.value = String(service.id);
    option.textContent =
      service.title_fa || service.title_en || `خدمت ${service.id}`;

    select.appendChild(option);
  });
}

function createServiceCard(service, index) {
  const card = createElement('article', 'service-card');

  const icon = createElement(
    'div',
    'service-icon',
    serviceIcons[index % serviceIcons.length]
  );

  const title = createElement(
    'h3',
    '',
    service.title_fa || service.title_en || 'خدمت CodeNexa'
  );

  const description = createElement(
    'p',
    '',
    service.description_fa ||
      service.description_en ||
      'برای دریافت اطلاعات بیشتر با ما در ارتباط باشید.'
  );

  const link = createElement(
    'a',
    'service-link',
    'درخواست این خدمت ←'
  );

  link.href = '#project-request';

  card.append(icon, title, description, link);

  return card;
}

function renderServices(services) {
  elements.servicesGrid.replaceChildren();

  if (!Array.isArray(services) || services.length === 0) {
    elements.servicesGrid.appendChild(
      createElement(
        'div',
        'empty-state',
        'در حال حاضر خدمتی برای نمایش وجود ندارد.'
      )
    );

    elements.servicesStatus.textContent = '';
    return;
  }

  const fragment = document.createDocumentFragment();

  services.forEach((service, index) => {
    fragment.appendChild(createServiceCard(service, index));
  });

  elements.servicesGrid.appendChild(fragment);

  elements.servicesStatus.textContent =
    `${services.length} خدمت فعال`;
}

async function loadServices() {
  try {
    elements.servicesStatus.textContent =
      'در حال دریافت خدمات...';

    const data = await apiRequest('/services');

    renderServices(data.services);

    populateProjectServiceSelect(
      Array.isArray(data.services) ? data.services : []
    );
  } catch (error) {
    console.error('Services Error:', error);

    elements.servicesStatus.textContent =
      'دریافت خدمات با مشکل مواجه شد.';

    elements.servicesGrid.replaceChildren();
  }
}

// =====================================
// Project Request Form
// =====================================

async function submitProjectRequest(event) {
  event.preventDefault();

  const form = elements.projectRequestForm;
  const button = elements.projectRequestSubmitButton;

  if (!form.reportValidity()) return;

  const formData = new FormData(form);

  const serviceValue = String(
    formData.get('service_id') || ''
  ).trim();

  const budgetMin = getNumberOrNull(formData.get('budget_min'));
  const budgetMax = getNumberOrNull(formData.get('budget_max'));

  if (Number.isNaN(budgetMin) || Number.isNaN(budgetMax)) {
    showStatus(
      elements.projectRequestStatus,
      'مبلغ بودجه باید عدد معتبر باشد.',
      'error'
    );
    return;
  }

  if (
    budgetMin !== null &&
    budgetMax !== null &&
    budgetMax < budgetMin
  ) {
    showStatus(
      elements.projectRequestStatus,
      'حداکثر بودجه نمی‌تواند کمتر از حداقل بودجه باشد.',
      'error'
    );
    return;
  }

  const payload = {
    full_name: String(formData.get('full_name') || '').trim(),
    email: String(formData.get('email') || '').trim(),
    phone: String(formData.get('phone') || '').trim(),
    project_title: String(formData.get('project_title') || '').trim(),
    service_id: serviceValue ? Number(serviceValue) : null,
    description: String(formData.get('description') || '').trim(),
    budget_min: budgetMin,
    budget_max: budgetMax,
    preferred_deadline:
      String(formData.get('preferred_deadline') || '').trim() || null,
  };

  if (
    serviceValue &&
    (!Number.isInteger(payload.service_id) || payload.service_id <= 0)
  ) {
    showStatus(
      elements.projectRequestStatus,
      'خدمت انتخاب‌شده معتبر نیست.',
      'error'
    );
    return;
  }

  button.disabled = true;
  button.textContent = 'در حال ثبت درخواست...';

  showStatus(
    elements.projectRequestStatus,
    'درخواست پروژه شما در حال ثبت است...',
    'info'
  );

  try {
    const data = await apiRequest('/project-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    form.reset();

    showStatus(
      elements.projectRequestStatus,
      `درخواست شما با موفقیت ثبت شد. شماره پیگیری: ${data.request.id}`,
      'success'
    );
  } catch (error) {
    console.error('Project Request Error:', error);

    showStatus(
      elements.projectRequestStatus,
      error.message || 'ثبت درخواست ناموفق بود. لطفاً دوباره تلاش کنید.',
      'error'
    );
  } finally {
    button.disabled = false;
    button.textContent = 'ثبت درخواست پروژه';
  }
}

// =====================================
// Consultation Form
// =====================================

async function submitConsultationForm(event) {
  event.preventDefault();

  const form = elements.consultationForm;
  const button = elements.consultationSubmitButton;

  if (!form.reportValidity()) return;

  const formData = new FormData(form);

  const payload = {
    full_name: String(formData.get('full_name') || '').trim(),
    email: String(formData.get('email') || '').trim(),
    phone: String(formData.get('phone') || '').trim(),
    preferred_date:
      String(formData.get('preferred_date') || '').trim() || null,
    subject: String(formData.get('subject') || '').trim(),
    message: String(formData.get('message') || '').trim(),
  };

  button.disabled = true;
  button.textContent = 'در حال ارسال...';

  showStatus(
    elements.consultationStatus,
    'درخواست مشاوره شما در حال ارسال است...',
    'info'
  );

  try {
    const data = await apiRequest('/consultations/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    form.reset();

    const requestId = data.consultation?.id;

    showStatus(
      elements.consultationStatus,
      requestId
        ? `درخواست مشاوره با موفقیت ثبت شد. شماره پیگیری: ${requestId}`
        : 'درخواست مشاوره شما با موفقیت ثبت شد.',
      'success'
    );
  } catch (error) {
    console.error('Consultation Error:', error);

    showStatus(
      elements.consultationStatus,
      error.message || 'ارسال درخواست مشاوره ناموفق بود.',
      'error'
    );
  } finally {
    button.disabled = false;
    button.textContent = 'ثبت درخواست مشاوره';
  }
}

// =====================================
// Contact Form
// =====================================

async function submitContactForm(event) {
  event.preventDefault();

  const form = elements.contactForm;
  const button = elements.contactSubmitButton;

  if (!form.reportValidity()) return;

  const formData = new FormData(form);

  const payload = {
    full_name: String(formData.get('full_name') || '').trim(),
    email: String(formData.get('email') || '').trim(),
    subject: String(formData.get('subject') || '').trim(),
    message: String(formData.get('message') || '').trim(),
  };

  button.disabled = true;
  button.textContent = 'در حال ارسال...';

  showStatus(
    elements.contactStatus,
    'پیام شما در حال ارسال است...',
    'info'
  );

  try {
    await apiRequest('/contact', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    form.reset();

    showStatus(
      elements.contactStatus,
      'پیام شما با موفقیت ارسال شد. به‌زودی با شما ارتباط می‌گیریم.',
      'success'
    );
  } catch (error) {
    console.error('Contact Error:', error);

    showStatus(
      elements.contactStatus,
      error.message || 'ارسال پیام ناموفق بود. لطفاً دوباره تلاش کنید.',
      'error'
    );
  } finally {
    button.disabled = false;
    button.textContent = 'ارسال پیام';
  }
}

// =====================================
// Initialize
// =====================================

function initializeHomePage() {
  if (elements.projectRequestForm) {
    elements.projectRequestForm.addEventListener(
      'submit',
      submitProjectRequest
    );
  }

  if (elements.consultationForm) {
    elements.consultationForm.addEventListener(
      'submit',
      submitConsultationForm
    );
  }

  if (elements.contactForm) {
    elements.contactForm.addEventListener(
      'submit',
      submitContactForm
    );
  }

  loadPortfolio();
  loadServices();
}

initializeHomePage();
