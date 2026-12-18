const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const getInitials = name => {
  const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
  return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : String(parts[0] || 'U').slice(0, 2).toUpperCase();
};
const formatDateId = (value, fallback = '-') => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : fallback;
};
const parseDateId = value => {
  const raw = String(value || '').trim();
  const digits = /^(\d{2})(\d{2})(\d{4})$/.exec(raw);
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw) || digits;
  if (!match) return value ? null : '';
  const day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > new Date(year, month, 0).getDate()) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
};
function formatDateInput(input) {
  const caret = input.selectionStart || input.value.length;
  const digitsBeforeCaret = input.value.slice(0, caret).replace(/\D/g, '').length;
  const digits = input.value.replace(/\D/g, '').slice(0, 8);
  let formatted = digits;
  if (digits.length > 4) formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  else if (digits.length > 2) formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
  input.value = formatted;
  const nextCaret = digitsBeforeCaret + (digitsBeforeCaret > 2 ? 1 : 0) + (digitsBeforeCaret > 4 ? 1 : 0);
  input.setSelectionRange(nextCaret, nextCaret);
}
document.addEventListener('input', event => {
  if (event.target.matches('[data-date-dmy]')) formatDateInput(event.target);
});

let T = localStorage.getItem('tk'), U = null, stream = null, foto = null, fotoSource = null, cameraFacing = 'user', leaveStream = null, leavePhoto = null, leaveFacing = 'user', loc = null, B = { bulan: '', tgl: '', mentor: '' };
let loginMode = 'peserta', boardTab = 'overview';
let pesertaSearch = '', pesertaPage = 1, pesertaPageSize = 10, registrationPages = { pending: 1, rejected: 1 }, registrationPageSize = 10, installPrompt = null, MENTORS = [], loginWaitTimer = null;
let dashboardPages = { today: 1, monthly: 1 }, dashboardPageSize = 10;
let registrationPollTimer = null, registrationFetchInFlight = false, registrationRefreshQueued = false, lastRegistrationSnapshot = null;
let lenisInstance = null, boardMotionContext = null, sopMotionContext = null, motionAnimate = window.Motion && window.Motion.animate;
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const LITE = !!window.__LITE; // mode ringan (auto dari index.html): tanpa library animasi & efek blur

const ICONS = {
  sun: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
  moon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  users: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  clock: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  fileText: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  download: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  camera: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  eye: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>'
};

function initVisualEffects(root = document) {
  if (prefersReducedMotion.matches || LITE) return;
  if (!lenisInstance && window.Lenis && window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    lenisInstance = new Lenis({ autoRaf: false, anchors: true, duration: 0.9, smoothWheel: true });
    lenisInstance.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(time => lenisInstance.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  if (window.gsap && window.ScrollTrigger) {
    const animateItems = () => {
      const items = root.querySelectorAll('.card, .stat, .sop-item');
      items.forEach((item, index) => gsap.from(item, {
        opacity: 0, y: 18, duration: 0.48, delay: Math.min(index * 0.035, 0.2), ease: 'power3.out',
        scrollTrigger: { trigger: item, start: 'top 94%', once: true }
      }));
      root.querySelectorAll('[data-count-target]').forEach(el => {
        const target = Number(el.dataset.countTarget || 0);
        if (!Number.isFinite(target) || target === 0) return;
        const state = { value: 0 };
        gsap.to(state, {
          value: target, duration: 0.65, ease: 'power2.out',
          onUpdate: () => { el.textContent = Math.round(state.value); }
        });
      });
    };
    if (root.id === 'board') { if (boardMotionContext) boardMotionContext.revert(); boardMotionContext = gsap.context(animateItems, root); }
    else if (root.id === 'sopPanel') { if (sopMotionContext) sopMotionContext.revert(); sopMotionContext = gsap.context(animateItems, root); }
    else animateItems();
    ScrollTrigger.refresh();
  }
}
function motionFeedback(element) {
  if (!prefersReducedMotion.matches && motionAnimate && element && !element.classList.contains('reveal-btn')) motionAnimate(element, { scale: [1, 1.03, 1] }, { duration: 0.28, ease: 'easeOut' });
}
document.addEventListener('pointerdown', event => {
  const control = event.target.closest('button, .btn, .ib, .board-tab, .filter-pill');
  if (control && !control.disabled) motionFeedback(control);
});

const loginClientId = (() => {
  let id = localStorage.getItem('presensi-login-client');
  if (!/^[a-f0-9]{32}$/i.test(id || '')) {
    const bytes = new Uint8Array(16); crypto.getRandomValues(bytes);
    id = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('presensi-login-client', id);
  }
  return id;
})();
const androidDevice = /android/i.test(navigator.userAgent);
const iosDevice = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const APK_DOWNLOAD_URL = 'https://github.com/rakawicaksono/presensisk/releases/latest/download/Presensi.apk';
const standaloneApp = () => navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
const savedTheme = localStorage.getItem('theme');
const applyThemeUI = theme => {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#070b14' : '#eef3ff');
  if ($('themeBtn')) {
    $('themeBtn').innerHTML = theme === 'dark' ? ICONS.sun : ICONS.moon;
    $('themeBtn').setAttribute('aria-label', theme === 'dark' ? 'Gunakan tema terang' : 'Gunakan tema gelap');
  }
};
applyThemeUI(savedTheme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
function toggleTheme() {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', theme);
  applyThemeUI(theme);
  motionFeedback($('themeBtn'));
}

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  if (androidDevice) return;
  installPrompt = e; $('installBtn').classList.remove('hide');
});
window.addEventListener('appinstalled', () => { installPrompt = null; $('installBtn').classList.add('hide'); toast('Presensi berhasil dipasang'); });
if (androidDevice) {
  $('installBtn').classList.remove('hide');
  $('installBtn').querySelector('span').textContent = 'Download APK';
  $('installBtn').title = 'Unduh aplikasi Presensi untuk Android';
} else if (iosDevice) {
  if (standaloneApp()) $('installBtn').classList.add('hide');
  else {
    $('installBtn').classList.remove('hide');
    $('installBtn').title = 'Petunjuk memasang Presensi di iPhone';
  }
}
function installApp() {
  if (androidDevice) {
    window.location.assign(APK_DOWNLOAD_URL);
    return;
  }
  if (iosDevice) {
    if (standaloneApp()) return toast('Presensi sudah terpasang di Layar Utama.');
    const safari = /safari/i.test(navigator.userAgent) && !/(crios|fxios|edgios|opios)/i.test(navigator.userAgent);
    $('mbox').innerHTML = `<h3 id="modalTitle">Pasang Presensi di iPhone</h3><p class="mut">${safari ? 'Ikuti langkah ini di Safari:' : 'Untuk memasang aplikasi web di iPhone, buka alamat ini menggunakan Safari:'}</p><ol class="install-steps"><li>Ketuk tombol <b>Bagikan</b> (ikon kotak dengan panah ke atas) di Safari.</li><li>Gulir menu, lalu pilih <b>Tambahkan ke Layar Utama</b>.</li><li>Ketuk <b>Tambah</b>. Ikon Presensi akan muncul di Layar Utama.</li></ol><div class="modal-actions"><button type="button" class="btn btn-primary" onclick="$('modal').classList.add('hide')">Mengerti</button></div>`;
    $('modal').classList.remove('hide');
    return;
  }
  if (installPrompt) {
    installPrompt.prompt(); installPrompt.userChoice.then(() => { installPrompt = null; $('installBtn').classList.add('hide'); });
    return;
  }
  toast('Buka menu browser, lalu pilih Instal aplikasi atau Tambahkan ke Layar Utama.');
}
let toastTimer = null;
const toast = t => {
  const e = $('toast');
  e.textContent = t;
  e.classList.add('s');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => e.classList.remove('s'), 2600);
};
const isNativeApp = () => {
  if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function') return window.Capacitor.isNativePlatform();
  return location.protocol === 'capacitor:' || location.protocol === 'ionic:' || (location.hostname === 'localhost' && !location.port);
};
const normalizeServerUrl = value => {
  const raw = String(value || '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
    return u.origin + u.pathname.replace(/\/+$/, '');
  } catch { return ''; }
};
const getApiBase = () => {
  if (!isNativeApp()) return '';
  const stored = normalizeServerUrl(localStorage.getItem('presensi_server_url'));
  if (stored) return stored;
  return normalizeServerUrl(window.PRESENSI_CONFIG && window.PRESENSI_CONFIG.serverUrl);
};
const apiEndpoint = params => (getApiBase() || '') + '/api.php?' + new URLSearchParams(params);
function openServerModal() {
  const current = getApiBase();
  $('mbox').innerHTML = `<h3 id="modalTitle">Alamat Server Presensi</h3><p class="mut" style="margin-bottom:14px">Masukkan URL HTTPS tempat backend PHP &amp; MySQL Presensi di-hosting.</p><form data-server-form><label class="field"><span>URL Server</span><input id="serverUrlInput" type="url" placeholder="https://presensi.domainkamu.com" value="${esc(current)}" required></label><div class="modal-actions"><button type="button" class="btn l" data-close-modal>Batal</button><button type="submit" class="btn btn-primary">Simpan URL</button></div></form>`;
  $('modal').classList.remove('hide');
  $('serverUrlInput').focus();
}
function saveServerUrl(event) {
  event.preventDefault();
  const normalized = normalizeServerUrl($('serverUrlInput').value);
  if (!normalized) return toast('Masukkan URL server yang valid, misalnya https://domainkamu.com');
  localStorage.setItem('presensi_server_url', normalized);
  closeModal();
  toast('Alamat server disimpan');
  boot();
}

async function api(p, o = {}) {
  if (isNativeApp() && !getApiBase()) {
    openServerModal();
    throw new Error('Atur URL server hosting terlebih dahulu.');
  }
  const [route, query = ''] = p.replace(/^\//, '').split('?');
  const url = apiEndpoint({ route, ...(query ? Object.fromEntries(new URLSearchParams(query)) : {}) });
  const r = await fetch(url, { method: o.m || (o.b ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(T ? { Authorization: 'Bearer ' + T } : {}) }, body: o.b ? JSON.stringify(o.b) : undefined });
  if (r.status === 401 && T) { logout(true); throw new Error('Sesi habis, login lagi'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const error = new Error(j.error || 'Gagal'); error.status = r.status; error.passwordRequired = j.password_required === true; error.retryAfter = Number(j.retry_after) || 0; throw error; }
  return j;
}
const run = async f => { try { await f(); } catch (e) { toast(e.message); } };

const FMT_TIME = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const FMT_DATE = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const FMT_HOUR = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hourCycle: 'h23' });
function updateClocks() {
  if (document.hidden) return;
  const now = new Date();
  const timeStr = FMT_TIME.format(now);
  const heroClock = $('heroPreviewClock');
  if (heroClock) heroClock.textContent = timeStr;
  const clock = $('clk');
  if (!clock) return;
  clock.textContent = timeStr;
  $('dt').textContent = FMT_DATE.format(now);
  const hour = Number(FMT_HOUR.format(now));
  const greetingEl = $('pesGreeting');
  if (greetingEl) greetingEl.textContent = hour < 11 ? 'Selamat Pagi' : hour < 15 ? 'Selamat Siang' : hour < 18 ? 'Selamat Sore' : 'Selamat Malam';
  if (U && U.role === 'peserta') setBtns();
}
updateClocks();
setInterval(updateClocks, 1000);

