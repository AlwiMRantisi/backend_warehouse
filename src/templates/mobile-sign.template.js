export const renderMobileSignPage = (sessionId) => {
    const safeId = JSON.stringify(String(sessionId || ''));
    return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<title>Tanda Tangan Digital - Arxiva</title>
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; padding: 0; height: 100%; background: #09090b; color: #fafafa; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  .wrap { min-height: 100%; display: flex; flex-direction: column; padding: 20px; gap: 16px; }
  .hidden { display: none !important; }
  .center { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 18px; }
  .title { font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }
  .subtitle { font-size: 13px; color: #a1a1aa; line-height: 1.5; }
  .card { background: #18181b; border: 1px solid #27272a; border-radius: 16px; padding: 16px; }
  label { display: block; font-size: 12px; font-weight: 600; color: #a1a1aa; margin-bottom: 6px; }
  input { width: 100%; height: 44px; border-radius: 10px; border: 1px solid #3f3f46; background: #09090b; color: #fafafa; padding: 0 12px; font-size: 15px; outline: none; }
  input:focus { border-color: #10b981; }
  .canvas-box { position: relative; width: 100%; height: 220px; border-radius: 12px; background: #ffffff; overflow: hidden; border: 1px solid #3f3f46; }
  canvas { width: 100%; height: 100%; display: block; touch-action: none; }
  .hint { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #a1a1aa; font-size: 13px; pointer-events: none; }
  .actions { display: flex; gap: 10px; }
  button { flex: 1; height: 48px; border-radius: 12px; border: none; font-size: 14px; font-weight: 600; cursor: pointer; }
  .btn-primary { background: #10b981; color: #052e16; }
  .btn-primary:disabled { opacity: 0.5; }
  .btn-ghost { background: #27272a; color: #fafafa; }
  .error { color: #f87171; font-size: 13px; min-height: 18px; text-align: center; }
  .icon { width: 84px; height: 84px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 40px; }
  .icon-ok { background: rgba(16,185,129,.18); color: #10b981; }
  .icon-bad { background: rgba(244,63,94,.18); color: #f43f5e; }
  .spinner { width: 36px; height: 36px; border: 3px solid #27272a; border-top-color: #10b981; border-radius: 50%; animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
</head>
<body>
<div class="wrap">
  <div id="view-loading" class="center">
    <div class="spinner"></div>
    <p class="subtitle">Menyiapkan Kanvas Tanda Tangan...</p>
  </div>

  <div id="view-ready" class="hidden" style="display:flex;flex-direction:column;gap:16px;flex:1;">
    <div>
      <div class="title">Tanda Tangan Digital</div>
      <p class="subtitle" style="margin:6px 0 0;">Gurat tanda tangan Anda pada area di bawah ini.</p>
    </div>
    <div id="name-section" class="hidden">
      <label for="signer-name">Nama Penerima / PIC</label>
      <input id="signer-name" type="text" maxlength="120" placeholder="Masukkan nama lengkap" autocomplete="name" />
    </div>
    <div class="card" style="display:flex;flex-direction:column;gap:12px;">
      <div id="canvas-box" class="canvas-box">
        <canvas id="sig-canvas"></canvas>
        <div id="canvas-hint" class="hint">Tanda tangan di sini</div>
      </div>
      <div class="actions">
        <button type="button" id="btn-clear" class="btn-ghost">Hapus</button>
        <button type="button" id="btn-submit" class="btn-primary" disabled>Kirim Tanda Tangan</button>
      </div>
    </div>
    <div id="form-error" class="error"></div>
  </div>

  <div id="view-success" class="center hidden">
    <div class="icon icon-ok">&#10003;</div>
    <div>
      <div class="title">Tanda Tangan Berhasil!</div>
      <p class="subtitle" style="margin:8px 0 0;">Tanda tangan digital telah terverifikasi dan terkirim. Anda dapat menutup halaman ini.</p>
    </div>
    <button type="button" class="btn-ghost" style="max-width:260px;" onclick="window.close()">Tutup Halaman</button>
  </div>

  <div id="view-error" class="center hidden">
    <div class="icon icon-bad">&#8635;</div>
    <div>
      <div class="title" id="error-title">Sesi Kedaluwarsa</div>
      <p class="subtitle" id="error-message" style="margin:8px 0 0;">Sesi tanda tangan ini sudah tidak berlaku. Silakan buat sesi baru dari aplikasi.</p>
    </div>
  </div>
</div>
<script>
(function () {
  var sessionId = ${safeId};
  var state = { requestId: null, drawing: false, hasInk: false };
  var canvas = document.getElementById('sig-canvas');
  var ctx = canvas.getContext('2d');
  var hint = document.getElementById('canvas-hint');
  var submitBtn = document.getElementById('btn-submit');
  var clearBtn = document.getElementById('btn-clear');
  var errorEl = document.getElementById('form-error');
  var nameSection = document.getElementById('name-section');
  var nameInput = document.getElementById('signer-name');

  function show(view) {
    ['loading', 'ready', 'success', 'error'].forEach(function (name) {
      document.getElementById('view-' + name).classList.toggle('hidden', name !== view);
    });
  }

  function showError(title, message) {
    document.getElementById('error-title').textContent = title;
    document.getElementById('error-message').textContent = message;
    show('error');
  }

  function setupCanvas() {
    var box = document.getElementById('canvas-box');
    var rect = box.getBoundingClientRect();
    var dpr = Math.max(window.devicePixelRatio || 1, 1);
    canvas.width = Math.max(Math.floor(rect.width * dpr), 1);
    canvas.height = Math.max(Math.floor(rect.height * dpr), 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#111827';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, rect.width, rect.height);
  }

  function pointerPos(evt) {
    var rect = canvas.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  }

  function startDraw(evt) {
    evt.preventDefault();
    state.drawing = true;
    var p = pointerPos(evt);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  }

  function moveDraw(evt) {
    if (!state.drawing) return;
    evt.preventDefault();
    var p = pointerPos(evt);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (!state.hasInk) {
      state.hasInk = true;
      hint.classList.add('hidden');
      submitBtn.disabled = false;
    }
  }

  function endDraw(evt) {
    if (!state.drawing) return;
    if (evt && evt.preventDefault) evt.preventDefault();
    state.drawing = false;
    ctx.closePath();
  }

  canvas.addEventListener('pointerdown', startDraw);
  canvas.addEventListener('pointermove', moveDraw);
  canvas.addEventListener('pointerup', endDraw);
  canvas.addEventListener('pointercancel', endDraw);
  canvas.addEventListener('pointerleave', endDraw);

  clearBtn.addEventListener('click', function () {
    var rect = canvas.getBoundingClientRect();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, rect.width, rect.height);
    state.hasInk = false;
    hint.classList.remove('hidden');
    submitBtn.disabled = true;
    errorEl.textContent = '';
  });

  function handleResponseError(error) {
    var response = error && error.response;
    var message = response && response.data && response.data.message;
    if (response && response.status === 400 && message === 'Session expired') {
      showError('Sesi Kedaluwarsa', 'Sesi tanda tangan ini sudah tidak berlaku. Silakan buat sesi baru dari aplikasi.');
      return;
    }
    if (response && response.data && response.data.message) {
      errorEl.textContent = message;
      return;
    }
    errorEl.textContent = 'Gagal memproses permintaan. Periksa koneksi internet Anda.';
  }

  submitBtn.addEventListener('click', function () {
    var signerName = nameInput.value.trim();
    if (state.requestId && !signerName) {
      errorEl.textContent = 'Silakan isi nama penerima / PIC terlebih dahulu.';
      return;
    }
    if (!state.hasInk) {
      errorEl.textContent = 'Silakan gurat tanda tangan Anda terlebih dahulu.';
      return;
    }

    errorEl.textContent = '';
    submitBtn.disabled = true;
    submitBtn.textContent = 'Mengirim...';

    var payload = { signatureUrl: canvas.toDataURL('image/png') };
    if (state.requestId) payload.signerName = signerName;

    fetch('/signature-session/' + encodeURIComponent(sessionId), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          return { ok: res.ok, status: res.status, data: data };
        });
      })
      .then(function (result) {
        if (result.ok) {
          show('success');
          return;
        }
        if (result.status === 400 && result.data && result.data.message === 'Session expired') {
          showError('Sesi Kedaluwarsa', 'Sesi tanda tangan ini sudah tidak berlaku. Silakan buat sesi baru dari aplikasi.');
          return;
        }
        errorEl.textContent = (result.data && result.data.message) || 'Gagal menyimpan tanda tangan.';
        submitBtn.disabled = false;
        submitBtn.textContent = 'Kirim Tanda Tangan';
      })
      .catch(function () {
        errorEl.textContent = 'Gagal menyimpan tanda tangan. Periksa koneksi internet Anda.';
        submitBtn.disabled = false;
        submitBtn.textContent = 'Kirim Tanda Tangan';
      });
  });

  function init() {
    fetch('/signature-session/' + encodeURIComponent(sessionId))
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          return { ok: res.ok, status: res.status, data: data };
        });
      })
      .then(function (result) {
        if (!result.ok) {
          var msg = result.data && result.data.message;
          if (result.status === 400 && msg === 'Session expired') {
            showError('Sesi Kedaluwarsa', 'Sesi tanda tangan ini sudah tidak berlaku. Silakan buat sesi baru dari aplikasi.');
          } else {
            showError('Sesi Tidak Ditemukan', msg || 'Gagal memuat sesi tanda tangan.');
          }
          return;
        }
        state.requestId = result.data.requestId || null;
        if (result.data.status === 'COMPLETED') {
          show('success');
          return;
        }
        if (state.requestId) {
          nameSection.classList.remove('hidden');
        }
        show('ready');
        setupCanvas();
      })
      .catch(function () {
        showError('Koneksi Gagal', 'Gagal memuat sesi tanda tangan. Periksa koneksi internet Anda.');
      });
  }

  window.addEventListener('resize', function () {
    if (!state.hasInk && !document.getElementById('view-ready').classList.contains('hidden')) {
      setupCanvas();
    }
  });

  init();
})();
</script>
</body>
</html>`;
};
