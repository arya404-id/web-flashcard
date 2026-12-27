/**
 * dashboard.js — Card management, CSV import, bulk delete, difficulty filter.
 */

document.addEventListener('DOMContentLoaded', () => {
    requireAuth();
    initDashboard();
});

let allCards = [];
let editingCardId = null;
let selectedIds = new Set();

async function initDashboard() {
    // Set username di navbar
    const usernameEl = document.getElementById('nav-username');
    if (usernameEl) {
        usernameEl.textContent = localStorage.getItem('username') || 'User';
    }

    const isAdmin = localStorage.getItem('is_admin') === 'true';
    const btnAdmin = document.getElementById('btn-admin');
    if (isAdmin && btnAdmin) {
        btnAdmin.style.display = 'inline-block';
        btnAdmin.classList.remove('hidden');
    }

    await Promise.all([loadStats(), loadCards()]);
    setupEventListeners();
}

// ── Statistics ──────────────────────────────────────────────────────
async function loadStats() {
    try {
        const res = await apiFetch('/cards/count');
        if (!res.ok) return;
        const data = await res.json();
        document.getElementById('stat-total').textContent = data.total;
        document.getElementById('stat-due').textContent = data.due_today;
    } catch (err) {
        console.error('Failed to load stats:', err);
    }
}

// ── Load & Render Cards ─────────────────────────────────────────────
async function loadCards(search = '') {
    try {
        const difficulty = document.getElementById('filter-difficulty')?.value || '';
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (difficulty) params.set('difficulty', difficulty);

        const queryStr = params.toString() ? `?${params.toString()}` : '';
        const res = await apiFetch(`/cards${queryStr}`);
        if (!res.ok) return;
        allCards = await res.json();
        renderCards(allCards);
    } catch (err) {
        console.error('Failed to load cards:', err);
    }
}