/* ---- auth ---- */
function authTab(tab) {
  const login = tab === 'l';
  if ($('tl')) $('tl').classList.toggle('on', login);
  if ($('tr')) $('tr').classList.toggle('on', !login);
  $('fl').classList.toggle('hide', !login); $('fr').classList.toggle('hide', login);
  $('auth-title').textContent = login ? 'Selamat datang!' : 'Daftar peserta';
  $('auth-subtitle').textContent = login ? 'Masuk untuk melanjutkan aktivitasmu.' : 'Buat akun peserta untuk mulai presensi.';
  if (!login) loadMentors().catch(e => toast(e.message));
}
function loginRole(mode) {
  loginMode = mode;
  const needsPassword = mode !== 'peserta';
  [['peserta','loginPeserta'],['staff','loginStaff']].forEach(([role,id]) => {
    $(id).classList.toggle('active', mode === role);
    $(id).setAttribute('aria-pressed', String(mode === role));
  });
  $('loginPasswordField').classList.toggle('hide', !needsPassword);
  $('l_p').required = needsPassword;
  if (!needsPassword) $('l_p').value = '';
  $('loginHint').textContent = mode === 'peserta' ? 'Peserta masuk menggunakan username saja.' : 'Masukkan username dan password akun admin atau mentor.';
}
$('loginPeserta').addEventListener('click', () => loginRole('peserta'));
$('loginStaff').addEventListener('click', () => loginRole('staff'));
function waitLogin(seconds) {
  const button = $('loginSubmit'), end = Date.now() + seconds * 1000;
  if (loginWaitTimer) clearInterval(loginWaitTimer);
  button.disabled = true;
  const tick = () => {
    const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    if (!remaining) { clearInterval(loginWaitTimer); loginWaitTimer = null; button.disabled = false; button.innerHTML = 'Masuk <span>→</span>'; return; }
    const minutes = String(Math.floor(remaining / 60)).padStart(2, '0'), secs = String(remaining % 60).padStart(2, '0');
    button.textContent = `Tunggu ${minutes}:${secs}`;
  };
  tick(); loginWaitTimer = setInterval(tick, 1000);
}
function togglePassword(id, button) {
  const input = $(id), visible = input.type === 'password';
  input.type = visible ? 'text' : 'password';
  button.innerHTML = visible ? ICONS.eyeOff : ICONS.eye;
  button.setAttribute('aria-pressed', String(visible));
  button.setAttribute('aria-label', visible ? 'Sembunyikan password' : 'Tampilkan password');
}
const passwordToggleBtn = id => `<button type="button" class="reveal-btn" onclick="togglePassword('${id}',this)" aria-label="Tampilkan password" aria-pressed="false">${ICONS.eye}</button>`;
async function loadMentors() {
  const mentors = await api('/mentors');
  $('r_m').innerHTML = mentors.map(m => `<option value="${m.id}">${esc(m.nama)}</option>`).join('');
  $('r_note').classList.toggle('hide', mentors.length > 0);
  $('r_m').disabled = mentors.length === 0;
}
const doLogin = () => run(async () => {
  if (!$('l_u').value.trim()) return toast('Masukkan username');
  if (loginMode !== 'peserta' && !$('l_p').value) return toast('Masukkan password admin atau mentor');
  try {
    const r = await api('/login', { b: { username: $('l_u').value, password: $('l_p').value, role: loginMode, client_id: loginClientId } });
    T = r.token; localStorage.setItem('tk', T); boot();
  } catch (e) {
    if (e.retryAfter) { waitLogin(Math.min(e.retryAfter, 60)); $('loginHint').textContent = 'Login dikunci selama 1 menit setelah 3 percobaan salah.'; toast(e.message); return; }
    if (e.passwordRequired) {
      $('loginPasswordField').classList.remove('hide'); $('l_p').required = true; $('l_p').focus();
      $('loginHint').textContent = 'Akun ini memerlukan password.';
      toast('Masukkan password'); return;
    }
    throw e;
  }
});
const doReg = () => run(async () => {
  const nama = $('r_nama').value.trim(), username = $('r_u').value.trim(), instansi = $('r_instansi').value.trim();
  const tanggal_mulai = parseDateId($('r_mulai').value), tanggal_selesai = parseDateId($('r_selesai').value);
  if (!nama || !username || !instansi || !tanggal_mulai) return toast('Lengkapi nama, username, instansi, dan tanggal mulai dengan format DD/MM/YYYY.');
  if (tanggal_selesai === null) return toast('Tanggal selesai harus memakai format DD/MM/YYYY.');
  if (!$('r_m').value) return toast('Belum ada mentor. Minta admin menambahkan mentor dulu.');
  await api('/register', { b: { role: 'peserta', nama, username, status: $('r_status').value, instansi, mentor_id: Number($('r_m').value), tanggal_mulai, tanggal_selesai } });
  $('l_u').value = username; $('l_p').value = ''; loginRole('peserta'); authTab('l');
  toast('Pendaftaran terkirim. Tunggu persetujuan admin sebelum masuk.');
});
async function logout(silent = false) {
  const token = T;
  T = null; U = null; foto = null; fotoSource = null; loc = null; boardTab = 'overview';
  localStorage.removeItem('tk');
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  stopIzinCamera(); leavePhoto = null;
  if (registrationPollTimer) { clearInterval(registrationPollTimer); registrationPollTimer = null; }
  $('topbar').classList.remove('authenticated-header');
  $('who').classList.add('hide'); $('pes').classList.add('hide'); $('board').classList.add('hide');
  $('sopPanel').classList.add('hide');
  if (sopMotionContext) { sopMotionContext.revert(); sopMotionContext = null; }
  if (boardMotionContext) { boardMotionContext.revert(); boardMotionContext = null; }
  $('auth').classList.remove('hide'); $('modal').classList.add('hide');
  $('l_p').value = ''; $('l_p').type = 'password';
  const loginReveal = $('loginPasswordField')?.querySelector('.reveal-btn');
  if (loginReveal) { loginReveal.innerHTML = ICONS.eye; loginReveal.setAttribute('aria-pressed', 'false'); loginReveal.setAttribute('aria-label', 'Tampilkan password'); }
  $('loginSubmit').disabled = false; $('loginSubmit').innerHTML = 'Masuk <span>→</span>';
  if (loginWaitTimer) { clearInterval(loginWaitTimer); loginWaitTimer = null; }
  loginRole('peserta'); authTab('l');
  if (!token || silent) return;
  try {
    const response = await fetch(apiEndpoint({ route: 'logout' }), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: '{}',
      keepalive: true
    });
    if (!response.ok && response.status !== 401) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || `Server gagal menutup sesi (${response.status}).`);
    }
  } catch (e) {
    toast(`Kamu sudah keluar di perangkat ini, tetapi sesi server belum berhasil ditutup: ${e.message}`);
  }
}

async function boot() {
  if (isNativeApp()) {
    if ($('serverBtn')) $('serverBtn').classList.remove('hide');
    if ($('installBtn')) $('installBtn').classList.add('hide');
  }
  if (!T) { $('topbar').classList.remove('authenticated-header'); $('auth').classList.remove('hide'); initVisualEffects($('auth')); return; }
  try { U = await api('/me'); } catch (e) {
    await logout(true);
    if (e.message) toast(e.message);
    return;
  }
  $('topbar').classList.add('authenticated-header');
  $('auth').classList.add('hide'); $('who').classList.remove('hide');
  if ($('whoAvatar')) $('whoAvatar').textContent = getInitials(U.nama);
  $('whoName').textContent = U.nama + ' (' + U.role + ')';
  if (U.role === 'peserta') {
    $('pes').classList.remove('hide');
    renderFilterPills();
    renderPes();
    checkLocation(true);
    openCam();
    initVisualEffects($('pes'));
  } else {
    $('board').classList.remove('hide');
    renderBoard();
    startRegistrationPolling();
  }
  $('sopPanel').classList.remove('hide'); renderSop();
}

/* ---- peserta ---- */
function computePeriodProgress(startStr, endStr, todayStr) {
  if (!startStr || !endStr) return null;
  const start = new Date(startStr + 'T00:00:00'), end = new Date(endStr + 'T00:00:00');
  const today = new Date((todayStr || new Date().toISOString().slice(0, 10)) + 'T00:00:00');
  const total = Math.max(1, Math.round((end - start) / 86400000));
  const elapsed = Math.min(total, Math.max(0, Math.round((today - start) / 86400000)));
  const pct = Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)));
  const remaining = Math.max(0, Math.round((end - today) / 86400000));
  return { pct, remaining };
}

function renderFilterPills() {
  const host = $('filterPills'), select = $('photoEffect');
  if (!host || !select) return;
  const current = select.value || 'normal';
  host.innerHTML = Array.from(select.options).map(opt =>
    `<button type="button" class="filter-pill ${opt.value === current ? 'active' : ''}" data-filter-pill="${esc(opt.value)}">${esc(opt.textContent)}</button>`
  ).join('');
  host.querySelectorAll('[data-filter-pill]').forEach(btn => btn.addEventListener('click', () => {
    select.value = btn.dataset.filterPill;
    applyCameraEffect();
    renderFilterPills();
  }));
}

function renderPesStepper() {
  const stepper = $('pesStepper');
  if (!stepper || !U) return;
  const r = U.today || {};
  const isLeave = r.status === 'izin' || r.status === 'sakit';
  const hasLoc = !!loc;
  const hasPhoto = !!foto;
  const checkedIn = !!r.masuk || isLeave;
  const checkedOut = !!r.pulang || isLeave;
  const steps = [
    { label: 'Lokasi', done: hasLoc, active: !hasLoc },
    { label: 'Foto', done: hasPhoto || checkedIn, active: hasLoc && !hasPhoto && !checkedIn },
    { label: 'Masuk', done: checkedIn, active: hasLoc && hasPhoto && !checkedIn },
    { label: 'Pulang', done: checkedOut, active: checkedIn && !checkedOut }
  ];
  stepper.innerHTML = steps.map((s, idx) =>
    `<div class="step-node ${s.done ? 'done' : s.active ? 'active' : ''}"><span class="step-dot">${s.done ? '✓' : idx + 1}</span><span>${s.label}</span></div>`
  ).join('');
}

