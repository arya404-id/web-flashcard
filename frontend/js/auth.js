/**
 * auth.js — Login & Register form handlers.
 */

document.addEventListener('DOMContentLoaded', () => {
    redirectIfLoggedIn();

    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const showRegisterBtn = document.getElementById('show-register');
    const showLoginBtn = document.getElementById('show-login');
    const loginPanel = document.getElementById('login-panel');
    const registerPanel = document.getElementById('register-panel');

    // ── Toggle antara Login ↔ Register ──────────────────────────────
    showRegisterBtn.addEventListener('click', (e) => {
        e.preventDefault();
        loginPanel.style.display = 'none';
        registerPanel.style.display = 'block';
        registerPanel.classList.add('page-enter');
    });

    showLoginBtn.addEventListener('click', (e) => {
        e.preventDefault();
        registerPanel.style.display = 'none';
        loginPanel.style.display = 'block';
        loginPanel.classList.add('page-enter');
    });

    // ── Login Handler ───────────────────────────────────────────────
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = loginForm.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.textContent = 'Memproses...';

        const username = document.getElementById('login-username').value.trim();
        const password = document.getElementById('login-password').value;

        try {
            const res = await apiFetch('/auth/login', {
                method: 'POST',
                body: JSON.stringify({ username, password }),
            });

            const data = await res.json();

            if (!res.ok) {
                showToast(data.detail || 'Login gagal', 'error');
                return;
            }

            localStorage.setItem('token', data.access_token);
            localStorage.setItem('username', username);
            localStorage.setItem('is_admin', data.is_admin);
            showToast('Login berhasil! Mengalihkan...', 'success');
            setTimeout(() => (window.location.href = '/dashboard.html'), 800);
        } catch (err) {
            showToast('Koneksi gagal. Coba lagi.', 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Masuk';
        }
    });

    // ── Register Handler ────────────────────────────────────────────
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = registerForm.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.textContent = 'Memproses...';

        const username = document.getElementById('reg-username').value.trim();
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;
        const confirmPassword = document.getElementById('reg-confirm-password').value;

        // Client-side validation
        if (password !== confirmPassword) {
            showToast('Password tidak cocok!', 'error');
            btn.disabled = false;
            btn.textContent = 'Daftar';
            return;
        }

        if (password.length < 6) {
            showToast('Password minimal 6 karakter', 'error');
            btn.disabled = false;
            btn.textContent = 'Daftar';
            return;
        }

        try {
            const res = await apiFetch('/auth/register', {
                method: 'POST',
                body: JSON.stringify({ username, email, password }),
            });

            const data = await res.json();

            if (!res.ok) {
                showToast(data.detail || 'Registrasi gagal', 'error');
                return;
            }

            showToast('Akun berhasil dibuat! Silakan login.', 'success');
            // Switch ke login panel
            registerPanel.style.display = 'none';
            loginPanel.style.display = 'block';
            document.getElementById('login-username').value = username;
        } catch (err) {
            showToast('Koneksi gagal. Coba lagi.', 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Daftar';
        }
    });
});
