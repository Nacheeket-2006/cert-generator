/* ============================================================
   CertForge — app.js
   All certificate generation logic, canvas editor, ZIP export
   ============================================================ */

'use strict';

/* ── State ── */
var origImg  = null;   // HTMLImageElement of the template
var names    = [];     // string[] — extracted from the DB column
var dbRows   = [];     // raw parsed rows
var prevIdx  = 0;      // which name to show in the editor preview

var tp = { x: 0.5, y: 0.62 };   // text position, normalised 0-1

var ts = {             // text style
  family : 'Georgia',
  size   : 36,
  color  : '#1a1a1a',
  bold   : false,
  italic : false,
  align  : 'left',
  shadow : 0
};

/* canvas editor state */
var ec      = null;    // the <canvas> element
var ectx    = null;    // 2d context
var edSetup = false;   // guard against double-registering events
var dragging  = false;
var dOff    = { x: 0, y: 0 };

/* ── Step navigation ── */
function goStep(n) {
  if (n === 2 && !origImg)         return;
  if (n >= 3 && names.length === 0) return;

  [1, 2, 3, 4].forEach(function(i) {
    document.getElementById('p'   + i).classList.toggle('active', i === n);
    var t = document.getElementById('tab' + i);
    t.classList.toggle('active', i === n);
    if (i < n) {
      t.classList.add('done');
      document.getElementById('n' + i).textContent = '✓';
    }
  });

  if (n === 3 && !edSetup) initEd();
  if (n === 4) updStats();
}

/* Wire tab clicks */
[1, 2, 3, 4].forEach(function(i) {
  document.getElementById('tab' + i).addEventListener('click', function() {
    goStep(i);
  });
});