function renderPes() {
  const r = U.today || {};
  const progress = computePeriodProgress(U.tanggal_mulai, U.tanggal_selesai, U.tgl);
  const progressHtml = progress
    ? `<div class="period-progress"><div class="period-progress-head"><span>Progres Periode ${esc(U.status || 'PKL/Magang')}</span><b>${progress.pct}%</b></div><div class="bar-track"><div class="bar-fill" style="width:${progress.pct}%"></div></div><div class="period-dates"><span>${formatDateId(U.tanggal_mulai)}</span><span>${progress.remaining > 0 ? `${progress.remaining} hari tersisa` : 'Periode selesai'} · ${formatDateId(U.tanggal_selesai)}</span></div></div>`
    : `<div class="period-progress"><div class="period-progress-head"><span>Periode ${esc(U.status || 'PKL/Magang')}</span><b>Aktif</b></div><div class="period-dates"><span>Mulai ${formatDateId(U.tanggal_mulai, 'Belum ditentukan')}</span><span>Selesai ${formatDateId(U.tanggal_selesai, 'masih berlangsung')}</span></div></div>`;

  $('me').innerHTML = `
    <div class="profile-head">
      <div class="profile-avatar" aria-hidden="true">${esc(getInitials(U.nama))}</div>
      <div class="profile-title">
        <b>${esc(U.nama)}</b>
        <div class="profile-badges">
          <span class="chip">${esc(U.status || 'PKL/Magang')}</span>
          ${U.instansi ? `<span class="chip">${esc(U.instansi)}</span>` : ''}
        </div>
      </div>
    </div>
    <div class="profile-meta">
      <div class="meta-tile"><small>Jam Kerja</small><b>${U.jam_masuk}–${U.jam_pulang}${U.jam_pulang === '18:00' ? ' (Jumat)' : ''}</b></div>
      <div class="meta-tile"><small>Mentor Pembimbing</small><b>${esc(U.mentor || '-')}</b></div>
    </div>
    ${progressHtml}
  `;

  let t = '<b>Status Hari Ini:</b> ', bannerTone = '';
  if (U.libur_atau_weekend) { t += `Libur${U.libur ? ': ' + esc(U.libur) : ' (akhir pekan)'}`; bannerTone = 'ok'; }
  else if (r.status === 'izin' || r.status === 'sakit') { t += `<b>${r.status.toUpperCase()}</b>`; bannerTone = 'warn'; }
  else if (!r.masuk) { t += `Belum absen masuk (batas ${U.jam_masuk})`; }
  else {
    t += `Masuk pukul <b>${r.masuk}</b>${r.status === 'telat' ? ' (terlambat)' : ''}${r.pulang ? ` · Pulang pukul <b>${r.pulang}</b>` : ` · Belum pulang (mulai ${U.jam_pulang})`}`;
    bannerTone = r.status === 'telat' ? 'warn' : 'ok';
  }
  if ((r.status === 'izin' || r.status === 'sakit') && !r.masuk && !U.libur_atau_weekend) t += '<br><small class="mut">Jika tetap hadir, kirim Absen Masuk untuk mengganti catatan ini menjadi kehadiran.</small>';
  $('stat').className = 'status-banner' + (bannerTone ? ' ' + bannerTone : '');
  $('stat').innerHTML = t;
  setBtns();
}

function setBtns() {
  const r = U.today || {}, off = U.libur_atau_weekend, hasLocation = !!loc;
  $('bin').disabled = !(foto && hasLocation && !r.masuk && !off);
  const nowJakarta = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  const checkoutTimeReached = nowJakarta >= U.jam_pulang;
  $('bout').classList.toggle('hide', !checkoutTimeReached);
  $('bout').disabled = !(foto && hasLocation && r.masuk && !r.pulang && !off && checkoutTimeReached);
  $('bsnap').disabled = !(hasLocation && (stream || fotoSource));
  $('bsnap').innerHTML = `${ICONS.camera} <span>${fotoSource ? 'Ambil ulang foto' : 'Ambil foto presensi'}</span>`;
  const badge = $('camBadge');
  if (badge) badge.innerHTML = `<span class="live-dot"></span> ${fotoSource ? 'PRATINJAU FOTO' : stream ? 'KAMERA LIVE' : 'KAMERA'}`;
  renderPesStepper();
}

async function checkLocation(quiet) {
  loc = null; setBtns();
  if ($('locBtn')) $('locBtn').disabled = true;
  $('locationStatus').className = 'location-panel checking';
  $('locTitle').textContent = 'Memeriksa lokasi perangkat...';
  $('locDetail').textContent = 'Pastikan GPS aktif dan izinkan akses lokasi.';
  try {
    if (!navigator.geolocation) throw new Error('Perangkat ini tidak mendukung lokasi.');
    const position = await getSharedLocationFix();
    const { latitude: lat, longitude: lng, accuracy } = position.coords;
    const result = await api('/location-check', { b: { lat, lng } });
    loc = { lat, lng, accuracy, within: result.within, distance: result.distance };
    $('locationStatus').className = 'location-panel ' + (loc.within ? 'inside' : 'outside');
    $('locTitle').textContent = loc.within ? 'Lokasi kantor terverifikasi' : 'Kamu berada di luar area kantor';
    const distanceText = formatDistance(result.distance);
    $('locDetail').textContent = `Jarak ${distanceText} · radius kantor ${result.radius} m · akurasi GPS ±${Math.round(accuracy)} m`;
    if (!loc.within && !quiet) toast(`Di luar radius kantor ${result.radius} meter`);
  } catch (e) {
    loc = null;
    $('locationStatus').className = 'location-panel outside';
    $('locTitle').textContent = 'Lokasi belum dapat diverifikasi';
    $('locDetail').textContent = e.code === 1 ? 'Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan browser.' : e.code === 3 ? 'Lokasi terlalu lama ditemukan. Coba lagi di area terbuka.' : e.message;
    if (!quiet) toast($('locDetail').textContent);
  } finally {
    if ($('locBtn')) $('locBtn').disabled = false;
    setBtns();
  }
}

async function getSharedLocationFix() {
  const key = 'presensi-location-fix-v1';
  const maxAge = 120000;
  try {
    const cached = JSON.parse(localStorage.getItem(key) || 'null');
    if (cached && Date.now() - cached.timestamp >= 0 && Date.now() - cached.timestamp < maxAge
      && Number.isFinite(cached.latitude) && Number.isFinite(cached.longitude) && Number.isFinite(cached.accuracy)) {
      return { coords: cached };
    }
  } catch (_) {}

  const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }));
  try {
    localStorage.setItem(key, JSON.stringify({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
      timestamp: Date.now()
    }));
  } catch (_) {}
  return position;
}

