/**
 * admin.js — Admin panel logic.
 */

document.addEventListener('DOMContentLoaded', () => {
    requireAuth();
    
    // Pastikan user adalah admin
    const isAdmin = localStorage.getItem('is_admin') === 'true';
    if (!isAdmin) {
        showToast('Anda tidak memiliki akses ke halaman ini', 'error');
        setTimeout(() => {
            window.location.href = '/dashboard.html';
        }, 1500);
        return;
    }

    loadUsers();

    // Logout
    document.getElementById('btn-logout')?.addEventListener('click', () => {
        localStorage.removeItem('token');
        localStorage.removeItem('username');
        localStorage.removeItem('is_admin');
        window.location.href = '/index.html';
    });
});

async function loadUsers() {
    try {
        const res = await apiFetch('/users/all');
        if (!res.ok) {
            const data = await res.json();
            showToast(data.detail || 'Gagal memuat data', 'error');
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
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 2rem;">Tidak ada pengguna</td></tr>';
        return;
    }

    tbody.innerHTML = users.map(user => `
        <tr>
            <td style="color: var(--text-muted);">#${user.id}</td>
            <td class="font-medium" style="color: var(--text-primary);">
                ${escapeHtml(user.username)}
                ${user.id === 1 ? '<span class="diff-badge diff-hard" style="margin-left: 0.5rem; font-size: 0.7rem; padding: 0.1rem 0.4rem;">ADMIN</span>' : ''}
            </td>
            <td style="color: var(--text-secondary);">${escapeHtml(user.email)}</td>
            <td style="color: var(--text-muted); font-size: 0.9rem;">
                ${new Date(user.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
            </td>
            <td>
                <span style="background: rgba(99, 102, 241, 0.1); color: #818cf8; padding: 0.2rem 0.6rem; border-radius: 1rem; font-size: 0.85rem; font-weight: 500;">
                    ${user.card_count} Kartu
                </span>
            </td>
        </tr>
    `).join('');
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}