/* ── Drag-and-drop helper ── */
function setupDrop(dzId, fiId, handler) {
  var dz = document.getElementById(dzId);
  var fi = document.getElementById(fiId);

  fi.addEventListener('change', function(e) {
    if (e.target.files[0]) handler(e.target.files[0]);
  });

  dz.addEventListener('dragover',  function(e) { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', function()  { dz.classList.remove('over'); });
  dz.addEventListener('drop',      function(e) {
    e.preventDefault();
    dz.classList.remove('over');
    if (e.dataTransfer.files[0]) handler(e.dataTransfer.files[0]);
  });
}

/* ── Step 1 — Certificate template ── */
setupDrop('dz1', 'fi1', loadCert);

function loadCert(file) {
  var fr = new FileReader();
  fr.onload = function(e) {
    var img = new Image();
    img.onload = function() {
      origImg = img;
      document.getElementById('cert-prev-img').src = e.target.result;
      document.getElementById('cert-info').textContent =
        file.name + '  (' + img.naturalWidth + ' × ' + img.naturalHeight + ' px)';
      document.getElementById('cert-preview-card').classList.remove('hidden');
    };
    img.src = e.target.result;
  };
  fr.readAsDataURL(file);
}

/* ── Step 2 — Database ── */
setupDrop('dz2', 'fi2', loadDB);

function loadDB(file) {
  var ext = file.name.split('.').pop().toLowerCase();

  if (ext === 'csv') {
    Papa.parse(file, {
      header         : true,
      skipEmptyLines : true,
      complete       : function(r) { procDB(r.data, r.meta.fields); }
    });
  } else {
    /* xlsx / xls */
    var fr = new FileReader();
    fr.onload = function(e) {
      var wb     = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      var ws     = wb.Sheets[wb.SheetNames[0]];
      var json   = XLSX.utils.sheet_to_json(ws);
      var fields = json.length ? Object.keys(json[0]) : [];
      procDB(json, fields);
    };
    fr.readAsArrayBuffer(file);
  }
}

function procDB(data, fields) {
  dbRows = data;

  var sel = document.getElementById('col-sel');
  sel.innerHTML = '<option value="">Choose column…</option>';
  fields.forEach(function(f) {
    var o = document.createElement('option');
    o.value = f; o.textContent = f;
    sel.appendChild(o);
  });

  /* auto-detect a likely name column */
  var auto = fields.find(function(f) {
    return /name|participant|recipient|student|attendee|person/i.test(f);
  });

  document.getElementById('col-card').classList.remove('hidden');

  if (auto) { sel.value = auto; pickCol(auto); }
}

function pickCol(col) {
  if (!col) return;

  names = dbRows
    .map(function(r) { return String(r[col] || ''); })
    .filter(function(n) { return n.trim(); });

  document.getElementById('name-cnt').textContent =
    names.length + ' name' + (names.length !== 1 ? 's' : '') + ' found';

  /* chip preview */
  var cb = document.getElementById('chip-box');
  cb.innerHTML = names.slice(0, 30).map(function(n) {
    return '<span class="chip">' + escHtml(n) + '</span>';
  }).join('') + (names.length > 30
    ? '<span class="chip">+' + (names.length - 30) + ' more</span>'
    : '');

  document.getElementById('names-preview').classList.remove('hidden');

  /* fill preview-name dropdown for the editor */
  var ps = document.getElementById('prev-sel');
  ps.innerHTML = names.slice(0, 100).map(function(n, i) {
    return '<option value="' + i + '">' + escHtml(n) + '</option>';
  }).join('');
}

/* ── Step 3 — Canvas editor ── */
function initEd() {
  ec   = document.getElementById('ec');
  ectx = ec.getContext('2d');
  if (!origImg) return;

  /* size the canvas to a comfortable display width */
  var MAX_W = 660;
  var scale  = Math.min(1, MAX_W / origImg.naturalWidth);
  ec.width   = Math.round(origImg.naturalWidth  * scale);
  ec.height  = Math.round(origImg.naturalHeight * scale);

  edSetup = true;
  renderEd();

  /* mouse */
  ec.addEventListener('mousedown', onMD);
  ec.addEventListener('mousemove', onMM);
  window.addEventListener('mouseup', function() { dragging = false; });

  /* touch */
  ec.addEventListener('touchstart', function(e) { e.preventDefault(); onMD(e.touches[0]); }, { passive: false });
  ec.addEventListener('touchmove',  function(e) { e.preventDefault(); onMM(e.touches[0]); }, { passive: false });
  ec.addEventListener('touchend',   function()  { dragging = false; });
}

function canvasXY(e) {
  var r  = ec.getBoundingClientRect();
  var sx = ec.width  / r.width;
  var sy = ec.height / r.height;
  return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
}

function onMD(e) {
  var c  = canvasXY(e);
  var tx = tp.x * ec.width;
  var ty = tp.y * ec.height;
  if (Math.abs(c.x - tx) < 150 && Math.abs(c.y - ty) < 55) {
    dragging = true;
    dOff = { x: c.x - tx, y: c.y - ty };
  }
}

function onMM(e) {
  if (!dragging) return;
  var c = canvasXY(e);
  tp.x = clamp((c.x - dOff.x) / ec.width,  0.01, 0.99);
  tp.y = clamp((c.y - dOff.y) / ec.height, 0.01, 0.99);
  renderEd();
}

function renderEd() {
  if (!ectx || !ec || !origImg) return;

  var W   = ec.width;
  var H   = ec.height;
  var ctx = ectx;

  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(origImg, 0, 0, W, H);

  var name = names[prevIdx] || 'Sample Name';
  ctx.font         = buildFont(ts.size);
  ctx.textAlign    = ts.align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle    = ts.color;

  if (ts.shadow > 0) {
    ctx.shadowBlur  = ts.shadow;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
  }

  var px = tp.x * W;
  var py = tp.y * H;
  ctx.fillText(name, px, py);
  ctx.shadowBlur = 0;

  /* bounding-box indicator */
  var tw  = ctx.measureText(name).width;
  var th  = ts.size * 1.35;
  var rx  = (ts.align === 'center') ? px - tw / 2
          : (ts.align === 'right')  ? px - tw
          : px;

  ctx.strokeStyle = 'rgba(55,138,221,.8)';
  ctx.lineWidth   = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(rx - 6, py - th / 2 - 4, tw + 12, th + 8);
  ctx.setLineDash([]);

  /* drag handle dot */
  ctx.fillStyle = 'rgba(55,138,221,.9)';
  ctx.beginPath();
  ctx.arc(rx - 6, py, 5, 0, Math.PI * 2);
  ctx.fill();
}

function buildFont(size) {
  return (ts.italic ? 'italic ' : '') +
         (ts.bold   ? 'bold '   : '') +
         size + 'px ' + ts.family;
}

function setAl(a) {
  ts.align = a;
  ['l', 'c', 'r'].forEach(function(x, i) {
    document.getElementById('al-' + x).classList.toggle(
      'on', ['left', 'center', 'right'][i] === a
    );
  });
  renderEd();
}

/* ── Step 4 — Generate ── */
function updStats() {
  document.getElementById('st-count').textContent = names.length;
  if (origImg) {
    document.getElementById('st-res').textContent =
      origImg.naturalWidth + ' × ' + origImg.naturalHeight;
  }
}

async function genZIP() {
  if (!origImg || names.length === 0) return;

  var btn = document.getElementById('zip-btn');
  btn.disabled    = true;
  btn.textContent = '⏳ Generating…';

  var progDiv  = document.getElementById('gen-prog');
  var fill     = document.getElementById('pgfill');
  var cntEl    = document.getElementById('prog-cnt');
  var lblEl    = document.getElementById('prog-lbl');
  var thumbGrid = document.getElementById('thumb-grid');

  progDiv.classList.remove('hidden');
  thumbGrid.innerHTML = '';

  var zip    = new JSZip();
  var folder = zip.folder('certificates');

  /* off-screen canvas at original resolution */
  var gc  = document.createElement('canvas');
  gc.width  = origImg.naturalWidth;
  gc.height = origImg.naturalHeight;
  var gx  = gc.getContext('2d');

  /* scale font size from editor-canvas space → actual-image space */
  var scaleX  = origImg.naturalWidth  / ec.width;
  var actualFS = ts.size * scaleX;

  var showThumbs = names.length <= 24;

  for (var i = 0; i < names.length; i++) {
    var name = names[i];

    gx.clearRect(0, 0, gc.width, gc.height);
    gx.drawImage(origImg, 0, 0);

    gx.font         = buildFont(actualFS);
    gx.textAlign    = ts.align;
    gx.textBaseline = 'middle';
    gx.fillStyle    = ts.color;

    if (ts.shadow > 0) {
      gx.shadowBlur  = ts.shadow * scaleX;
      gx.shadowColor = 'rgba(0,0,0,0.45)';
    }

    gx.fillText(name, tp.x * gc.width, tp.y * gc.height);
    gx.shadowBlur = 0;

    /* add PNG to ZIP */
    var blob = await canvasToBlob(gc, 'image/png');
    var safe = name.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_');
    folder.file(safe + '_certificate.png', blob);

    /* progress */
    var pct = Math.round((i + 1) / names.length * 100);
    fill.style.width     = pct + '%';
    cntEl.textContent    = (i + 1) + ' / ' + names.length;

    /* thumbnails */
    if (showThumbs) {
      var tsc = Math.min(1, 160 / gc.width);
      var tc  = document.createElement('canvas');
      tc.width  = Math.round(gc.width  * tsc);
      tc.height = Math.round(gc.height * tsc);
      tc.getContext('2d').drawImage(gc, 0, 0, tc.width, tc.height);

      var wrap = document.createElement('div');
      wrap.className = 'thumb-item';
      wrap.appendChild(tc);
      var lb = document.createElement('div');
      lb.className   = 'thumb-lbl';
      lb.textContent = name;
      wrap.appendChild(lb);
      thumbGrid.appendChild(wrap);
    }

    /* yield to browser every 10 items to keep UI responsive */
    if (i % 10 === 9) await sleep(0);
  }

  lblEl.textContent = 'Compressing ZIP…';
  await sleep(0);

  var zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });

  /* trigger download */
  var url = URL.createObjectURL(zipBlob);
  var a   = document.createElement('a');
  a.href     = url;
  a.download = 'certificates.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function() { URL.revokeObjectURL(url); }, 8000);

  lblEl.textContent   = 'Done! ' + names.length + ' certificates exported ✓';
  btn.disabled        = false;
  btn.textContent     = '⬇ Download ZIP';

  if (showThumbs) thumbGrid.classList.remove('hidden');
}

function tryCanva() {
  var key = document.getElementById('cv-key').value.trim();
  if (!key) {
    alert('Please enter your Canva API key first.');
    return;
  }
  alert(
    'Canva Connect API requires server-side OAuth to upload assets.\n\n' +
    'Steps:\n' +
    '1. Register at developers.canva.com\n' +
    '2. Create an app and obtain your credentials\n' +
    '3. Set up a small backend (Node.js or Python) to handle OAuth\n' +
    '4. Use the Assets API to upload the generated PNGs\n\n' +
    'For now: download the ZIP and import via Canva → Uploads → Upload files.'
  );
}

/* ── Helpers ── */
function canvasToBlob(canvas, type) {
  return new Promise(function(resolve) {
    canvas.toBlob(resolve, type);
  });
}

function sleep(ms) {
  return new Promise(function(r) { setTimeout(r, ms); });
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function escHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