function formatDistance(distance) {
  return distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`;
}
async function openCam() {
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Kamera tidak tersedia');
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: cameraFacing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    $('vid').srcObject = stream; $('vid').style.transform = cameraFacing === 'user' ? 'scaleX(-1)' : 'none';
    $('vid').classList.remove('hide'); $('shot').classList.add('hide'); $('ph').classList.add('hide');
    applyCameraEffect(); setBtns();
  }
  catch (e) {
    stream = null; $('vid').classList.add('hide');
    if (fotoSource) $('shot').classList.remove('hide'); else $('ph').classList.remove('hide');
    $('fb').classList.remove('hide'); setBtns(); toast('Kamera tidak bisa diakses (butuh HTTPS atau localhost)');
  }
}
function switchCamera() {
  cameraFacing = cameraFacing === 'user' ? 'environment' : 'user';
  const span = $('flipCamera').querySelector('span');
  if (span) span.textContent = cameraFacing === 'user' ? 'Pakai kamera belakang' : 'Pakai kamera depan';
  if (stream) return openCam();
  openCam();
}
const PHOTO_FILTERS = {
  normal: 'none',
  fresh: 'brightness(1.07) contrast(1.02) saturate(1.12)',
  glow: 'brightness(1.12) contrast(.94) saturate(1.2)',
  warm: 'sepia(.22) saturate(1.18) brightness(1.03)',
  cool: 'saturate(1.12) hue-rotate(12deg) contrast(1.03)',
  vintage: 'sepia(.34) contrast(.92) saturate(.86)',
  drama: 'contrast(1.16) saturate(1.18) brightness(.98)',
  mono: 'grayscale(1) contrast(1.06)'
};
function applyCameraEffect() {
  const filter = PHOTO_FILTERS[$('photoEffect').value] || 'none';
  $('vid').style.filter = filter;
  renderFilterPills();
  if (!fotoSource) return;
  const c = makeAttendancePhoto(fotoSource, filter);
  foto = c.toDataURL('image/jpeg', .6); $('shot').src = foto; $('shot').style.filter = 'none';
}
function stamp(x, w, h) {
  const d = new Date(), scale = Math.min(1.5, Math.max(.75, w / 400));
  const margin = Math.round(8 * scale), lineHeight = Math.round(17 * scale), bar = Math.round(88 * scale);
  const dateStamp = d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric' });
  const timeStamp = d.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const locationStamp = loc
    ? `${loc.within ? 'Lokasi kantor' : 'Di luar area kantor'} · ${formatDistance(loc.distance)}`
    : 'Lokasi belum diverifikasi';
  const coordinateStamp = loc
    ? `Koordinat: ${loc.lat.toFixed(6)}, ${loc.lng.toFixed(6)} · akurasi ±${Math.round(loc.accuracy)} m`
    : 'Koordinat: belum tersedia';
  const lines = [
    { text: `${dateStamp} · ${timeStamp}`, size: 14, bold: true },
    { text: U.nama, size: 13, bold: true },
    { text: locationStamp, size: 12, bold: false },
    { text: coordinateStamp, size: 11, bold: false }
  ];
  x.fillStyle = 'rgba(0,0,0,.68)'; x.fillRect(0, h - bar, w, bar); x.fillStyle = '#fff';
  lines.forEach((line, index) => {
    x.font = `${line.bold ? 'bold ' : ''}${Math.round(line.size * scale)}px sans-serif`;
    x.fillText(line.text, margin, h - bar + Math.round(20 * scale) + index * lineHeight, w - margin * 2);
  });
}
function capturePhotoSource(source, width, height, mirror) {
  const scale = Math.min(1, 1000 / Math.max(width, height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(width * scale)); c.height = Math.max(1, Math.round(height * scale));
  const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); }
  x.drawImage(source, 0, 0, c.width, c.height);
  if (mirror) x.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}
function makeAttendancePhoto(source, filter) {
  const c = document.createElement('canvas'); c.width = source.width; c.height = source.height;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.filter = filter;
  x.drawImage(source, 0, 0, c.width, c.height); x.filter = 'none';
  stamp(x, c.width, c.height);
  return c;
}
function snap() {
  if (!loc) return toast('Verifikasi lokasi perangkat sebelum mengambil foto');
  if (!stream) return openCam();
  const video = $('vid'), width = video.videoWidth || 640, height = video.videoHeight || 480;
  setFoto(capturePhotoSource(video, width, height, cameraFacing === 'user'));
}
function fromFile(i) {
  if (!loc) return toast('Verifikasi lokasi perangkat sebelum memilih foto');
  const f = i.files[0]; if (!f) return;
  const im = new Image(), url = URL.createObjectURL(f);
  im.onload = () => { setFoto(capturePhotoSource(im, im.naturalWidth || im.width, im.naturalHeight || im.height, false)); URL.revokeObjectURL(url); };
  im.onerror = () => { URL.revokeObjectURL(url); toast('Foto tidak bisa dibuka. Pilih file gambar lain.'); };
  im.src = url;
}
function setFoto(source) { fotoSource = source; applyCameraEffect(); $('shot').classList.remove('hide'); $('vid').classList.add('hide'); $('ph').classList.add('hide'); setBtns(); }
const absen = tipe => run(async () => {
  if (tipe === 'masuk' || tipe === 'pulang') {
    await checkLocation(true);
    if (!loc) return toast('Aktifkan izin lokasi untuk mencatat posisi presensi');
    if (fotoSource) applyCameraEffect();
  }
  const body = { tipe, foto };
  if (loc) { body.lat = loc.lat; body.lng = loc.lng; }
  await api('/absen', { b: body }); foto = null; fotoSource = null; $('shot').classList.add('hide'); $('ph').classList.remove('hide');
  const action = tipe === 'masuk' ? 'masuk' : 'pulang';
  toast(loc && !loc.within ? `Absen ${action} tercatat di luar area kantor` : `Absen ${action} berhasil ✓`); U = await api('/me'); renderPes();
});
function closeModal() { stopIzinCamera(); leavePhoto = null; $('modal').classList.add('hide'); }
function izin(tipe) {
  if (!['izin','sakit'].includes(tipe)) return;
  stopIzinCamera(); leavePhoto = null; leaveFacing = 'user';
  const label = tipe === 'izin' ? 'Izin' : 'Sakit';
  $('mbox').innerHTML = `<h3 id="modalTitle">Ajukan ${label}</h3><form data-izin-form="${tipe}"><label class="field"><span>Keterangan</span><textarea id="izinKeterangan" rows="4" maxlength="200" placeholder="Tulis alasan ${label.toLowerCase()} (opsional)"></textarea></label><div class="leave-camera"><b>Ambil foto bukti</b><div class="leave-camera-preview"><video id="izinVideo" autoplay playsinline muted class="hide"></video><img id="izinCameraShot" class="hide" alt="Foto bukti ${label.toLowerCase()}"><span id="izinCameraHint">Mengaktifkan kamera...</span></div><div class="leave-camera-controls"><button class="btn l" id="izinCaptureButton" type="button" onclick="captureIzinPhoto()" disabled>Ambil foto</button><button class="btn l" id="izinFlipButton" type="button" onclick="switchIzinCamera()">Pakai kamera depan</button></div></div><label class="field"><span>Atau lampirkan foto/PDF <small>Wajib salah satu - maks. 5 MB</small></span><input id="izinLampiran" type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf" capture="environment"><span id="izinLampiranInfo" class="file-hint">Kamera akan dibuka otomatis; file juga bisa dipilih.</span></label><div class="modal-actions"><button type="button" class="btn l" data-close-modal>Batal</button><button type="submit" class="btn btn-primary">Kirim ${label}</button></div></form>`;
  $('modal').classList.remove('hide'); $('izinKeterangan').focus();
  openIzinCamera();
  $('izinLampiran').addEventListener('change', e => {
    const file = e.target.files[0];
    if (file) { stopIzinCamera(); leavePhoto = null; $('izinCameraShot').classList.add('hide'); $('izinCameraHint').classList.remove('hide'); $('izinCameraHint').textContent = 'File dipilih sebagai lampiran.'; }
    $('izinLampiranInfo').textContent = file ? `${file.name} - ${(file.size / 1024 / 1024).toFixed(2)} MB` : 'Ambil foto dengan kamera atau pilih file.';
  });
}
function stopIzinCamera() {
  if (leaveStream) leaveStream.getTracks().forEach(track => track.stop());
  leaveStream = null;
  const video = $('izinVideo');
  if (video) { video.pause(); video.srcObject = null; video.classList.add('hide'); }
  const captureButton = $('izinCaptureButton');
  if (captureButton) captureButton.disabled = true;
}
async function openIzinCamera() {
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Kamera tidak tersedia.');
    stopIzinCamera(); leavePhoto = null;
    const video = $('izinVideo');
    leaveStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: leaveFacing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    video.srcObject = leaveStream; video.classList.remove('hide'); $('izinCameraShot').classList.add('hide');
    $('izinCameraHint').classList.add('hide'); video.style.transform = leaveFacing === 'user' ? 'scaleX(-1)' : 'none';
    await video.play().catch(() => {});
    $('izinCaptureButton').disabled = false;
    $('izinFlipButton').textContent = leaveFacing === 'environment' ? 'Pakai kamera depan' : 'Pakai kamera belakang';
  } catch (e) {
    stopIzinCamera(); $('izinCameraHint').classList.remove('hide');
    $('izinCameraHint').textContent = e.name === 'NotAllowedError'
      ? 'Akses kamera aplikasi belum diizinkan. Aktifkan izin kamera di pengaturan aplikasi/browser.'
      : e.name === 'NotFoundError'
        ? 'Kamera tidak ditemukan. Pilih foto dari perangkat.'
        : 'Kamera tidak dapat dibuka. Pastikan izin kamera aplikasi aktif, atau pilih foto.';
  }
}
function switchIzinCamera() {
  leaveFacing = leaveFacing === 'environment' ? 'user' : 'environment';
  $('izinFlipButton').textContent = leaveFacing === 'environment' ? 'Pakai kamera belakang' : 'Pakai kamera depan';
  openIzinCamera();
}
async function captureIzinPhoto() {
  if (!leaveStream) return toast('Kamera belum siap. Coba lagi atau gunakan kamera HP.');
  $('izinCameraHint').classList.remove('hide');
  $('izinCameraHint').textContent = 'Memeriksa lokasi dan menyiapkan foto...';
  await checkLocation(true);
  const video = $('izinVideo'), width = video.videoWidth || 640, height = video.videoHeight || 480;
  const canvas = capturePhotoSource(video, width, height, leaveFacing === 'user');
  leavePhoto = makeAttendancePhoto(canvas, 'none').toDataURL('image/jpeg', .68);
  $('izinVideo').classList.add('hide'); $('izinCameraShot').src = leavePhoto; $('izinCameraShot').classList.remove('hide');
  $('izinCameraHint').classList.remove('hide'); $('izinCameraHint').textContent = 'Foto kamera siap dilampirkan.';
  $('izinCaptureButton').textContent = 'Ambil ulang';
  $('izinLampiran').value = ''; $('izinLampiranInfo').textContent = 'Foto dari kamera dipilih sebagai lampiran.';
}
function readFileData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('File tidak bisa dibaca. Coba pilih file lain.'));
    reader.readAsDataURL(file);
  });
}
const submitIzin = (event, tipe) => run(async () => {
  event.preventDefault();
  const file = $('izinLampiran').files[0];
  if (!file && !leavePhoto) return toast('Ambil foto atau pilih file lampiran terlebih dahulu.');
  if (file && file.size > 5 * 1024 * 1024) return toast('Ukuran lampiran maksimal 5 MB.');
  let lampiran = leavePhoto, lampiran_nama = leavePhoto ? `Foto_${tipe}_${new Date().toISOString().slice(0,10)}.jpg` : '';
  if (file) {
    lampiran = await readFileData(file);
    const ext = file.name.split('.').pop().toLowerCase();
    const mimeByExt = { jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp', pdf:'application/pdf' };
    const mime = ['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type) ? file.type : mimeByExt[ext];
    if (!mime) return toast('Pilih foto JPG, PNG, WebP atau file PDF.');
    lampiran = String(lampiran).replace(/^data:[^;]+;/, `data:${mime};`);
    lampiran_nama = file.name;
  }
  await api('/absen', { b: { tipe, ket: $('izinKeterangan').value.trim(), lampiran, lampiran_nama } });
  closeModal(); toast(`Pengajuan ${tipe} tercatat`); U = await api('/me'); renderPes();
});

/* ---- mentor / admin ---- */
const photoUrl = value => {
  const path = String(value || '').trim().split('/').filter(Boolean).join('/');
  if (!path.startsWith('uploads/') || !/^[A-Za-z0-9._-]+$/.test(path.slice(8))) return '';
  const base = getApiBase();
  return base ? `${base}/${path}` : new URL(path, new URL('.', window.location.href)).href;
};
const showFoto = (src, nama) => {
  const url = photoUrl(src);
  $('mbox').innerHTML = `<h3 id="modalTitle">Foto presensi</h3><img id="attendancePhotoPreview" alt="Foto presensi peserta"><p id="attendancePhotoError" class="mut hide">Foto tidak ditemukan di penyimpanan server.</p><p style="margin:12px 0"><b>${esc(nama)}</b></p><button class="btn l" style="width:100%" data-close-modal>Tutup</button>`;
  const image = $('attendancePhotoPreview');
  image.onerror = () => { image.classList.add('hide'); $('attendancePhotoError').classList.remove('hide'); };
  if (url) { image.src = url; image.decoding = 'async'; }
  else $('attendancePhotoError').classList.remove('hide');
  $('modal').classList.remove('hide');
};

function openChangePasswordModal() {
  const adm = U && U.role === 'admin';
  $('mbox').innerHTML = `<h3 id="modalTitle">Keamanan akun ${adm ? 'admin' : 'mentor'}</h3><p class="mut" style="margin-bottom:16px">Perbarui password akun secara berkala untuk menjaga keamanan data presensi.</p><form onsubmit="changeOwnPassword(event)"><label class="field"><span>Password saat ini</span><span class="password-wrap"><input id="ownCurrentPassword" type="password" autocomplete="current-password" required>${passwordToggleBtn('ownCurrentPassword')}</span></label><label class="field"><span>Password baru (minimal 6 karakter)</span><span class="password-wrap"><input id="ownNewPassword" type="password" autocomplete="new-password" minlength="6" maxlength="256" required>${passwordToggleBtn('ownNewPassword')}</span></label><div class="modal-actions"><button type="button" class="btn l" data-close-modal>Batal</button><button class="btn btn-primary" type="submit">Simpan password</button></div></form>`;
  $('modal').classList.remove('hide');
  $('ownCurrentPassword').focus();
}

function setBoardTab(tab) {
  boardTab = tab;
  document.querySelectorAll('[data-board-tab]').forEach(btn => {
    const active = btn.dataset.boardTab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('[data-board-panel]').forEach(panel => {
    const show = panel.dataset.boardPanel === tab;
    panel.classList.toggle('hide', !show);
    if (show && !prefersReducedMotion.matches && motionAnimate) {
      motionAnimate(panel, { opacity: [0, 1], y: [10, 0] }, { duration: 0.28, ease: 'easeOut' });
    }
  });
}

const getPaginationItems = (current, total) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, '...', total];
  if (current >= total - 3) return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
  return [1, '...', current - 1, current, current + 1, '...', total];
};
const renderPager = (current, total, attrsForPage) => {
  if (total <= 1) return '';
  const chevLeft = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>';
  const chevRight = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>';
  const items = getPaginationItems(current, total).map(item =>
    item === '...'
      ? '<span class="page-ellipsis" aria-hidden="true">•••</span>'
      : `<button type="button" class="page-btn ${item === current ? 'active' : ''}" ${attrsForPage(item)} ${item === current ? 'aria-current="page"' : ''} aria-label="Halaman ${item}">${item}</button>`
  ).join('');
  return `<nav class="page-nav" aria-label="Navigasi halaman"><button type="button" class="page-btn arrow" ${attrsForPage(Math.max(1, current - 1))} ${current <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">${chevLeft}</button>${items}<button type="button" class="page-btn arrow" ${attrsForPage(Math.min(total, current + 1))} ${current >= total ? 'disabled' : ''} aria-label="Halaman berikutnya">${chevRight}</button></nav>`;
};

async function renderBoard() {
  if (boardMotionContext) { boardMotionContext.revert(); boardMotionContext = null; }
  const q = new URLSearchParams({ bulan: B.bulan, tgl: B.tgl, mentor: B.mentor });
  let d;
  try { d = await api('/board?' + q); }
  catch (e) {
    $('board').innerHTML = `<div class="card"><h2>Dashboard belum bisa dimuat</h2><p class="mut">${esc(e.message || 'Terjadi gangguan koneksi.')}</p><button class="btn btn-primary" type="button" onclick="renderBoard()">Coba lagi</button></div>`;
    return;
  }
  B.bulan = d.bulan; B.tgl = d.tgl;
  const ps = d.peserta, adm = U.role === 'admin', cnt = f => ps.filter(f).length;
  if (!adm && boardTab === 'admin') boardTab = 'overview';
  MENTORS = d.mentors || [];
  const makePage = key => {
    const limit = dashboardPageSize === 0 ? Math.max(ps.length, 1) : dashboardPageSize;
    const total = Math.max(1, Math.ceil(ps.length / limit));
    dashboardPages[key] = Math.min(dashboardPages[key], total);
    const offset = (dashboardPages[key] - 1) * limit;
    return { items: ps.slice(offset, offset + limit), page: dashboardPages[key], total, from: ps.length ? offset + 1 : 0, to: Math.min(offset + limit, ps.length) };
  };
  const todayPage = makePage('today'), monthlyPage = makePage('monthly');
  const pageControls = (key, page) => `<div class="pagination dashboard-pagination"><small>Menampilkan ${page.from}–${page.to} dari ${ps.length} peserta</small><div class="pagination-controls"><label>Tampilkan <select data-dashboard-page-size="${key}"><option value="5" ${dashboardPageSize === 5 ? 'selected' : ''}>5</option><option value="10" ${dashboardPageSize === 10 ? 'selected' : ''}>10</option><option value="25" ${dashboardPageSize === 25 ? 'selected' : ''}>25</option><option value="50" ${dashboardPageSize === 50 ? 'selected' : ''}>50</option><option value="100" ${dashboardPageSize === 100 ? 'selected' : ''}>100</option><option value="0" ${dashboardPageSize === 0 ? 'selected' : ''}>Semua</option></select> per halaman</label>${renderPager(page.page, page.total, n => `data-dashboard-page="${key}" data-page="${n}"`)}</div></div>`;

  const totalPeserta = ps.length;
  const hadirTotal = cnt(p => p.hari && p.hari.masuk);
  const telatCount = cnt(p => p.hari && p.hari.status === 'telat');
  const onTimeCount = Math.max(0, hadirTotal - telatCount);
  const leaveCount = cnt(p => p.hari && (p.hari.status === 'izin' || p.hari.status === 'sakit'));
  const absentToday = Math.max(0, totalPeserta - hadirTotal - leaveCount);
  const pctOf = n => totalPeserta ? Math.round((n / totalPeserta) * 100) : 0;

  let h = `
    <div class="board-hero">
      <div class="board-hero-copy">
        <span class="eyebrow"><span class="live-dot"></span> ${adm ? 'ADMINISTRATOR PANEL' : 'MENTOR PANEL'}</span>
        <h2>Dashboard Monitoring Presensi</h2>
        <p class="mut">Periode rekap <b>${esc(d.bulan)}</b> · Tanggal aktif <b>${formatDateId(d.tgl, d.tgl)}</b>${d.libur ? ` · <span class="chip">Libur: ${esc(d.libur)}</span>` : ''}</p>
      </div>
      <div class="board-hero-actions">
        <button class="btn l" type="button" onclick="openChangePasswordModal()">${ICONS.lock} <span>Keamanan Akun</span></button>
        <button class="btn g" type="button" onclick="xls()">${ICONS.download} <span>Unduh Excel</span></button>
      </div>
    </div>
  `;

  const kpis = [
    { label: 'Total Peserta', val: totalPeserta, icon: ICONS.users, cls: '' },
    { label: 'Tepat Waktu', val: onTimeCount, icon: ICONS.check, cls: 'ok' },
    { label: 'Terlambat', val: telatCount, icon: ICONS.clock, cls: 'warn' },
    { label: 'Izin / Sakit', val: leaveCount, icon: ICONS.fileText, cls: 'info' }
  ];
  h += `<div class="stats">${kpis.map(k => `<div class="stat ${k.cls}"><span class="stat-icon">${k.icon}</span><div class="stat-body"><b data-count-target="${k.val}">${k.val}</b><small>${k.label}</small></div></div>`).join('')}</div>`;

  h += `
    <div class="card presence-overview-card">
      <div class="presence-overview-head">
        <h3>Komposisi Kehadiran Hari Ini</h3>
        <div class="presence-legend">
          <span><i class="legend-dot" style="background:var(--ok)"></i>Tepat Waktu (${onTimeCount})</span>
          <span><i class="legend-dot" style="background:var(--warn)"></i>Terlambat (${telatCount})</span>
          <span><i class="legend-dot" style="background:var(--info)"></i>Izin/Sakit (${leaveCount})</span>
          <span><i class="legend-dot" style="background:color-mix(in srgb,var(--mut) 45%,transparent)"></i>Belum Absen (${absentToday})</span>
        </div>
      </div>
      <div class="presence-stack" role="img" aria-label="Proporsi kehadiran hari ini">
        ${onTimeCount ? `<div class="presence-seg seg-hadir" style="width:${pctOf(onTimeCount)}%"></div>` : ''}
        ${telatCount ? `<div class="presence-seg seg-telat" style="width:${pctOf(telatCount)}%"></div>` : ''}
        ${leaveCount ? `<div class="presence-seg seg-izin" style="width:${pctOf(leaveCount)}%"></div>` : ''}
        ${absentToday || !totalPeserta ? `<div class="presence-seg seg-belum" style="width:${totalPeserta ? pctOf(absentToday) : 100}%"></div>` : ''}
      </div>
    </div>
  `;

  h += `
    <div class="board-tabs" role="tablist" aria-label="Bagian dashboard">
      <button type="button" role="tab" class="board-tab ${boardTab === 'overview' ? 'active' : ''}" data-board-tab="overview" aria-selected="${boardTab === 'overview'}">Presensi &amp; Rekap</button>
      <button type="button" role="tab" class="board-tab ${boardTab === 'approvals' ? 'active' : ''}" data-board-tab="approvals" aria-selected="${boardTab === 'approvals'}">Persetujuan <span id="pendingTabBadge" class="tab-badge hide">0</span></button>
      <button type="button" role="tab" class="board-tab ${boardTab === 'participants' ? 'active' : ''}" data-board-tab="participants" aria-selected="${boardTab === 'participants'}">Kelola Peserta (${ps.length})</button>
      ${adm ? `<button type="button" role="tab" class="board-tab ${boardTab === 'admin' ? 'active' : ''}" data-board-tab="admin" aria-selected="${boardTab === 'admin'}">Mentor &amp; Libur</button>` : ''}
    </div>
  `;

  const periodText = p => `${formatDateId(p.tanggal_mulai)} – ${formatDateId(p.tanggal_selesai, 'berjalan')}`;
  const attendanceMobile = todayPage.items.map(p => {
    const r = p.hari || {};
    const location = r.lok === 'office' ? 'Di kantor' : r.lok === 'outside' ? 'Di luar area kantor' : r.lok ? 'Belum diverifikasi' : '-';
    const photos = `${r.foto_masuk ? `<a class="ib" href="${esc(photoUrl(r.foto_masuk))}" target="_blank" rel="noopener">Foto masuk</a>` : ''}${r.foto_pulang ? ` <a class="ib" href="${esc(photoUrl(r.foto_pulang))}" target="_blank" rel="noopener">Foto pulang</a>` : ''}${r.lampiran ? ` <a class="ib attachment-link" href="${esc(photoUrl(r.lampiran))}" target="_blank" rel="noopener">Lampiran</a>` : ''}`;
    return `<article class="attendance-mobile-card"><div class="participant-mobile-title"><b>${esc(p.nama)}</b>${r.status ? `<span class="pill ${esc(r.status)}">${esc(r.status)}</span>` : '<span class="mut">Belum absen</span>'}</div><small class="mut">${esc(p.instansi || '-')} · ${adm ? `${esc(p.mentor || '-')} · ` : ''}Periode: ${periodText(p)}</small><dl><div><dt>Masuk hari ini</dt><dd>${esc(r.masuk || '-')}</dd></div><div><dt>Pulang hari ini</dt><dd>${esc(r.pulang || '-')}</dd></div><div><dt>Lokasi</dt><dd>${esc(location)}</dd></div>${r.ket ? `<div><dt>Keterangan</dt><dd>${esc(r.ket)}</dd></div>` : ''}</dl>${photos ? `<div class="participant-mobile-actions">${photos}</div>` : ''}</article>`;
  }).join('');

  const rateOf = p => {
    const total = p.stat.hadir + p.stat.izin + p.stat.sakit + p.stat.alpha;
    return total ? Math.round((p.stat.hadir / total) * 100) : 0;
  };
  const recapMobile = monthlyPage.items.map(p => `<article class="recap-mobile-card"><div class="participant-mobile-title"><b>${esc(p.nama)}</b><span class="chip">${esc(p.status || 'PKL/Magang')} · ${rateOf(p)}%</span></div><small class="mut">Periode: ${periodText(p)}</small><dl><div><dt>Hadir</dt><dd>${p.stat.hadir}</dd></div><div><dt>Telat</dt><dd>${p.stat.telat}</dd></div><div><dt>Izin</dt><dd>${p.stat.izin}</dd></div><div><dt>Sakit</dt><dd>${p.stat.sakit}</dd></div><div><dt>Alpha</dt><dd>${p.stat.alpha}</dd></div></dl></article>`).join('');

  h += `<div data-board-panel="overview" class="${boardTab === 'overview' ? '' : 'hide'}">`;
  h += `<div class="card"><div class="board-toolbar">${adm ? `<select aria-label="Filter mentor" onchange="B.mentor=this.value;renderBoard()"><option value="">Semua mentor</option>${d.mentors.map(m => `<option value="${m.id}" ${String(m.id) === String(B.mentor) ? 'selected' : ''}>${esc(m.nama)}</option>`).join('')}</select>` : '<div></div>'}<label class="month-filter"><span>Rekap bulanan</span><input type="month" value="${d.bulan}" onchange="B.bulan=this.value;B.tgl='';renderBoard()"></label></div>`;
  h += `<h3>Presensi hari ini · ${formatDateId(d.tgl, d.tgl)}${d.libur ? ` <span class="chip">Libur: ${esc(d.libur)}</span>` : ''}</h3><div class="sc attendance-table-wrap"><table><thead><tr><th>Nama</th>${adm ? '<th>Mentor</th>' : ''}<th>Masuk</th><th>Pulang</th><th class="attendance-status-heading">Status</th><th>Keterangan</th><th>Lokasi</th><th>Foto</th></tr></thead><tbody>`;
  todayPage.items.forEach(p => { const r = p.hari || {}, location = r.lok === 'office' ? 'Di kantor' : r.lok === 'outside' ? 'Di luar area kantor' : r.lok ? 'Belum diverifikasi' : '-'; h += `<tr><td><b>${esc(p.nama)}</b><br><small class="mut">${periodText(p)}</small></td>${adm ? `<td>${esc(p.mentor || '-')}</td>` : ''}<td>${r.masuk || '-'}</td><td>${r.pulang || '-'}</td><td class="attendance-status-cell">${r.status ? `<span class="pill ${esc(r.status)}">${esc(r.status)}</span>` : '<span class="mut">-</span>'}</td><td class="attendance-note-cell">${esc(r.ket || '-')}</td><td>${esc(location)}</td><td>${r.foto_masuk ? `<button class="ib" data-photo-src="${esc(r.foto_masuk)}" data-photo-name="${esc(p.nama)}">Masuk</button> ` : ''}${r.foto_pulang ? `<button class="ib" data-photo-src="${esc(r.foto_pulang)}" data-photo-name="${esc(p.nama)}">Pulang</button> ` : ''}${r.lampiran ? `<a class="ib attachment-link" href="${esc(photoUrl(r.lampiran))}" target="_blank" rel="noopener">Lampiran</a>` : ''}</td></tr>`; });
  h += `</tbody></table></div><div class="attendance-mobile-list">${attendanceMobile || '<p class="mut">Belum ada peserta.</p>'}</div>${pageControls('today', todayPage)}</div>`;

  h += `<div class="card"><h3>Rekap bulan ${esc(d.bulan)}</h3><div class="sc recap-table-wrap"><table><thead><tr><th>Nama</th><th>Hadir</th><th>Telat</th><th>Izin</th><th>Sakit</th><th>Alpha</th><th>Tingkat Hadir</th></tr></thead><tbody>${monthlyPage.items.map(p => { const rate = rateOf(p); return `<tr><td><b>${esc(p.nama)}</b><br><small class="mut">${periodText(p)}</small></td><td>${p.stat.hadir}</td><td>${p.stat.telat}</td><td>${p.stat.izin}</td><td>${p.stat.sakit}</td><td>${p.stat.alpha}</td><td><div class="mini-rate"><div class="bar-track"><div class="bar-fill ok" style="width:${rate}%"></div></div><span>${rate}%</span></div></td></tr>`; }).join('')}</tbody></table></div><div class="recap-mobile-list">${recapMobile || '<p class="mut">Belum ada peserta.</p>'}</div>${pageControls('monthly', monthlyPage)}<button class="btn g" style="margin-top:14px;width:100%" onclick="xls()">${ICONS.download} <span>Unduh Laporan Excel (.xlsx)</span></button><p class="mut" style="margin:10px 0 0;font-size:12px">Kolom tanggal melewati akhir pekan dan hari libur; tanggal cuti bersama tetap dihitung sebagai hari kerja.</p></div></div>`;

  h += `<div data-board-panel="approvals" class="${boardTab === 'approvals' ? '' : 'hide'}"><div id="registrationRequests"></div></div>`;
  h += `<div data-board-panel="participants" class="${boardTab === 'participants' ? '' : 'hide'}"><div id="managePeserta"></div></div>`;
  if (adm) h += `<div data-board-panel="admin" class="board-panel-grid ${boardTab === 'admin' ? '' : 'hide'}"><div id="manageMentors"></div><div id="holidayHost"></div></div>`;

  $('board').innerHTML = h;
  lastRegistrationSnapshot = null;
  renderRegistrationRequests();
  if (adm) renderAdminMentors(d.mentors);
  renderKelolaPeserta(ps);
  initVisualEffects($('board'));

  $('board').onchange = e => {
    const selector = e.target.closest('[data-dashboard-page-size]');
    if (!selector) return;
    dashboardPageSize = Number(selector.value); dashboardPages = { today: 1, monthly: 1 }; renderBoard();
  };
  $('board').onclick = e => {
    const tabBtn = e.target.closest('[data-board-tab]');
    const photoButton = e.target.closest('[data-photo-src]');
    const dashboardPageButton = e.target.closest('[data-dashboard-page]');
    const registrationPageButton = e.target.closest('[data-registration-page]');
    const registrationAction = e.target.closest('[data-registration-action]');
    const edit = e.target.closest('[data-edit-peserta]'), del = e.target.closest('[data-delete-peserta]');
    const editMentorButton = e.target.closest('[data-edit-mentor]'), delMentor = e.target.closest('[data-delete-mentor]');
    if (photoButton) showFoto(photoButton.dataset.photoSrc, photoButton.dataset.photoName);
    else if (tabBtn) setBoardTab(tabBtn.dataset.boardTab);
    else if (dashboardPageButton) {
      const key = dashboardPageButton.dataset.dashboardPage;
      dashboardPages[key] = Math.max(1, Number(dashboardPageButton.dataset.page || 1)); renderBoard();
    }
    else if (registrationPageButton) {
      const key = registrationPageButton.dataset.registrationPage;
      registrationPages[key] = Math.max(1, Number(registrationPageButton.dataset.page || 1)); lastRegistrationSnapshot = null; renderRegistrationRequests();
    }
    else if (registrationAction) processRegistration(Number(registrationAction.dataset.registrationId), registrationAction.dataset.registrationAction);
    else if (editMentorButton) editMentor(Number(editMentorButton.dataset.editMentor));
    else if (delMentor) confirmDeleteMentor(Number(delMentor.dataset.deleteMentor));
    else if (edit) editPeserta(Number(edit.dataset.editPeserta));
    else if (del) confirmDeletePeserta(Number(del.dataset.deletePeserta));
  };
  if (adm) renderLibur();
}

async function renderRegistrationRequests() {
  const host = $('registrationRequests');
  if (!host) return;
  if (registrationFetchInFlight) { registrationRefreshQueued = true; return; }
  registrationFetchInFlight = true;
  try {
    const rows = await api('/registrations');
    const pending = rows.filter(r => Number(r.approval_status) === 0);
    const badge = $('pendingTabBadge');
    if (badge) {
      badge.textContent = pending.length;
      badge.classList.toggle('hide', pending.length === 0);
    }
    const snapshot = JSON.stringify(rows);
    if (snapshot === lastRegistrationSnapshot && host.innerHTML) return;
    lastRegistrationSnapshot = snapshot;
    const isAdmin = U.role === 'admin';
    const rejected = isAdmin ? rows.filter(r => Number(r.approval_status) === 2) : [];
    const buttons = r => Number(r.approval_status) === 0
      ? `<button type="button" class="ib" data-registration-id="${r.id}" data-registration-action="approve">Setujui</button> <button type="button" class="ib danger-action" data-registration-id="${r.id}" data-registration-action="reject">Tolak</button>`
      : `<button type="button" class="ib" data-registration-id="${r.id}" data-registration-action="approve">Setujui</button> <button type="button" class="ib danger-action" data-registration-id="${r.id}" data-registration-action="delete">Hapus</button>`;
    const entry = r => `<tr><td><b>${esc(r.nama)}</b><br><small class="mut">@${esc(r.username)}</small></td><td>${esc(r.status)}<br><small class="mut">${esc(r.instansi)}</small></td>${isAdmin ? `<td>${esc(r.mentor || 'Belum ditentukan')}</td>` : ''}<td>${formatDateId(r.tanggal_mulai)}<br>${formatDateId(r.tanggal_selesai, 'Belum ditentukan')}</td><td>${formatDateId(r.created)}</td><td>${buttons(r)}</td></tr>`;
    const card = r => `<article class="registration-mobile-card"><div class="participant-mobile-title"><b>${esc(r.nama)}</b><span class="chip">${esc(r.status)}</span></div><small class="mut">@${esc(r.username)} · ${esc(r.instansi)}</small><dl>${isAdmin ? `<div><dt>Mentor pembimbing</dt><dd>${esc(r.mentor || 'Belum ditentukan')}</dd></div>` : ''}<div><dt>Tanggal masuk PKL / Magang</dt><dd>${formatDateId(r.tanggal_mulai)}</dd></div><div><dt>Rencana tanggal keluar</dt><dd>${formatDateId(r.tanggal_selesai, 'Belum ditentukan')}</dd></div><div><dt>Tanggal daftar</dt><dd>${formatDateId(r.created)}</dd></div></dl><div class="participant-mobile-actions">${buttons(r)}</div></article>`;
    const group = (items, title, key) => {
      if (!items.length) return '';
      const limit = registrationPageSize === 0 ? Math.max(items.length, 1) : registrationPageSize;
      const total = Math.max(1, Math.ceil(items.length / limit));
      registrationPages[key] = Math.min(registrationPages[key], total);
      const offset = (registrationPages[key] - 1) * limit, visible = items.slice(offset, offset + limit);
      const from = items.length ? offset + 1 : 0, to = Math.min(offset + limit, items.length);
      const pages = items.length > limit ? `<div class="pagination registration-pagination"><small>Menampilkan ${from}–${to} dari ${items.length}</small><div class="pagination-controls">${renderPager(registrationPages[key], total, n => `data-registration-page="${key}" data-page="${n}"`)}</div></div>` : `<small class="mut registration-count">Menampilkan ${from}–${to} dari ${items.length}</small>`;
      return `<h4>${title} (${items.length})</h4><div class="sc registration-table-wrap"><table class="registration-table"><thead><tr><th>Nama</th><th>Status / instansi</th>${isAdmin ? '<th>Mentor pembimbing</th>' : ''}<th>Periode PKL / magang</th><th>Terdaftar</th><th>Aksi</th></tr></thead><tbody>${visible.map(entry).join('')}</tbody></table></div><div class="registration-mobile-list">${visible.map(card).join('')}</div>${pages}`;
    };
    host.innerHTML = `<div class="card"><div class="registration-heading"><div><h3>Persetujuan pendaftaran</h3><p class="mut">Periksa tanggal masuk dan rencana keluar sebelum menyetujui peserta.</p></div><label>Tampilkan <select id="registrationPageSize"><option value="5" ${registrationPageSize === 5 ? 'selected' : ''}>5</option><option value="10" ${registrationPageSize === 10 ? 'selected' : ''}>10</option><option value="25" ${registrationPageSize === 25 ? 'selected' : ''}>25</option><option value="50" ${registrationPageSize === 50 ? 'selected' : ''}>50</option><option value="100" ${registrationPageSize === 100 ? 'selected' : ''}>100</option><option value="0" ${registrationPageSize === 0 ? 'selected' : ''}>Semua</option></select> per halaman</label></div>${pending.length ? group(pending, 'Menunggu persetujuan', 'pending') : '<p class="mut">Tidak ada pendaftaran yang menunggu.</p>'}${rejected.length ? `<details class="rejected-registrations"><summary>Pendaftaran ditolak (${rejected.length})</summary>${group(rejected, 'Pendaftaran ditolak', 'rejected')}</details>` : ''}</div>`;
    $('registrationPageSize').addEventListener('change', e => { registrationPageSize = Number(e.target.value); registrationPages = { pending: 1, rejected: 1 }; lastRegistrationSnapshot = null; renderRegistrationRequests(); });
  } catch (e) {
    host.innerHTML = `<div class="card"><h3>Daftar pendaftaran belum bisa dimuat</h3><p class="mut">${esc(e.message)}</p><button type="button" class="btn l" onclick="renderRegistrationRequests()">Coba lagi</button></div>`;
  } finally {
    registrationFetchInFlight = false;
    if (registrationRefreshQueued) {
      registrationRefreshQueued = false;
      setTimeout(renderRegistrationRequests, 0);
    }
  }
}
function startRegistrationPolling() {
  if (registrationPollTimer) clearInterval(registrationPollTimer);
  registrationPollTimer = setInterval(() => {
    if (document.hidden || !U || !['admin', 'mentor'].includes(U.role) || !$('registrationRequests')) return;
    renderRegistrationRequests();
  }, LITE ? 15000 : 5000);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && U && ['admin', 'mentor'].includes(U.role) && $('registrationRequests')) renderRegistrationRequests();
});
const processRegistration = (id, action) => run(async () => {
  await api('/registrations/' + id, { m: 'POST', b: { action } });
  if (action === 'approve') {
    toast('Akun peserta disetujui.');
    await renderBoard();
  } else {
    toast(action === 'reject' ? 'Pendaftaran ditolak.' : 'Akun pendaftar dihapus.');
    lastRegistrationSnapshot = null;
    await renderRegistrationRequests();
  }
});
function renderAdminMentors(mentors) {
  $('manageMentors').innerHTML = `<div class="card"><h3>Tambah akun mentor</h3><p class="mut">Mentor masuk dengan username dan password ini. Dashboardnya hanya menampilkan peserta bimbingannya.</p><form onsubmit="createMentor(event)">
    <label class="field"><span>Nama mentor</span><input id="mentorName" required maxlength="160" placeholder="Nama lengkap mentor"></label>
    <div class="field-grid"><label class="field"><span>Username login</span><input id="mentorUsername" required maxlength="80" autocapitalize="none" autocomplete="off" placeholder="Username"></label>
    <label class="field"><span>Password login</span><span class="password-wrap"><input id="mentorPassword" type="password" required minlength="6" maxlength="256" autocomplete="new-password" placeholder="Min. 6 karakter">${passwordToggleBtn('mentorPassword')}</span></label></div>
    <button class="btn btn-primary" type="submit">+ Tambah mentor</button>
  </form></div><div class="card"><h3>Kelola mentor (${mentors.length})</h3><div class="sc"><table><thead><tr><th>Nama</th><th>Username</th><th>Aksi</th></tr></thead><tbody>${mentors.map(m => `<tr><td><b>${esc(m.nama)}</b></td><td>@${esc(m.username || 'belum_ada')}</td><td><button type="button" class="ib" data-edit-mentor="${m.id}">Edit</button> <button type="button" class="ib danger-action" data-delete-mentor="${m.id}">Hapus</button></td></tr>`).join('')}</tbody></table></div>${mentors.length ? '' : '<p class="mut" style="margin-top:10px">Belum ada mentor.</p>'}</div>`;
}
const createMentor = event => run(async () => {
  event.preventDefault();
  await api('/mentors', { b: { nama: $('mentorName').value.trim(), username: $('mentorUsername').value.trim(), password: $('mentorPassword').value } });
  toast('Akun mentor ditambahkan');
  B.mentor = ''; await renderBoard();
});
async function editMentor(id) {
  const mentor = MENTORS.find(m => Number(m.id) === id);
  if (!mentor) return;
  $('mbox').innerHTML = `<h3 id="modalTitle">Edit akun mentor</h3><form data-edit-mentor-form="${id}"><label class="field"><span>Nama mentor</span><input id="editMentorName" value="${esc(mentor.nama)}" required maxlength="160" autofocus></label><label class="field"><span>Username login</span><input id="editMentorUsername" value="${esc(mentor.username || '')}" required maxlength="80" autocapitalize="none" autocomplete="off"></label><label class="field"><span>Password baru</span><span class="password-wrap"><input id="editMentorPassword" type="password" minlength="6" maxlength="256" autocomplete="new-password" placeholder="Kosongkan jika tidak diganti">${passwordToggleBtn('editMentorPassword')}</span></label><div class="modal-actions"><button type="button" class="btn l" data-close-modal>Batal</button><button type="submit" class="btn btn-primary">Simpan perubahan</button></div></form>`;
  $('modal').classList.remove('hide');
  $('editMentorName').focus();
}
const saveMentor = id => run(async () => {
  const nama = $('editMentorName').value.trim();
  const username = $('editMentorUsername').value.trim(), password = $('editMentorPassword').value;
  if (!nama || !username) return toast('Nama dan username mentor wajib diisi.');
  await api('/mentors/' + id, { m: 'PUT', b: { nama, username, password } });
  closeModal(); toast('Data mentor diperbarui'); await renderBoard();
});
function confirmDeleteMentor(id) {
  const mentor = MENTORS.find(m => Number(m.id) === id);
  if (!mentor) return;
  $('mbox').innerHTML = `<div class="confirm-icon danger-icon">!</div><h3 id="modalTitle">Hapus mentor?</h3><p class="confirm-copy">Data <b>${esc(mentor.nama)}</b> akan dihapus. Peserta yang dibimbing akan kehilangan penetapan mentor dan bisa dipindahkan nanti.</p><div class="modal-actions"><button type="button" class="btn l" data-close-modal>Batal</button><button type="button" class="btn btn-danger" data-confirm-delete-mentor="${id}">Hapus mentor</button></div>`;
  $('modal').classList.remove('hide'); $('mbox').querySelector('[data-close-modal]').focus();
}
const deleteMentor = id => run(async () => {
  await api('/mentors/' + id, { m: 'DELETE' }); closeModal(); B.mentor = ''; toast('Mentor dihapus'); await renderBoard();
});
function confirmDeletePeserta(id) {
  const peserta = document.querySelector(`[data-edit-peserta="${id}"]`);
  const nama = peserta ? peserta.closest('tr')?.querySelector('td')?.textContent || peserta.closest('article')?.querySelector('b')?.textContent : 'peserta ini';
  $('mbox').innerHTML = `<div class="confirm-icon danger-icon">!</div><h3 id="modalTitle">Hapus peserta?</h3><p class="confirm-copy">Akun <b>${esc(nama)}</b> dan seluruh riwayat presensinya akan dihapus permanen.</p><div class="modal-actions"><button type="button" class="btn l" data-close-modal>Batal</button><button type="button" class="btn btn-danger" data-confirm-delete-peserta="${id}">Hapus peserta</button></div>`;
  $('modal').classList.remove('hide'); $('mbox').querySelector('[data-close-modal]').focus();
}
function renderKelolaPeserta(peserta) {
  const query = pesertaSearch.trim().toLocaleLowerCase('id-ID');
  const hasil = peserta.filter(p => p.nama.toLocaleLowerCase('id-ID').includes(query));
  const pageLimit = pesertaPageSize === 0 ? Math.max(hasil.length, 1) : pesertaPageSize;
  const totalHalaman = Math.max(1, Math.ceil(hasil.length / pageLimit));
  pesertaPage = Math.min(pesertaPage, totalHalaman);
  const mulai = (pesertaPage - 1) * pageLimit, halaman = hasil.slice(mulai, mulai + pageLimit);
  const actions = p => `<button type="button" class="ib" data-edit-peserta="${p.id}">Edit</button>${U.role === 'admin' ? ` <button type="button" class="ib danger-action" data-delete-peserta="${p.id}">Hapus</button>` : ''}`;
  const rows = halaman.map(p => `<tr><td><b>${esc(p.nama)}</b><br><small class="mut">@${esc(p.username)}</small></td><td><span class="chip">${esc(p.status || '-')}</span></td><td>${esc(p.instansi || '-')}</td><td>${formatDateId(p.tanggal_mulai)}</td><td>${formatDateId(p.tanggal_selesai, 'Masih berjalan')}</td><td>${actions(p)}</td></tr>`).join('');
  const cards = halaman.map(p => `<article class="participant-mobile-card"><div class="participant-mobile-title"><b>${esc(p.nama)}</b><span class="chip">${esc(p.status || '-')}</span></div><dl><div><dt>Instansi</dt><dd>${esc(p.instansi || '-')}</dd></div><div><dt>Tanggal masuk PKL / Magang</dt><dd>${formatDateId(p.tanggal_mulai)}</dd></div><div><dt>Tanggal keluar PKL / Magang</dt><dd>${formatDateId(p.tanggal_selesai, 'Masih berjalan')}</dd></div></dl><div class="participant-mobile-actions">${actions(p)}</div></article>`).join('');
  const from = hasil.length ? mulai + 1 : 0, to = Math.min(mulai + pageLimit, hasil.length);
  $('managePeserta').innerHTML = `<div class="card"><div class="manage-heading"><h3>Kelola peserta (${hasil.length})</h3><label class="manage-search"><span class="hide">Cari nama peserta</span><input type="search" id="pesertaSearch" placeholder="Cari nama peserta..." value="${esc(pesertaSearch)}" autocomplete="off"></label></div><div class="sc participant-table-wrap"><table class="participant-table"><thead><tr><th>Nama</th><th>Status</th><th>Instansi</th><th>Tanggal masuk</th><th>Tanggal keluar</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table></div><div class="participant-mobile-list">${cards}</div>${hasil.length ? `<div class="pagination participant-pagination"><small>Menampilkan ${from}–${to} dari ${hasil.length} peserta</small><div class="pagination-controls"><label>Tampilkan <select id="pesertaPageSize"><option value="5" ${pesertaPageSize === 5 ? 'selected' : ''}>5</option><option value="10" ${pesertaPageSize === 10 ? 'selected' : ''}>10</option><option value="25" ${pesertaPageSize === 25 ? 'selected' : ''}>25</option><option value="50" ${pesertaPageSize === 50 ? 'selected' : ''}>50</option><option value="100" ${pesertaPageSize === 100 ? 'selected' : ''}>100</option><option value="0" ${pesertaPageSize === 0 ? 'selected' : ''}>Semua</option></select> per halaman</label>${renderPager(pesertaPage, totalHalaman, n => `data-peserta-page="${n}"`)}</div></div>` : '<p class="mut">Tidak ada peserta yang cocok dengan pencarian.</p>'}</div>`;
  $('pesertaSearch').addEventListener('input', e => {
    const posisiKursor = e.target.selectionStart;
    pesertaSearch = e.target.value; pesertaPage = 1; renderKelolaPeserta(peserta);
    const input = $('pesertaSearch'); input.focus(); input.setSelectionRange(posisiKursor, posisiKursor);
  });
  $('pesertaPageSize')?.addEventListener('change', e => { pesertaPageSize = Number(e.target.value); pesertaPage = 1; renderKelolaPeserta(peserta); });
  $('managePeserta').querySelectorAll('[data-peserta-page]').forEach(btn => btn.addEventListener('click', () => {
    pesertaPage = Math.max(1, Number(btn.dataset.pesertaPage || 1));
    renderKelolaPeserta(peserta);
  }));
}
const xls = () => run(async () => {
  const r = await fetch(apiEndpoint({ route: 'export', bulan: B.bulan, mentor: B.mentor }), { headers: { Authorization: 'Bearer ' + T } }); if (!r.ok) throw new Error('Gagal membuat Excel');
  const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = `Presensi_${B.bulan}.xlsx`; a.click();
});
async function renderLibur() {
  const host = $('holidayHost');
  if (!host) return;
  const el = document.createElement('div'); el.className = 'card'; el.id = 'holidayCard';
  try {
    const l = await api('/libur');
    el.innerHTML = `<div class="manage-heading"><h3>Hari libur nasional</h3><button class="btn btn-primary sm" type="button" onclick="addLibur()">+ Tambah libur</button></div><div style="display:flex;flex-wrap:wrap;gap:4px">${l.map(x => `<span class="chip">${formatDateId(x.tgl, x.tgl)} · ${esc(x.ket)} <a href="#" aria-label="Hapus ${esc(x.ket)}" onclick="delLibur('${x.tgl}');return false">✕</a></span>`).join('')}</div><p class="mut" style="margin:12px 0 0;font-size:12px">Bawaan: SKB 3 Menteri 2026. Tanggal berlabel “Cuti” tetap dihitung hari kerja.</p>`;
  } catch (e) {
    el.innerHTML = `<h3>Kalender libur belum bisa dimuat</h3><p class="mut">${esc(e.message)}</p><button class="btn l" type="button" onclick="renderLibur()">Coba lagi</button>`;
  }
  host.innerHTML = '';
  host.appendChild(el);
}
async function changeOwnPassword(event) {
  event.preventDefault();
  await run(async () => {
    const current_password = $('ownCurrentPassword').value, new_password = $('ownNewPassword').value;
    if (new_password.length < 6 || new_password.length > 256) return toast('Password baru harus 6 sampai 256 karakter.');
    await api('/change-password', { b: { current_password, new_password } });
    closeModal();
    toast('Password akun berhasil diganti.');
  });
}
async function renderSop() {
  const panel = $('sopPanel');
  if (!panel || panel.classList.contains('hide')) return;
  if (sopMotionContext) { sopMotionContext.revert(); sopMotionContext = null; }
  try {
    const entries = await api('/sop');
    const admin = U && U.role === 'admin';
    panel.innerHTML = `
      <div class="section-heading">
        <div class="section-heading-copy">
          <span class="eyebrow">PANDUAN KERJA</span>
          <h2>SOP Perusahaan</h2>
          <p class="mut">Standar operasional yang menjadi panduan kegiatan PKL dan magang.</p>
        </div>
        ${admin ? '<button class="btn btn-primary" type="button" onclick="editSop()">+ Tambah SOP</button>' : ''}
      </div>
      ${entries.length ? `<div class="sop-grid">${entries.map((item, idx) => `<article class="card sop-item"><div class="sop-title"><div class="sop-title-left"><span class="sop-num">${String(idx + 1).padStart(2, '0')}</span><h3>${esc(item.judul)}</h3></div>${admin ? `<div style="display:flex;gap:6px;flex-shrink:0"><button type="button" class="ib" data-edit-sop="${item.id}">Edit</button><button type="button" class="ib danger-action" data-delete-sop="${item.id}">Hapus</button></div>` : ''}</div><p>${esc(item.isi).replace(/\r?\n/g, '<br>')}</p><small class="mut">Diperbarui ${esc(item.diperbarui)}</small></article>`).join('')}</div>` : '<div class="card"><p class="mut">Belum ada SOP yang diterbitkan.</p></div>'}
    `;
    panel.querySelectorAll('[data-edit-sop]').forEach(button => button.addEventListener('click', () => editSop(Number(button.dataset.editSop), entries)));
    panel.querySelectorAll('[data-delete-sop]').forEach(button => button.addEventListener('click', () => confirmDeleteSop(Number(button.dataset.deleteSop))));
    initVisualEffects(panel);
  } catch (e) { panel.innerHTML = `<div class="card"><h3>SOP belum bisa dimuat</h3><p class="mut">${esc(e.message)}</p><button class="btn l" type="button" onclick="renderSop()">Coba lagi</button></div>`; }
}
function editSop(id = 0, entries = []) {
  const item = entries.find(entry => Number(entry.id) === id) || { judul: '', isi: '' };
  $('mbox').innerHTML = `<h3 id="modalTitle">${id ? 'Edit SOP' : 'Tambah SOP'}</h3><form data-sop-form="${id}"><label class="field"><span>Judul SOP</span><input id="sopTitle" maxlength="160" required value="${esc(item.judul)}"></label><label class="field"><span>Isi dan langkah kerja</span><textarea id="sopContent" rows="10" maxlength="50000" required>${esc(item.isi)}</textarea></label><div class="modal-actions"><button type="button" class="btn l" data-close-modal>Batal</button><button type="submit" class="btn btn-primary">Simpan SOP</button></div></form>`;
  $('modal').classList.remove('hide'); $('sopTitle').focus();
}
const saveSop = id => run(async () => {
  const body = { judul: $('sopTitle').value.trim(), isi: $('sopContent').value.trim() };
  await api(id ? `/sop/${id}` : '/sop', { m: id ? 'PUT' : 'POST', b: body });
  closeModal(); toast('SOP disimpan'); await renderSop();
});
function confirmDeleteSop(id) {
  $('mbox').innerHTML = `<div class="confirm-icon danger-icon">!</div><h3 id="modalTitle">Hapus SOP ini?</h3><p class="confirm-copy">Dokumen SOP ini akan dihapus dari panduan seluruh peserta dan mentor.</p><div class="modal-actions"><button type="button" class="btn l" data-close-modal>Batal</button><button type="button" class="btn btn-danger" data-confirm-delete-sop="${id}">Hapus SOP</button></div>`;
  $('modal').classList.remove('hide'); $('mbox').querySelector('[data-close-modal]').focus();
}
const deleteSop = id => run(async () => {
  await api(`/sop/${id}`, { m: 'DELETE' }); closeModal(); toast('SOP dihapus'); await renderSop();
});
function addLibur() {
  $('mbox').innerHTML = `<h3 id="modalTitle">Tambah hari libur</h3><form data-libur-form><label class="field"><span>Tanggal libur</span><input id="liburDate" type="date" required></label><label class="field"><span>Keterangan</span><input id="liburKet" maxlength="100" placeholder="Contoh: Libur Nasional / Cuti Bersama" required></label><div class="modal-actions"><button type="button" class="btn l" data-close-modal>Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div></form>`;
  $('modal').classList.remove('hide'); $('liburDate').focus();
}
const saveLibur = () => run(async () => {
  const tgl = $('liburDate').value, ket = $('liburKet').value.trim() || 'Libur';
  if (!tgl) return toast('Pilih tanggal libur.');
  await api('/libur', { b: { tgl, ket } });
  closeModal(); toast('Hari libur ditambahkan'); renderBoard();
});
const delLibur = t => run(async () => { await api('/libur/' + t, { m: 'DELETE' }); toast('Hari libur dihapus'); renderBoard(); });

