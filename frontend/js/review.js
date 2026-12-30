/**
 * review.js — Review session with Practice vs Test mode,
 * 3D card flip, rating buttons, TTS, and configurable quota.
 */

document.addEventListener('DOMContentLoaded', () => {
    requireAuth();
    initReview();
});

let reviewCards = [];
let currentIndex = 0;
let totalCards = 0;
let reviewMode = null; // 'practice' | 'test'
let markedReadyCount = 0;
let isMarkingReady = false;
let isSubmittingRating = false;

async function initReview() {
    const usernameEl = document.getElementById('nav-username');
    if (usernameEl) {
        usernameEl.textContent = localStorage.getItem('username') || 'User';
    }
    // Mode selection screen sudah visible by default
    // User harus pilih mode dulu sebelum sesi dimulai
}

// ── Mode Selection ──────────────────────────────────────────────────
function selectMode(mode) {
    reviewMode = mode;

    // Tampilkan input kuota sesuai mode yang dipilih
    const practiceQuota = document.getElementById('quota-section-practice');
    const testQuota = document.getElementById('quota-section-test');
    practiceQuota.style.display = 'none';
    testQuota.style.display = 'none';

    if (mode === 'practice') {
        practiceQuota.style.display = 'block';
    } else {
        testQuota.style.display = 'block';
    }

    // Highlight card yang dipilih, dim yang lain
    document.querySelectorAll('.mode-card').forEach(c => {
        c.style.opacity = '0.4';
        c.style.pointerEvents = 'none';
    });
    const activeCard = mode === 'practice'
        ? document.querySelector('.mode-card-practice')
        : document.querySelector('.mode-card-test');
    activeCard.style.opacity = '1';
    activeCard.style.pointerEvents = 'auto';
}

function startSession() {
    // Baca kuota dari input yang sesuai dengan mode aktif
    const inputId = reviewMode === 'practice' ? 'quota-input-practice' : 'quota-input-test';
    const quota = parseInt(document.getElementById(inputId).value) || 20;
    document.getElementById('mode-selection').style.display = 'none';

    if (reviewMode === 'practice') {
        startPracticeMode(quota);
    } else {
        startTestMode(quota);
    }
}

// ── Practice Mode ───────────────────────────────────────────────────
async function startPracticeMode(quota) {
    const loadingEl = document.getElementById('review-loading');
    const contentEl = document.getElementById('review-content');
    const completeEl = document.getElementById('review-complete');
    const sessionInfo = document.getElementById('session-info');

    loadingEl.style.display = 'block';

    try {
        // Mode Latihan: ambil gabungan kartu BARU & SULIT dari /api/review/practice
        const res = await apiFetch(`/review/practice?limit=${quota}`);
        if (!res.ok) {
            showToast('Gagal memuat kartu', 'error');
            return;
        }

        const data = await res.json();
        reviewCards = data.cards;
        totalCards = reviewCards.length;
        markedReadyCount = 0;

        // Update info badges (untuk Mode Latihan: Sulit & Baru)
        const dueBadge = document.getElementById('info-due-badge');
        if (dueBadge) {
            dueBadge.innerHTML = `Sulit: <strong id="info-due">${data.total_hard}</strong>`;
        }
        document.getElementById('info-new').textContent = data.total_new;

        loadingEl.style.display = 'none';

        if (totalCards === 0) {
            completeEl.style.display = 'block';
            document.getElementById('complete-message').textContent =
                'Tidak ada kartu Baru atau Sulit untuk dilatih. Tambah kartu baru atau lanjut ke Mode Tes!';
            return;
        }

        // Setup UI untuk mode latihan
        sessionInfo.style.display = 'block';
        document.getElementById('session-title').textContent = 'Mode Latihan (Baru & Sulit)';

        // Tampilkan practice buttons, sembunyikan rating buttons & test shortcuts
        document.getElementById('shortcuts-hint').style.display = 'none';
        document.getElementById('practice-shortcuts-hint').style.display = 'block';
        document.getElementById('back-hint').textContent = 'Klik "Selanjutnya" untuk lanjut';

        contentEl.style.display = 'block';
        currentIndex = 0;
        showCard();
    } catch (err) {
        showToast('Koneksi gagal', 'error');
        console.error(err);
    }
}

