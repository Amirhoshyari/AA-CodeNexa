
const API_URL = 'https://aa-codenexa.onrender.com/api/v1';

const elements = {
  users: document.getElementById('usersCount'),
  projects: document.getElementById('projectsCount'),
  consultations: document.getElementById('consultationsCount'),
  messages: document.getElementById('messagesCount'),
  status: document.getElementById('dashboardStatus'),
  toast: document.getElementById('toast'),
  sidebar: document.getElementById('sidebar'),
  menuButton: document.getElementById('menuButton'),
  logoutButton: document.getElementById('logoutButton'),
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
  }, 3500);
}

function setDashboardValues(data) {
  elements.users.textContent = data.users ?? 0;
  elements.projects.textContent = data.project_requests ?? 0;
  elements.consultations.textContent = data.consultations ?? 0;
  elements.messages.textContent = data.unread_messages ?? 0;
}

async function loadDashboard() {
  elements.status.textContent = 'در حال دریافت...';

  try {
    const result = await apiRequest('/admin/dashboard');

    if (!result.success || !result.data) {
      throw new Error('اطلاعات داشبورد معتبر نیست.');
    }

    setDashboardValues(result.data);

    elements.status.textContent = 'موفق';
    elements.status.className = 'online';

  } catch (error) {
    elements.status.textContent =
      error.status === 401 || error.status === 403
        ? 'نیاز به ورود مدیر'
        : 'خطا در اتصال';

    elements.status.className = '';

    if (error.status === 401 || error.status === 403) {
      showToast('دسترسی مدیر تأیید نشد. لطفاً دوباره وارد شوید.');
    } else {
      showToast(error.message);
    }
  }
}

elements.menuButton?.addEventListener('click', () => {
  elements.sidebar.classList.toggle('open');
});

document.addEventListener('click', (event) => {
  if (
    window.innerWidth <= 760 &&
    elements.sidebar.classList.contains('open') &&
    !elements.sidebar.contains(event.target) &&
    !elements.menuButton.contains(event.target)
  ) {
    elements.sidebar.classList.remove('open');
  }
});

elements.logoutButton?.addEventListener('click', async () => {
  try {
    await apiRequest('/auth/logout', {
      method: 'POST',
    });

    window.location.href = '../login.html';
  } catch (error) {
    showToast(error.message);
  }
});

loadDashboard();