function renderCards(cards) {
    const tbody = document.getElementById('cards-tbody');
    const emptyState = document.getElementById('empty-state');

    // Reset selection state
    selectedIds.clear();
    updateBulkDeleteUI();
    const selectAllEl = document.getElementById('select-all');
    if (selectAllEl) selectAllEl.checked = false;

    if (cards.length === 0) {
        tbody.innerHTML = '';
        emptyState.style.display = 'block';
        return;
    }

    emptyState.style.display = 'none';
    tbody.innerHTML = cards.map(card => `
        <tr data-card-id="${card.id}">
            <td class="checkbox-col">
                <input type="checkbox" class="card-checkbox card-row-checkbox" data-id="${card.id}" onchange="toggleCardSelection(${card.id}, this)">
            </td>
            <td class="font-medium" style="color: var(--text-primary); max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                ${escapeHtml(card.front)}
            </td>
            <td style="max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                ${escapeHtml(card.back)}
            </td>
            <td>
                ${getDifficultyBadge(card.difficulty)}
            </td>
            <td>
                <span class="box-badge box-${card.box_level}">📦 Box ${card.box_level}</span>
            </td>
            <td style="color: var(--text-muted); font-size: 0.85rem;">
                ${formatDate(card.next_review)}
            </td>
            <td>
                <div style="display: flex; gap: 0.5rem;">
                    <button class="btn-ghost" onclick="openEditModal(${card.id})" style="padding: 0.35rem 0.75rem; font-size: 0.8rem;">
                        ✏️ Edit
                    </button>
                    <button class="btn-danger" onclick="deleteCard(${card.id})" style="padding: 0.35rem 0.75rem;">
                        🗑️
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

// ── Difficulty Badge Helper ─────────────────────────────────────────
function getDifficultyBadge(difficulty) {
    const map = {
        ready:  { label: '✅ Siap Tes', cls: 'diff-ready' },
        easy:   { label: '😊 Mudah', cls: 'diff-easy' },
        medium: { label: '🤔 Sedang', cls: 'diff-medium' },
        hard:   { label: '😣 Sulit', cls: 'diff-hard' },
    };
    const info = map[difficulty] || { label: '✨ Baru', cls: 'diff-new' };
    return `<span class="diff-badge ${info.cls}">${info.label}</span>`;
}

// ── Checkbox Selection ──────────────────────────────────────────────
function toggleCardSelection(cardId, checkbox) {
    const row = checkbox.closest('tr');
    if (checkbox.checked) {
        selectedIds.add(cardId);
        row.classList.add('row-selected');
    } else {
        selectedIds.delete(cardId);
        row.classList.remove('row-selected');
    }
    updateBulkDeleteUI();
    updateSelectAllState();
}

function toggleSelectAll() {
    const selectAll = document.getElementById('select-all');
    const checkboxes = document.querySelectorAll('.card-row-checkbox');
    
    checkboxes.forEach(cb => {
        const cardId = parseInt(cb.dataset.id);
        const row = cb.closest('tr');
        cb.checked = selectAll.checked;
        if (selectAll.checked) {
            selectedIds.add(cardId);
            row.classList.add('row-selected');
        } else {
            selectedIds.delete(cardId);
            row.classList.remove('row-selected');
        }
    });
    updateBulkDeleteUI();
}

function updateSelectAllState() {
    const checkboxes = document.querySelectorAll('.card-row-checkbox');
    const selectAll = document.getElementById('select-all');
    if (checkboxes.length === 0) {
        selectAll.checked = false;
        return;
    }
    selectAll.checked = selectedIds.size === checkboxes.length;
}

function updateBulkDeleteUI() {
    const btn = document.getElementById('btn-bulk-delete');
    const countEl = document.getElementById('bulk-count');
    if (selectedIds.size > 0) {
        btn.style.display = 'inline-flex';
        countEl.textContent = selectedIds.size;
    } else {
        btn.style.display = 'none';
    }
}

// ── Bulk Delete ─────────────────────────────────────────────────────
async function bulkDeleteCards() {
    const count = selectedIds.size;
    if (count === 0) return;

    if (!confirm(`Yakin ingin menghapus ${count} kartu yang dipilih? Tindakan ini tidak bisa dibatalkan.`)) {
        return;
    }

    const btn = document.getElementById('btn-bulk-delete');
    btn.disabled = true;
    btn.textContent = '⏳ Menghapus...';

    try {
        const res = await apiFetch('/cards/bulk', {
            method: 'DELETE',
            body: JSON.stringify({ ids: Array.from(selectedIds) }),
        });

        const data = await res.json();

        if (!res.ok) {
            showToast(data.detail || 'Gagal menghapus kartu', 'error');
            return;
        }

        showToast(data.message, 'success');
        selectedIds.clear();
        await Promise.all([loadStats(), loadCards()]);
    } catch (err) {
        showToast('Koneksi gagal', 'error');
    } finally {
        btn.disabled = false;
        updateBulkDeleteUI();
    }
}

// ── Event Listeners ─────────────────────────────────────────────────
function setupEventListeners() {
    // Search (debounced)
    const searchInput = document.getElementById('search-input');
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => loadCards(e.target.value), 350);
    });

    // Difficulty filter
    document.getElementById('filter-difficulty').addEventListener('change', () => {
        const search = document.getElementById('search-input').value;
        loadCards(search);
    });

    // Select All checkbox
    document.getElementById('select-all').addEventListener('change', toggleSelectAll);

    // Bulk Delete button
    document.getElementById('btn-bulk-delete').addEventListener('click', bulkDeleteCards);

    // Add card modal
    document.getElementById('btn-add-card').addEventListener('click', () => {
        editingCardId = null;
        document.getElementById('modal-title').textContent = 'Tambah Kartu Baru';
        document.getElementById('card-front').value = '';
        document.getElementById('card-back').value = '';
        document.getElementById('btn-save-card').textContent = 'Tambahkan';
        openModal('card-modal');
    });

    // Save card (add or edit)
    document.getElementById('card-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const front = document.getElementById('card-front').value.trim();
        const back = document.getElementById('card-back').value.trim();

        if (!front || !back) {
            showToast('Isi kedua sisi kartu!', 'error');
            return;
        }

        try {
            let res;
            if (editingCardId) {
                res = await apiFetch(`/cards/${editingCardId}`, {
                    method: 'PUT',
                    body: JSON.stringify({ front, back }),
                });
            } else {
                res = await apiFetch('/cards', {
                    method: 'POST',
                    body: JSON.stringify({ front, back }),
                });
            }

            if (!res.ok) {
                const data = await res.json();
                showToast(data.detail || 'Gagal menyimpan', 'error');
                return;
            }

            showToast(editingCardId ? 'Kartu diperbarui!' : 'Kartu ditambahkan!', 'success');
            closeModal('card-modal');
            await Promise.all([loadStats(), loadCards()]);
        } catch (err) {
            showToast('Koneksi gagal', 'error');
        }
    });

    // CSV Import
    document.getElementById('btn-import-csv').addEventListener('click', () => {
        openModal('csv-modal');
    });

    // CSV Drop Zone
    const dropZone = document.getElementById('csv-drop-zone');
    const fileInput = document.getElementById('csv-file-input');

    dropZone.addEventListener('click', () => fileInput.click());

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        const file = e.dataTransfer.files[0];
        if (file) handleCSVUpload(file);
    });

    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) handleCSVUpload(file);
    });

    // Profile button
    document.getElementById('btn-profile').addEventListener('click', openProfileModal);

    // Profile form submit
    document.getElementById('profile-form').addEventListener('submit', saveProfile);

    // Close modals
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
        btn.addEventListener('click', () => {
            const modalId = btn.getAttribute('data-close-modal');
            closeModal(modalId);
        });
    });

    // Logout
    document.getElementById('btn-logout').addEventListener('click', () => {
        localStorage.removeItem('token');
        localStorage.removeItem('username');
        window.location.href = '/index.html';
    });
}

// ── CSV Upload Handler ──────────────────────────────────────────────
async function handleCSVUpload(file) {
    if (!file.name.endsWith('.csv')) {
        showToast('File harus berformat .csv', 'error');
        return;
    }

    const formData = new FormData();
    formData.append('file', file);

    document.getElementById('csv-status').textContent = 'Mengunggah...';

    try {
        const res = await apiFetch('/cards/import-csv', {
            method: 'POST',
            body: formData,
        });

        const data = await res.json();

        if (!res.ok) {
            showToast(data.detail || 'Import gagal', 'error');
            document.getElementById('csv-status').textContent = '';
            return;
        }

        showToast(`${data.imported} kartu berhasil diimpor!`, 'success');
        document.getElementById('csv-status').textContent = `✅ ${data.imported} kartu diimpor`;
        await Promise.all([loadStats(), loadCards()]);

        setTimeout(() => closeModal('csv-modal'), 1500);
    } catch (err) {
        showToast('Upload gagal', 'error');
        document.getElementById('csv-status').textContent = '';
    }
}

// ── Edit Card ───────────────────────────────────────────────────────
function openEditModal(cardId) {
    const card = allCards.find(c => c.id === cardId);
    if (!card) return;

    editingCardId = cardId;
    document.getElementById('modal-title').textContent = 'Edit Kartu';
    document.getElementById('card-front').value = card.front;
    document.getElementById('card-back').value = card.back;
    document.getElementById('btn-save-card').textContent = 'Simpan Perubahan';
    openModal('card-modal');
}

// ── Delete Card ─────────────────────────────────────────────────────
async function deleteCard(cardId) {
    if (!confirm('Yakin ingin menghapus kartu ini?')) return;

    try {
        const res = await apiFetch(`/cards/${cardId}`, { method: 'DELETE' });
        if (res.status === 204 || res.ok) {
            showToast('Kartu dihapus', 'success');
            await Promise.all([loadStats(), loadCards()]);
        }
    } catch (err) {
        showToast('Gagal menghapus', 'error');
    }
}

// ── Modal Helpers ───────────────────────────────────────────────────
function openModal(id) {
    document.getElementById(id).classList.add('active');
}

function closeModal(id) {
    document.getElementById(id).classList.remove('active');
}

// ── Utility ─────────────────────────────────────────────────────────
function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function formatDate(isoString) {
    const date = new Date(isoString);
    const now = new Date();
    const diffDays = Math.ceil((date - now) / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) return '📅 Hari ini';
    if (diffDays === 1) return '📅 Besok';
    return `📅 ${diffDays} hari lagi`;
}

// ── Profile Management ──────────────────────────────────────────────
async function openProfileModal() {
    try {
        const res = await apiFetch('/users/me');
        if (!res.ok) {
            showToast('Gagal memuat data profil', 'error');
            return;
        }
        const user = await res.json();

        // Auto-fill fields
        document.getElementById('profile-username').value = user.username;
        document.getElementById('profile-email').value = user.email;

        // Password fields always empty
        document.getElementById('profile-password').value = '';
        document.getElementById('profile-confirm-password').value = '';

        // Avatar initial
        const avatar = document.getElementById('profile-avatar');
        avatar.textContent = (user.username || 'U').charAt(0).toUpperCase();

        // Joined date
        const joinedEl = document.getElementById('profile-joined');
        const joinDate = new Date(user.created_at);
        joinedEl.textContent = `Bergabung sejak ${joinDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`;

        openModal('profile-modal');
    } catch (err) {
        showToast('Koneksi gagal', 'error');
    }
}

async function saveProfile(e) {
    e.preventDefault();

    const username = document.getElementById('profile-username').value.trim();
    const email = document.getElementById('profile-email').value.trim();
    const password = document.getElementById('profile-password').value;
    const confirmPassword = document.getElementById('profile-confirm-password').value;
    const btn = document.getElementById('btn-save-profile');

    // Client-side validation
    if (!username || !email) {
        showToast('Username dan email tidak boleh kosong', 'error');
        return;
    }

    if (password) {
        if (password.length < 6) {
            showToast('Password minimal 6 karakter', 'error');
            return;
        }
        if (password !== confirmPassword) {
            showToast('Konfirmasi password tidak cocok', 'error');
            return;
        }
    }

    // Build payload — only send password if filled
    const payload = { username, email };
    if (password) {
        payload.password = password;
    }

    btn.disabled = true;
    btn.textContent = '⏳ Menyimpan...';

    try {
        const res = await apiFetch('/users/me', {
            method: 'PATCH',
            body: JSON.stringify(payload),
        });

        const data = await res.json();

        if (!res.ok) {
            showToast(data.detail || 'Gagal memperbarui profil', 'error');
            return;
        }

        // Sync localStorage & navbar
        localStorage.setItem('username', data.username);
        const navUser = document.getElementById('nav-username');
        if (navUser) navUser.textContent = data.username;

        showToast('Profil berhasil diperbarui!', 'success');
        closeModal('profile-modal');
    } catch (err) {
        showToast('Koneksi gagal', 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = '💾 Simpan Perubahan';
    }
}