// ── Test Mode ───────────────────────────────────────────────────────
async function startTestMode(quota) {
    const loadingEl = document.getElementById('review-loading');
    const contentEl = document.getElementById('review-content');
    const completeEl = document.getElementById('review-complete');
    const sessionInfo = document.getElementById('session-info');

    loadingEl.style.display = 'block';

    try {
        // Mode Tes: ambil kartu via /review/session dengan kuota
        const res = await apiFetch(`/review/session?limit=${quota}`);
        if (!res.ok) {
            showToast('Gagal memuat sesi review', 'error');
            return;
        }

        const data = await res.json();
        reviewCards = data.cards;
        totalCards = reviewCards.length;

        // Update info badges (Mode Tes: Jatuh tempo & Baru)
        const dueBadge = document.getElementById('info-due-badge');
        if (dueBadge) {
            dueBadge.innerHTML = `Jatuh tempo: <strong id="info-due">${data.total_due}</strong>`;
        }
        document.getElementById('info-new').textContent = data.total_new;

        loadingEl.style.display = 'none';

        if (totalCards === 0) {
            completeEl.style.display = 'block';
            document.getElementById('complete-message').textContent =
                'Tidak ada kartu untuk di-review hari ini. Kembali besok atau tambah kartu baru!';
            return;
        }

        // Setup UI untuk mode tes
        sessionInfo.style.display = 'block';
        document.getElementById('session-title').textContent = 'Mode Tes';

        // Tampilkan test shortcuts, sembunyikan practice buttons
        document.getElementById('shortcuts-hint').style.display = 'block';
        document.getElementById('practice-shortcuts-hint').style.display = 'none';

        contentEl.style.display = 'block';
        currentIndex = 0;
        showCard();
    } catch (err) {
        showToast('Koneksi gagal', 'error');
        console.error(err);
    }
}

// ── Show Current Card ───────────────────────────────────────────────
function showCard() {
    const card = reviewCards[currentIndex];
    if (!card) return;

    const flashcard = document.getElementById('flashcard');

    // Matikan animasi transisi sementara agar kartu langsung kembali ke depan
    flashcard.style.transition = 'none';
    flashcard.classList.remove('is-flipped');
    void flashcard.offsetWidth; // Force repaint

    // Update teks kartu
    document.getElementById('card-front-text').textContent = card.front;
    document.getElementById('card-back-text').textContent = card.back;

    // Kembalikan animasi transisi
    flashcard.style.transition = '';

    // Update progress
    updateProgress();

    // Sembunyikan semua action buttons sampai kartu dibalik
    document.getElementById('rating-buttons').style.display = 'none';
    document.getElementById('practice-buttons').style.display = 'none';
    document.getElementById('flip-hint').style.display = 'block';

    // Update counter
    if (reviewMode === 'practice') {
        // Infinite loop — tampilkan posisi siklik
        document.getElementById('card-counter').textContent =
            `${currentIndex + 1} / ${totalCards} (∞)`;
    } else {
        document.getElementById('card-counter').textContent =
            `${currentIndex + 1} / ${totalCards}`;
    }

    // Update box info
    document.getElementById('card-box-info').textContent = `Box ${card.box_level}`;
}

// ── Flip Card ───────────────────────────────────────────────────────
function flipCard() {
    const flashcard = document.getElementById('flashcard');
    flashcard.classList.toggle('is-flipped');

    if (flashcard.classList.contains('is-flipped')) {
        // Kartu dibalik — tampilkan buttons sesuai mode
        document.getElementById('flip-hint').style.display = 'none';

        if (reviewMode === 'test') {
            document.getElementById('rating-buttons').style.display = 'flex';
        } else {
            document.getElementById('practice-buttons').style.display = 'flex';
        }
    } else {
        // Kartu dikembalikan ke depan
        document.getElementById('rating-buttons').style.display = 'none';
        document.getElementById('practice-buttons').style.display = 'none';
        document.getElementById('flip-hint').style.display = 'block';
    }
}

