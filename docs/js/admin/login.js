
const API_URL = 'https://aa-codenexa.onrender.com/api/v1';

const form = document.getElementById('loginForm');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const loginButton = document.getElementById('loginButton');
const errorMessage = document.getElementById('errorMessage');

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  errorMessage.textContent = '';
  loginButton.disabled = true;
  loginButton.textContent = 'در حال ورود...';

  try {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: emailInput.value.trim(),
        password: passwordInput.value,
      }),
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok || !result.success) {
      throw new Error(result.message || 'ورود ناموفق بود.');
    }

    if (result.data?.user?.role !== 'admin') {
      throw new Error('این حساب دسترسی مدیر ندارد.');
    }

    window.location.href = 'index.html';

  } catch (error) {
    errorMessage.textContent = error.message;
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = 'ورود به پنل';
  }
});