async function editPeserta(id) {
  try {
    const p = await api('/peserta/' + id);
    const mentorSelect = U.role === 'admin' ? `<label class="field"><span>Mentor pembimbing</span><select id="editPesertaMentor"><option value="">Belum ditentukan</option>${MENTORS.map(m => `<option value="${m.id}" ${String(m.id) === String(p.mentor_id) ? 'selected' : ''}>${esc(m.nama)}</option>`).join('')}</select></label>` : '';
    $('mbox').innerHTML = `<h3 id="modalTitle">Edit peserta</h3><form data-edit-peserta-form="${id}"><label class="field"><span>Nama lengkap</span><input id="editNama" value="${esc(p.nama)}" required></label><div class="field-grid"><label class="field"><span>Username</span><input id="editUsername" value="${esc(p.username)}" required></label><label class="field"><span>Status</span><select id="editStatus"><option value="PKL" ${p.status === 'PKL' ? 'selected' : ''}>PKL</option><option value="Magang" ${p.status === 'Magang' ? 'selected' : ''}>Magang</option></select></label></div>${mentorSelect}<label class="field"><span>Instansi</span><input id="editInstansi" value="${esc(p.instansi)}" required></label><div class="field-grid"><label class="field"><span>Tanggal masuk</span><input id="editMulai" data-date-dmy type="text" inputmode="numeric" placeholder="DD/MM/YYYY" pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}" maxlength="10" value="${formatDateId(p.tanggal_mulai, '')}" required></label><label class="field"><span>Tanggal keluar (opsional)</span><input id="editSelesai" data-date-dmy type="text" inputmode="numeric" placeholder="DD/MM/YYYY" pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}" maxlength="10" value="${formatDateId(p.tanggal_selesai, '')}"></label></div><div class="modal-actions"><button type="button" class="btn l" data-close-modal>Batal</button><button type="submit" class="btn btn-primary">Simpan perubahan</button></div></form>`;
    $('modal').classList.remove('hide'); $('editNama').focus();
  } catch (e) { toast(e.message); }
}
const savePeserta = id => run(async () => {
  const tanggal_mulai = parseDateId($('editMulai').value), tanggal_selesai = parseDateId($('editSelesai').value);
  if (!tanggal_mulai) return toast('Tanggal masuk wajib memakai format DD/MM/YYYY.');
  if (tanggal_selesai === null) return toast('Tanggal keluar harus memakai format DD/MM/YYYY.');
  const body = { nama: $('editNama').value, username: $('editUsername').value, status: $('editStatus').value, instansi: $('editInstansi').value, tanggal_mulai, tanggal_selesai };
  if (U.role === 'admin') body.mentor_id = $('editPesertaMentor').value;
  await api('/peserta/' + id, { m: 'PUT', b: body }); closeModal(); toast('Data peserta diperbarui'); renderBoard();
});
const deletePeserta = id => run(async () => { await api('/peserta/' + id, { m: 'DELETE' }); closeModal(); toast('Peserta dihapus'); renderBoard(); });