// ── Practice: Next Card (NO API CALL) ───────────────────────────────
function practiceNext() {
    // Infinite loop — kembali ke awal setelah kartu terakhir
    currentIndex = (currentIndex + 1) % totalCards;
    showCard();
}

// ── Test: Submit Rating (API CALL to update SRS) ────────────────────
async function submitRating(rating) {
    if (isSubmittingRating) return;
    const card = reviewCards[currentIndex];
    if (!card) return;

    const flashcard = document.getElementById('flashcard');
    if (!flashcard || !flashcard.classList.contains('is-flipped')) return;

    isSubmittingRating = true;

    // Disable & sembunyikan buttons segera agar tidak bisa di-spam
    const buttons = document.querySelectorAll('.rating-btn');
    buttons.forEach(b => b.disabled = true);
    document.getElementById('rating-buttons').style.display = 'none';

    try {
        // WAJIB: panggil API untuk memperbarui tingkat kesulitan & jadwal
        const res = await apiFetch('/review/answer', {
            method: 'POST',
            body: JSON.stringify({
                card_id: card.id,
                rating: rating,
            }),
        });

        if (!res.ok) {
            const data = await res.json();
            showToast(data.detail || 'Gagal menyimpan jawaban', 'error');
            document.getElementById('rating-buttons').style.display = 'flex';
            return;
        }

        // Feedback visual berdasarkan rating
        const feedbackMap = {
            hard: { text: 'Sulit — Akan muncul besok', type: 'error' },
            medium: { text: 'Sedang — Dijadwalkan ulang', type: 'info' },
            easy: { text: 'Mudah — Interval diperpanjang', type: 'success' },
        };
        const feedback = feedbackMap[rating];
        showToast(feedback.text, feedback.type);

        // Next card
        currentIndex++;
        if (currentIndex >= totalCards) {
            showComplete();
        } else {
            showCard();
        }
    } catch (err) {
        showToast('Koneksi gagal', 'error');
        document.getElementById('rating-buttons').style.display = 'flex';
    } finally {
        buttons.forEach(b => b.disabled = false);
        isSubmittingRating = false;
    }
}

// ── Review Complete ─────────────────────────────────────────────────
function showComplete() {
    document.getElementById('review-content').style.display = 'none';
    const completeEl = document.getElementById('review-complete');
    completeEl.style.display = 'block';
    document.getElementById('complete-message').textContent =
        `Sesi selesai! Kamu telah me-review ${totalCards} kartu.`;
    document.getElementById('complete-count').textContent = totalCards;
}

// ── Progress Bar ────────────────────────────────────────────────────
function updateProgress() {
    const percent = totalCards > 0 ? ((currentIndex) / totalCards) * 100 : 0;
    document.getElementById('progress-fill').style.width = `${percent}%`;
    document.getElementById('progress-text').textContent = `${Math.round(percent)}%`;
}

// ── Text-to-Speech ──────────────────────────────────────────────────
function speakFront() {
    const card = reviewCards[currentIndex];
    if (!card) return;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(card.front);

    // Deteksi bahasa sederhana
    const hasJapanese = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/.test(card.front);
    const hasKorean = /[\uAC00-\uD7AF\u1100-\u11FF]/.test(card.front);
    const hasArabic = /[\u0600-\u06FF]/.test(card.front);
    const hasChinese = /[\u4E00-\u9FFF]/.test(card.front) && !hasJapanese;

    if (hasJapanese) utterance.lang = 'ja-JP';
    else if (hasKorean) utterance.lang = 'ko-KR';
    else if (hasArabic) utterance.lang = 'ar-SA';
    else if (hasChinese) utterance.lang = 'zh-CN';
    else utterance.lang = 'en-US';

    utterance.rate = 0.85;
    utterance.pitch = 1;

    const btn = document.getElementById('btn-speak');
    btn.classList.add('speaking');
    utterance.onend = () => btn.classList.remove('speaking');
    utterance.onerror = () => btn.classList.remove('speaking');

    window.speechSynthesis.speak(utterance);
}

