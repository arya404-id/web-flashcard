/**
 * admin.js — Admin panel logic: real active time monitoring, add/delete user.
 */

document.addEventListener('DOMContentLoaded', () => {
    requireAuth();

    const isAdmin = localStorage.getItem('is_admin') === 'true';
    if (!isAdmin) {
        showToast('Anda tidak memiliki akses ke halaman ini', 'error');
        setTimeout(() => {
            window.location.href = '/dashboard.html';
        }, 1200);
        return;
    }

    loadUsers();

    // Auto-refresh daftar user tiap 30 detik agar waktu aktif ter-update
    setInterval(loadUsers, 30000);

    document.getElementById('btn-refresh-users')?.addEventListener('click', loadUsers);

    // Logout
    document.getElementById('btn-logout')?.addEventListener('click', () => {
        localStorage.removeItem('token');
        localStorage.removeItem('username');
        localStorage.removeItem('is_admin');
        window.location.href = '/index.html';
    });

    // Add User Modal
    document.getElementById('btn-add-user')?.addEventListener('click', () => {
        document.getElementById('add-user-form').reset();
        document.getElementById('add-user-modal').classList.add('active');
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
            const id = e.currentTarget.getAttribute('data-close-modal');
            document.getElementById(id)?.classList.remove('active');
        });
    });

    document.getElementById('add-user-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'add-user-modal') {
            e.target.classList.remove('active');
        }
    });

    document.getElementById('add-user-form')?.addEventListener('submit', handleAddUser);
});

async function loadUsers() {
    try {
        const res = await apiFetch('/users/all');
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            showToast(data.detail || 'Gagal memuat data pengguna', 'error');
            return;
        }
        const users = await res.json();
        renderUsers(users);
    } catch (err) {
        showToast('Koneksi gagal', 'error');
    }
}

function renderUsers(users) {
    const tbody = document.getElementById('users-tbody');

    if (users.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding: 2rem;">Tidak ada pengguna</td></tr>';
        return;
    }

    tbody.innerHTML = users.map((user) => `
        <tr>
            <td style="color: var(--text-muted);">#${user.id}</td>
            <td class="font-semibold" style="color: var(--text-primary);">
                ${escapeHtml(user.username)}
                ${user.id === 1
                    ? '<span class="diff-badge diff-new" style="margin-left: 0.45rem; font-size: 0.65rem;">ADMIN UTAMA</span>'
                    : user.is_admin
                        ? '<span class="diff-badge diff-ready" style="margin-left: 0.45rem; font-size: 0.65rem;">ADMIN</span>'
                        : ''
                }
            </td>
            <td style="color: var(--text-secondary);">${escapeHtml(user.email)}</td>
            <td style="color: var(--text-muted); font-size: 0.85rem;">
                ${new Date(user.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
            </td>
            <td>
                <span class="diff-badge diff-ready">${user.card_count} Kartu</span>
            </td>
            <td class="font-semibold" style="color: var(--text-primary); font-variant-numeric: tabular-nums;">
                ${formatDuration(user.active_seconds || 0)}
            </td>
            <td style="font-size: 0.85rem;">
                ${formatLastActive(user.last_active_at)}
            </td>
            <td>
                ${user.id === 1
                    ? '<span class="text-xs" style="color: var(--text-muted);">-</span>'
                    : `<div style="display: flex; gap: 0.4rem; flex-wrap: nowrap;">
                        <button class="btn-ghost" style="padding: 0.35rem 0.65rem; font-size: 0.78rem; white-space: nowrap;" onclick="toggleAdminRole(${user.id}, '${escapeAttr(user.username)}', ${user.is_admin ? 'false' : 'true'})">
                            ${user.is_admin ? 'Cabut Admin' : 'Jadikan Admin'}
                        </button>
                        <button class="btn-danger" style="padding: 0.35rem 0.65rem; font-size: 0.78rem;" onclick="deleteUser(${user.id}, '${escapeAttr(user.username)}')">
                            Hapus
                        </button>
                    </div>`
                }
            </td>
        </tr>
    `).join('');
}

async function handleAddUser(e) {
    e.preventDefault();
    const username = document.getElementById('new-user-username').value.trim();
    const email = document.getElementById('new-user-email').value.trim();
    const password = document.getElementById('new-user-password').value;

    const btn = document.getElementById('btn-submit-user');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';

    try {
        const res = await apiFetch('/users', {
            method: 'POST',
            body: JSON.stringify({ username, email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            showToast(data.detail || 'Gagal menambahkan pengguna', 'error');
            return;
        }
        document.getElementById('add-user-modal').classList.remove('active');
        showToast(`Pengguna "${username}" berhasil ditambahkan`, 'success');
        await loadUsers();
    } catch {
        showToast('Koneksi gagal', 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Tambahkan';
    }
}

async function toggleAdminRole(userId, username, makeAdmin) {
    const label = makeAdmin
        ? `Jadikan "${username}" sebagai Admin?`
        : `Cabut hak Admin dari "${username}"?`;
    if (!confirm(label)) return;

    try {
        const res = await apiFetch(`/users/${userId}/admin`, {
            method: 'PATCH',
            body: JSON.stringify({ is_admin: makeAdmin }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            showToast(data.detail || 'Gagal mengubah hak admin', 'error');
            return;
        }
        showToast(data.message || 'Hak admin diperbarui', 'success');
        await loadUsers();
    } catch {
        showToast('Koneksi gagal', 'error');
    }
}

async function deleteUser(userId, username) {
    if (!confirm(`Hapus pengguna "${username}" beserta seluruh kartu dan riwayat belajarnya?`)) {
        return;
    }

    try {
        const res = await apiFetch(`/users/${userId}`, {
            method: 'DELETE',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            showToast(data.detail || 'Gagal menghapus pengguna', 'error');
            return;
        }
        showToast(data.message || `Pengguna "${username}" dihapus`, 'success');
        await loadUsers();
    } catch {
        showToast('Koneksi gagal', 'error');
    }
}

function formatDuration(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    if (s < 60) return `${s}d`;
    const hours = Math.floor(s / 3600);
    const minutes = Math.floor((s % 3600) / 60);
    const seconds = s % 60;
    if (hours > 0) return `${hours}j ${minutes}m`;
    return seconds > 0 ? `${minutes}m ${seconds}d` : `${minutes}m`;
}

function formatLastActive(isoDate) {
    if (!isoDate) return '<span style="color: var(--text-muted);">Belum aktif</span>';
    const raw = isoDate.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(isoDate) ? isoDate : isoDate + 'Z';
    const diffSec = Math.floor((Date.now() - new Date(raw).getTime()) / 1000);
    if (diffSec < 120) {
        return '<span class="diff-badge diff-easy">Aktif sekarang</span>';
    }
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mnt lalu`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
    return `${Math.floor(diffSec / 86400)} hari lalu`;
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function escapeAttr(str) {
    return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
