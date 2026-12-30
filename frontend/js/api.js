/**
 * api.js — Fetch wrapper dengan JWT header injection.
 * Semua API call melalui fungsi ini agar token otomatis disertakan.
 */

const API_BASE = '/api';

// ── Theme Switcher (Espresso Dark ↔ Latte Cream Light) ──────────────
function getSavedTheme() {
    const saved = localStorage.getItem('theme');
    return saved === 'light' ? 'light' : 'dark';
}

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
    document.querySelectorAll('.theme-switch').forEach((btn) => {
        btn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
        btn.setAttribute('title', theme === 'light' ? 'Ganti ke Mode Gelap (Espresso)' : 'Ganti ke Mode Terang (Latte)');
    });
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || getSavedTheme();
    applyTheme(current === 'light' ? 'dark' : 'light');
}

// Terapkan tema segera saat script dimuat
applyTheme(getSavedTheme());

/**
 * Wrapper untuk fetch() yang otomatis menambahkan Authorization header.
 * @param {string} endpoint - path relatif (misal "/cards")
 * @param {object} options - fetch options (method, body, dll)
 * @returns {Promise<Response>}
 */
async function apiFetch(endpoint, options = {}) {
    const token = localStorage.getItem('token');
    const headers = {
        ...(options.headers || {}),
    };

    // Tambahkan Authorization header jika token ada
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    // Tambahkan Content-Type jika body bukan FormData (untuk file upload)
    if (options.body && !(options.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
    });

    // Auto-redirect ke login jika token expired (401)
    if (response.status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('username');
        localStorage.removeItem('is_admin');
        window.location.href = '/index.html';
        return;
    }

    return response;
}

/**
 * Toast notification system.
 */
function showToast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    // Auto-remove setelah 3.5 detik
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(100px)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

/**
 * Cek apakah user sudah login (ada token di localStorage).
 * Redirect ke login jika belum.
 */
function requireAuth() {
    if (!localStorage.getItem('token')) {
        window.location.href = '/index.html';
    }
}

/**
 * Cek apakah user sudah login. Jika iya, redirect ke dashboard.
 */
function redirectIfLoggedIn() {
    if (localStorage.getItem('token')) {
        window.location.href = '/dashboard.html';
    }
}