function speakBack() {
    const card = reviewCards[currentIndex];
    if (!card) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(card.back);
    utterance.lang = 'id-ID'; // Force Indonesian for the back
    utterance.rate = 0.85;
    utterance.pitch = 1;

    const btn = document.getElementById('btn-speak-back');
    if (btn) {
        btn.classList.add('speaking');
        utterance.onend = () => btn.classList.remove('speaking');
        utterance.onerror = () => btn.classList.remove('speaking');
    }

    window.speechSynthesis.speak(utterance);
}

// ── Keyboard Shortcuts ──────────────────────────────────────────────
document.addEventListener('keydown', (e) => {
    // Abaikan shortcut saat user sedang mengetik di input/textarea atau modal terbuka
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    const modalOpen = document.querySelector('.modal-overlay.active');
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable) || modalOpen) {
        return;
    }

    // Abaikan spam key-hold
    if (e.repeat) return;

    const content = document.getElementById('review-content');
    if (!content || content.style.display === 'none') return;

    const flashcard = document.getElementById('flashcard');
    const isFlipped = flashcard && flashcard.classList.contains('is-flipped');

    switch (e.key) {
        case ' ':       // Space → flip card
        case 'Enter':
            e.preventDefault();
            flipCard();
            break;
        case '1':       // 1 → Hard (hanya mode tes & kartu sudah dibalik)
            if (reviewMode === 'test' && isFlipped && !isSubmittingRating && document.getElementById('rating-buttons').style.display !== 'none')
                submitRating('hard');
            break;
        case '2':       // 2 → Medium (hanya mode tes & kartu sudah dibalik)
            if (reviewMode === 'test' && isFlipped && !isSubmittingRating && document.getElementById('rating-buttons').style.display !== 'none')
                submitRating('medium');
            break;
        case '3':       // 3 → Easy (hanya mode tes & kartu sudah dibalik)
            if (reviewMode === 'test' && isFlipped && !isSubmittingRating && document.getElementById('rating-buttons').style.display !== 'none')
                submitRating('easy');
            break;
        case 'ArrowRight': // → Next (hanya mode latihan)
            if (reviewMode === 'practice')
                practiceNext();
            break;
        case 's':       // S → Speak
        case 'S':
            if (isFlipped) {
                speakBack();
            } else {
                speakFront();
            }
            break;
    }
});

// ── Modal & Edit/Delete Functions (Mode Latihan) ────────────────────

function openModal(id) {
    document.getElementById(id).classList.add('active');
}

function closeModal(id) {
    document.getElementById(id).classList.remove('active');
}

// Event listener for closing modals
document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', (e) => {
        closeModal(e.currentTarget.getAttribute('data-close-modal'));
    });
});

async function editCurrentCard() {
    const card = reviewCards[currentIndex];
    if (!card) return;

    document.getElementById('card-front').value = card.front;
    document.getElementById('card-back').value = card.back;
    openModal('card-modal');
}

document.getElementById('card-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const card = reviewCards[currentIndex];
    if (!card) return;

    const front = document.getElementById('card-front').value.trim();
    const back = document.getElementById('card-back').value.trim();

    if (!front || !back) {
        showToast('Depan dan belakang harus diisi', 'error');
        return;
    }

    const btnSave = document.getElementById('btn-save-card');
    btnSave.disabled = true;
    btnSave.textContent = 'Menyimpan...';

    try {
        const res = await apiFetch(`/cards/${card.id}`, {
            method: 'PUT',
            body: JSON.stringify({ front, back })
        });
        if (res.ok) {
            const updatedCard = await res.json();
            // Update local array
            reviewCards[currentIndex] = updatedCard;
            showCard(); // Refresh current card view
            closeModal('card-modal');
            showToast('Kartu diperbarui', 'success');
        } else {
            showToast('Gagal memperbarui kartu', 'error');
        }
    } catch (err) {
        showToast('Koneksi gagal', 'error');
    } finally {
        btnSave.disabled = false;
        btnSave.textContent = 'Simpan Perubahan';
    }
});

