const API_URL = 'https://aa-codenexa.onrender.com/api/v1';

const form = document.getElementById('settingsForm');
const loading = document.getElementById('loading');
const errorMessage = document.getElementById('errorMessage');
const toast = document.getElementById('toast');
const saveButton = document.getElementById('saveSettingsButton');

const fields = {
  site_title_fa: 'siteTitleFa',
  site_title_en: 'siteTitleEN',
  site_description_fa: 'siteDescriptionFa',
  contact_email: 'contactEmail',
  contact_phone: 'contactPhone',
  contact_address: 'contactAddress',
  social_instagram: 'socialInstagram',
  social_telegram: 'socialTelegram',
  social_linkedin: 'socialLinkedin',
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

  if (!response.ok || result.success === false) {
    throw new Error(result.message || 'ومان الاناب');
  }

  return result;
}

function showToast(message) {
  toast.textContent = message;
  window.setTimeout(() => {
    toast.textContent = '';
  }, 3500);
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

async function loadSettings() {
  loading.hidden = false;
  errorMessage.hidden = true;

  try {
    const result = await apiRequest('/admin/settings');
    const settings = result.data?.settings || {};

    for (const [key, id] of Object.entries(fields)) {
      const element = document.getElementById(id);
      if (element) element.value = settings[key] ?? '';
    }
  } catch (error) {
    showError(error.message || 'اسوبان الاناب');
  } finally {
    loading.hidden = true;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorMessage.hidden = true;
  saveButton.disabled = true;

  const settings = {};
  for (const [key, id] of Object.entries(fields)) {
    const element = document.getElementById(id);
    settings[key] = element.value.trim();
  }

  try {
    await apiRequest('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    });
    showToast('الران تنظیمات الالن الاناب.');
  } catch (error) {
    showError(error.message || 'ومان الاناب');
  } finally {
    saveButton.disabled = false;
  }
});

document.getElementById('logoutButton')?.addEventListener('click', async () => {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
  } catch (error) {
    console.error('Logout failed:', error);
  } finally {
    window.location.href = 'login.html';
  }
});

document.getElementById('menuButton')?.addEventListener('click', () => {
  document.getElementById('sidebar')?.classListe.toggle('open');
});

loadSettings();