$('modal').addEventListener('click', e => { if (e.target === $('modal')) closeModal(); });
$('mbox').addEventListener('click', e => {
  const close = e.target.closest('[data-close-modal]');
  const deleteMentorButton = e.target.closest('[data-confirm-delete-mentor]');
  const deletePesertaButton = e.target.closest('[data-confirm-delete-peserta]');
  const deleteSopButton = e.target.closest('[data-confirm-delete-sop]');
  if (close) closeModal();
  else if (deleteMentorButton) deleteMentor(Number(deleteMentorButton.dataset.confirmDeleteMentor));
  else if (deletePesertaButton) deletePeserta(Number(deletePesertaButton.dataset.confirmDeletePeserta));
  else if (deleteSopButton) deleteSop(Number(deleteSopButton.dataset.confirmDeleteSop));
});
$('mbox').addEventListener('submit', e => {
  const mentorForm = e.target.closest('[data-edit-mentor-form]');
  const pesertaForm = e.target.closest('[data-edit-peserta-form]');
  const sopForm = e.target.closest('[data-sop-form]');
  const izinForm = e.target.closest('[data-izin-form]');
  const liburForm = e.target.closest('[data-libur-form]');
  const serverForm = e.target.closest('[data-server-form]');
  if (mentorForm) { e.preventDefault(); saveMentor(Number(mentorForm.dataset.editMentorForm)); }
  else if (pesertaForm) { e.preventDefault(); savePeserta(Number(pesertaForm.dataset.editPesertaForm)); }
  else if (sopForm) { e.preventDefault(); saveSop(Number(sopForm.dataset.sopForm)); }
  else if (izinForm) submitIzin(e, izinForm.dataset.izinForm);
  else if (liburForm) { e.preventDefault(); saveLibur(); }
  else if (serverForm) saveServerUrl(e);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').classList.contains('hide')) closeModal(); });
if ('serviceWorker' in navigator && !isNativeApp()) navigator.serviceWorker.register('/service-worker.js', { updateViaCache: 'none' }).then(registration => registration.update()).catch(() => {});
boot();