async function deleteCurrentCard() {
    const card = reviewCards[currentIndex];
    if (!card) return;

    if (!confirm(`Hapus kartu "${card.front}" secara permanen?`)) return;

    try {
        const res = await apiFetch(`/cards/${card.id}`, {
            method: 'DELETE'
        });
        if (res.ok) {
            showToast('Kartu berhasil dihapus permanen', 'success');
            // Remove from array
            reviewCards.splice(currentIndex, 1);
            totalCards--;

            if (totalCards === 0) {
                showComplete();
            } else {
                // Adjust index if we deleted the last card
                if (currentIndex >= totalCards) {
                    currentIndex = 0;
                }
                showCard();
            }
        } else {
            showToast('Gagal menghapus kartu', 'error');
        }
    } catch (err) {
        showToast('Koneksi gagal', 'error');
    }
}

async function removeCardFromSession() {
    if (isMarkingReady) return;
    const card = reviewCards[currentIndex];
    if (!card) return;

    isMarkingReady = true;
    const removedCard = card;
    const removedIndex = currentIndex;
    const scene = document.querySelector('.flashcard-scene');

    // Optimistic UI: jalankan request ke server di background tanpa bikin layar delay
    const requestPromise = apiFetch('/review/practice/ready', {
        method: 'POST',
        body: JSON.stringify({ card_id: removedCard.id }),
    });

    // Animasi keluar singkat (200ms) langsung jalan saat diklik
    if (scene) {
        scene.classList.add('is-ready-exit');
        await new Promise(resolve => setTimeout(resolve, 200));
        scene.classList.remove('is-ready-exit');
    }

    markedReadyCount++;
    reviewCards.splice(removedIndex, 1);
    totalCards--;

    if (totalCards === 0) {
        document.getElementById('review-content').style.display = 'none';
        const completeEl = document.getElementById('review-complete');
        completeEl.style.display = 'block';
        document.getElementById('complete-message').textContent =
            'Semua kartu Baru & Sulit sudah ditandai Siap Tes. Lanjut ke Mode Tes sekarang.';
        document.getElementById('complete-count').textContent = markedReadyCount;
    } else {
        if (currentIndex >= totalCards) {
            currentIndex = 0;
        }
        showCard();
    }

    isMarkingReady = false;

    // Verifikasi hasil API di background (kembalikan kartu hanya jika gagal)
    try {
        const res = await requestPromise;
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            showToast(data.detail || 'Gagal menyimpan status Siap Tes', 'error');
            reviewCards.splice(Math.min(removedIndex, reviewCards.length), 0, removedCard);
            totalCards++;
            markedReadyCount = Math.max(0, markedReadyCount - 1);
            if (document.getElementById('review-complete').style.display === 'block') {
                document.getElementById('review-complete').style.display = 'none';
                document.getElementById('review-content').style.display = 'block';
                currentIndex = Math.min(removedIndex, totalCards - 1);
            }
            showCard();
        }
    } catch (err) {
        showToast('Koneksi gagal saat menyimpan status', 'error');
        reviewCards.splice(Math.min(removedIndex, reviewCards.length), 0, removedCard);
        totalCards++;
        markedReadyCount = Math.max(0, markedReadyCount - 1);
        if (document.getElementById('review-complete').style.display === 'block') {
            document.getElementById('review-complete').style.display = 'none';
            document.getElementById('review-content').style.display = 'block';
            currentIndex = Math.min(removedIndex, totalCards - 1);
        }
        showCard();
    }
}
