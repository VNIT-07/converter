(() => {
'use strict';
const byId = id => document.getElementById(id);
const canvas = byId('sky');
const dial = byId('dial');
const pen = dial.getContext('2d');
const video = byId('src');
const picker = byId('picker');
const dropOverlay = byId('drop');
const message = byId('message');
const hud = byId('hud');
const statsEl = byId('stats');
const preview = byId('preview');
const advanced = byId('advanced');
const inWallpaper = typeof window.wallpaperRegisterAudioListener === 'function';
const exportBar = byId('exportBar');
const exportLabel = byId('exportLabel');
const exportFill = byId('exportFill');
const doneBanner = byId('doneBanner');
const queueBox = byId('queueBox');
const queueTitle = byId('queueTitle');
const queueList = byId('queueList');
const bigExportBtn = byId('bigExportBtn');
const exportButtonLabel = byId('exportButtonLabel');
const exportOneBtn = byId('exportOneBtn');
const sourceName = byId('sourceName');
const batchAutoCheck = byId('batchAutoCheck');
const zipBatchCheck = byId('zipBatchCheck');
const ratioSelect = byId('ratioQuick');
const compareBtn = byId('compareBtn');
const comparePosition = byId('comparePosition');
const playPauseBtn = byId('playPauseBtn');

const spec = window.ASCII_SETTINGS;
const defaults = Object.fromEntries(Object.entries(spec).map(([k, def]) => [k, def[2]]));
if (!inWallpaper) defaults.ratio = '16:9';
const values = {...defaults};
const ramps = {
    classic: ".,:;-~+=!|i/\\txzovcraeumwq08%#@",
    binary: "01",
    technical: ".:-+<>/\\=()[]{}|X#",
    alphanumeric: "il1rtf7xzvco23a5k6b9nhq8mBWHM",
    blocks: "░▒▓█",
    braille: "⠁⠃⠇⡇⣇⣧⣷⣿",
    kana: "ハミナテスムネモキホヲワ"
};
const fitModes = ["cover", "contain", "stretch"];
const colorModes = ["original", "tinted", "mono", "matrix", "amber", "cyber"];
const outputSizes = {'16:9': [1280, 720], '9:16': [720, 1280], '1:1': [960, 960]};

const PRESETS = {
    neon: {
        glyphset: 'classic', colormode: 'original', density: 118, sharpness: 48,
        brightness: 122, contrast: 128, gamma: 116, threshold: 4, dither: 20,
        bloom: true, bloomstrength: 56, saturation: 135, invert: false,
        scanlines: false, matrix: false, scramble: false, glitch: false, vignette: 10
    },
    oled: {
        glyphset: 'classic', colormode: 'original', density: 108, sharpness: 42,
        brightness: 115, contrast: 135, gamma: 105, threshold: 8, dither: 15,
        bloom: true, bloomstrength: 32, saturation: 118, invert: false,
        scanlines: false, matrix: false, scramble: false, glitch: false, vignette: 12
    },
    cinema: {
        glyphset: 'classic', colormode: 'original', density: 132, sharpness: 30,
        brightness: 112, contrast: 114, gamma: 112, threshold: 2, dither: 30,
        bloom: true, bloomstrength: 28, saturation: 120, invert: false,
        scanlines: false, matrix: false, scramble: false, glitch: false, vignette: 18
    },
    matrix: {
        glyphset: 'kana', colormode: 'matrix', density: 105, sharpness: 38,
        brightness: 120, contrast: 130, gamma: 110, threshold: 5, dither: 18,
        bloom: true, bloomstrength: 46, saturation: 100, invert: false,
        scanlines: true, matrix: true, scramble: false, glitch: false, vignette: 20
    },
    amber: {
        glyphset: 'classic', colormode: 'amber', density: 95, sharpness: 36,
        brightness: 122, contrast: 126, gamma: 110, threshold: 5, dither: 22,
        bloom: true, bloomstrength: 40, saturation: 100, invert: false,
        scanlines: true, matrix: false, scramble: false, glitch: false, vignette: 25
    },
    braille: {
        glyphset: 'braille', colormode: 'original', density: 125, sharpness: 50,
        brightness: 128, contrast: 132, gamma: 118, threshold: 3, dither: 35,
        bloom: true, bloomstrength: 34, saturation: 125, invert: false,
        scanlines: false, matrix: false, scramble: false, glitch: false, vignette: 8
    }
};

// Pure-JS STORE-mode ZIP builder (zero dependencies, lossless & instant for MP4/WebM)
const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[i] = c >>> 0;
    }
    return t;
})();

function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

async function buildZipBlob(entries) {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    const now = new Date();
    const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
    let offset = 0;

    for (const entry of entries) {
        const nameBytes = enc.encode(entry.name);
        const data = new Uint8Array(await entry.blob.arrayBuffer());
        const crc = crc32(data);
        const size = data.length;

        const lh = new DataView(new ArrayBuffer(30));
        lh.setUint32(0, 0x04034b50, true);
        lh.setUint16(4, 20, true);
        lh.setUint16(6, 0x0800, true); // UTF-8 flag
        lh.setUint16(8, 0, true);      // STORE method
        lh.setUint16(10, dosTime, true);
        lh.setUint16(12, dosDate, true);
        lh.setUint32(14, crc, true);
        lh.setUint32(18, size, true);
        lh.setUint32(22, size, true);
        lh.setUint16(26, nameBytes.length, true);
        lh.setUint16(28, 0, true);
        parts.push(new Uint8Array(lh.buffer), nameBytes, data);

        const ch = new DataView(new ArrayBuffer(46));
        ch.setUint32(0, 0x02014b50, true);
        ch.setUint16(4, 20, true);
        ch.setUint16(6, 20, true);
        ch.setUint16(8, 0x0800, true);
        ch.setUint16(10, 0, true);
        ch.setUint16(12, dosTime, true);
        ch.setUint16(14, dosDate, true);
        ch.setUint32(16, crc, true);
        ch.setUint32(20, size, true);
        ch.setUint32(24, size, true);
        ch.setUint16(28, nameBytes.length, true);
        ch.setUint16(30, 0, true);
        ch.setUint16(32, 0, true);
        ch.setUint16(34, 0, true);
        ch.setUint16(36, 0, true);
        ch.setUint32(38, 0, true);
        ch.setUint32(42, offset, true);
        central.push(new Uint8Array(ch.buffer), nameBytes);

        offset += 30 + nameBytes.length + size;
    }

    let cdSize = 0;
    for (const c of central) { parts.push(c); cdSize += c.length; }

    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(4, 0, true);
    end.setUint16(6, 0, true);
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    end.setUint16(20, 0, true);
    parts.push(new Uint8Array(end.buffer));

    return new Blob(parts, {type: 'application/zip'});
}

function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
}

const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
const rgb = v => String(v).trim().split(/\s+/).map(Number);
const toHex = v => '#' + rgb(v).map(x => Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
const fromHex = hex => hex.slice(1).match(/../g).map(v => parseInt(v, 16) / 255).join(' ');
const mix = (a, b, k) => a + (b - a) * k;

let gl, gpu, needsSize = true, needsFont = true, paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let fps = 60, lastTime = 0, deadline = 0, stillFrame = 0;
let request = 0, clock = 0, sourceKind = 'sample', sourceReady = true, currentObjectUrl = null, hudTimer = 0;
let sourceRevision = 0, imageFrame = null, imageNeedsUpload = false, sceneShape = 0;
const usesVideoElement = () => sourceKind === 'video' || sourceKind === 'camera';
let sourceLabel = 'Sample animation', sourceError = false;
let savedPlayback = null;
let probedWebm = false, taintedWarned = false, currentFileName = 'sample', activePreset = 'neon';
let recorder = null, exportChunks = [], exporting = false, exportCanceled = false, exportTimer = 0, exportStartTime = 0, savedCompare = 0;
let queue = [], activeIndex = -1, batchRunning = false, batchIndex = 0, batchDoneCount = 0, batchFailCount = 0;
let loadWaitResolve = null, loadWaitTimer = 0;
let fpsSamples = [], displayFps = 60;
const bands = new Float32Array(32);

if (inWallpaper) {
    window.wallpaperRegisterAudioListener(a => {
        for (let i = 0; i < 32; i++) {
            bands[i] = mix(bands[i], Math.min(1, ((a[i] || 0) + (a[i + 64] || 0)) * 1.4), 0.42);
        }
    });
}

function showHud(text) {
    hud.textContent = text;
    hud.classList.add('show');
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => hud.classList.remove('show'), 3500);
}

function busy() {
    return batchRunning || exporting;
}

function canPreview() {
    return Boolean(gpu) && sourceReady && !sourceError;
}

function canRecord() {
    return typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function';
}

function renderStill() {
    if (!paused || !gpu || stillFrame) return;
    stillFrame = requestAnimationFrame(() => {
        stillFrame = 0;
        if (paused && gpu && canPreview()) {
            try { render(); } catch (err) { fail(err); }
        }
    });
}

function updateStats() {
    if (!statsEl || !gpu) return;
    const grid = `${gpu.cols}×${gpu.rows} ASCII · ${displayFps} FPS`;
    if (sourceKind === 'image' && imageFrame) {
        statsEl.textContent = `${imageFrame.width}×${imageFrame.height} image · ${grid}`;
    } else if (usesVideoElement() && sourceReady) {
        const duration = Number.isFinite(video.duration) ? video.duration.toFixed(1) + 's' : 'live';
        statsEl.textContent = `${video.videoWidth}×${video.videoHeight} (${duration}) · ${grid}`;
    } else {
        statsEl.textContent = `${sourceLabel} · ${grid}`;
    }
}

function setOption(key, v) {
    if (!Object.prototype.hasOwnProperty.call(spec, key)) return;
    const [, kind, , lo, hi] = spec[key];
    if (kind === 'slider') {
        if (!Number.isFinite(+v)) return;
        v = clamp(+v, lo, hi);
    } else if (kind === 'color') {
        const parts = rgb(v);
        if (parts.length !== 3 || parts.some(x => !isFinite(x))) return;
        v = parts.map(x => clamp(x, 0, 1)).join(' ');
    } else if (kind === 'bool') {
        v = v === true || v === 1 || v === 'true';
    } else if (kind === 'combo' && !lo.some(opt => opt[0] === v)) {
        return;
    } else if (kind === 'text') {
        v = String(v).slice(0, 64);
    }
    if (values[key] === v) return;
    values[key] = v;
    if (key === 'ratio') {
        document.body.dataset.ratio = v;
        needsSize = true;
    }
    if (key === 'density') needsSize = true;
    if (key === 'glyphset' || key === 'glyphs') needsFont = true;
    if (key === 'playback' && sourceKind === 'video') video.playbackRate = clamp(v * 0.01, 0.25, 2.0);
    if (key === 'muted') video.muted = sourceKind === 'camera' || v;
}

function applyPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    activePreset = name;
    for (const [k, v] of Object.entries(p)) setOption(k, v);
    syncUI();
    showHud('Style applied');
}

function autoTune(silent = false) {
    if (!canPreview()) return;
    const W = 64, H = 64;
    const tmp = document.createElement('canvas');
    tmp.width = W; tmp.height = H;
    const ctx = tmp.getContext('2d');
    const source = imageFrame || (usesVideoElement() && video.readyState >= 2 ? video : canvas);

    try {
        if (source === canvas) render();
        ctx.drawImage(source, 0, 0, W, H);
        var data = ctx.getImageData(0, 0, W, H).data;
    } catch (err) {
        if (!silent) showHud('Could not analyze this frame');
        return;
    }

    const lums = new Float32Array(W * H);
    let satSum = 0, brightBorder = 0, borderCount = 0;
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const idx = (y * W + x) * 4;
            const r = data[idx] / 255, g = data[idx + 1] / 255, b = data[idx + 2] / 255;
            const pLum = 0.26 * r + 0.56 * g + 0.18 * b;
            const peak = Math.max(r, g, b);
            const mn = Math.min(r, g, b);
            const lum = pLum * 0.45 + peak * 0.55;
            lums[y * W + x] = lum;
            if (peak > 0.04) satSum += (peak - mn) / peak;
            if (x < 4 || x >= W - 4 || y < 4 || y >= H - 4) {
                brightBorder += lum;
                borderCount++;
            }
        }
    }

    lums.sort();
    const p5 = lums[Math.floor(lums.length * 0.05)];
    const p50 = lums[Math.floor(lums.length * 0.50)];
    const p95 = lums[Math.floor(lums.length * 0.95)];
    const avgSat = satSum / (W * H);
    const borderMean = brightBorder / Math.max(1, borderCount);

    if (p95 < 0.08) {
        syncUI();
        if (!silent) showHud('This frame is too dark to analyze');
        return;
    }

    activePreset = '';
    const shouldInvert = borderMean > 0.80 && p50 > 0.65;
    setOption('invert', shouldInvert);

    const effP5 = shouldInvert ? (1 - p95) : p5;
    const effP50 = shouldInvert ? (1 - p50) : p50;
    const effP95 = shouldInvert ? (1 - p5) : p95;
    const span = Math.max(0.18, effP95 - effP5);

    setOption('threshold', Math.round(clamp(effP5 * 100 + 2, 1, 18)));
    setOption('contrast', Math.round(clamp(92 / span, 100, 165)));
    setOption('gamma', Math.round(clamp(100 * (Math.log(Math.max(0.08, effP50)) / Math.log(0.42)), 82, 150)));
    setOption('brightness', Math.round(clamp(112 + (0.78 - effP95) * 45, 95, 155)));
    setOption('saturation', Math.round(clamp(avgSat > 0.35 ? 128 : 112, 95, 150)));
    setOption('bloom', true);
    setOption('bloomstrength', Math.round(clamp(effP50 < 0.38 ? 50 : 30, 18, 65)));
    setOption('sharpness', 45);
    setOption('dither', 20);
    setOption('colormode', avgSat < 0.08 ? 'mono' : 'original');

    syncUI();
    if (!silent) showHud('Adjusted contrast and brightness for this frame');
}

const imageFormats = {png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp'};
const recorderFormats = {mp4: '', webm: ''};

function detectFormats() {
    const codecs = {
        mp4: ['video/mp4;codecs=avc1', 'video/mp4'],
        webm: ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm']
    };
    for (const [extension, candidates] of Object.entries(codecs)) {
        recorderFormats[extension] = canRecord() ? candidates.find(mime => MediaRecorder.isTypeSupported(mime)) || '' : '';
    }
    const probe = document.createElement('canvas');
    probe.width = probe.height = 1;
    for (const option of byId('exportFormat').options) {
        const ext = option.value;
        if (ext in recorderFormats) option.disabled = !recorderFormats[ext];
        if (ext in imageFormats) option.disabled = !probe.toDataURL(imageFormats[ext]).startsWith('data:' + imageFormats[ext] + ';');
    }
}

function outputFormat(kind) {
    const choice = byId('exportFormat').value;
    if (choice !== 'auto') return choice;
    if (kind === 'image') return 'png';
    return recorderFormats.mp4 ? 'mp4' : recorderFormats.webm ? 'webm' : 'png';
}

function frameBlob(format) {
    const compare = values.compare;
    try {
        setOption('compare', 0);
        render(format === 'txt');
        if (format === 'txt') {
            const {cols, rows, characters} = gpu;
            const pixels = new Uint8Array(cols * rows * 4);
            gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            const lines = [];
            for (let y = rows - 1; y >= 0; y--) {
                let line = '';
                for (let x = 0; x < cols; x++) {
                    const index = pixels[(y * cols + x) * 4] - 1;
                    line += characters[index] || ' ';
                }
                lines.push(line);
            }
            return Promise.resolve(new Blob([lines.join('\n') + '\n'], {type: 'text/plain;charset=utf-8'}));
        }
        return new Promise((resolve, reject) => {
            canvas.toBlob(blob => {
                if (blob?.type === imageFormats[format]) resolve(blob);
                else reject(new Error('Image encoder unavailable'));
            }, imageFormats[format], 0.93);
        });
    } finally {
        setOption('compare', compare);
        if (format === 'txt') gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        renderStill();
    }
}

async function exportCurrent(options = {}, format = outputFormat(sourceKind)) {
    if (!canPreview() || exporting) return false;
    if (format in recorderFormats) {
        return new Promise(resolve => recordCurrentOnce({...options, mimeType: recorderFormats[format], onDone: resolve}));
    }
    const {item, collectInto} = options;
    const prefix = collectInto ? String(batchIndex + 1).padStart(2, '0') + '-' : '';
    const filename = `${prefix}ascii-${currentFileName}.${format}`;
    exporting = true;
    exportCanceled = false;
    updateActionButtons();
    try {
        const blob = await frameBlob(format);
        if (exportCanceled) {
            if (item) item.status = 'canceled';
            return false;
        }
        if (collectInto) collectInto.push({name: filename, blob});
        else triggerDownload(blob, filename);
        if (item) { item.status = 'done'; item.progress = 100; }
        if (!batchRunning) reportExport(`Downloaded ${filename}`);
        return true;
    } catch {
        if (item) item.status = 'fail';
        if (!batchRunning) reportExport('Could not save this frame.');
        return false;
    } finally {
        exporting = false;
        renderQueue();
    }
}

function savePng() {
    if (!busy()) exportCurrent({}, 'png');
}

function updateActionButtons() {
    const multiple = activeIndex >= 0 && queue.length > 1;
    const locked = busy();
    const playable = canPreview();
    const format = outputFormat(sourceKind);
    exportButtonLabel.textContent = locked
        ? 'Exporting…'
        : multiple
            ? (zipBatchCheck.checked ? `Download all ${queue.length} as ZIP` : `Download all ${queue.length} files`)
            : `Download ${format.toUpperCase()}`;
    bigExportBtn.disabled = locked || !gpu || (!multiple && !playable);
    exportOneBtn.hidden = !multiple;
    exportOneBtn.disabled = locked || !playable;
    byId('batchOptions').hidden = !multiple;
    let hint = 'Saves the current ASCII frame.';
    if (format === 'txt') hint = 'Saves the current character grid as UTF-8 text.';
    if (format in recorderFormats) {
        hint = sourceKind === 'video' || multiple ? 'Silent video. Keep this tab visible during export.'
            : 'Records a silent six-second clip. Keep this tab visible.';
    }
    if (multiple && byId('exportFormat').value === 'auto') {
        hint = recorderFormats.mp4 || recorderFormats.webm
            ? 'Images download as PNG, videos as silent movies. Keep this tab visible during export.'
            : 'This browser will save one PNG frame per file.';
    }
    byId('exportHint').textContent = hint;
    byId('pngBtn').disabled = locked || !playable;
    byId('autoBtn').disabled = locked || !playable;
    playPauseBtn.disabled = locked || !playable;
    compareBtn.disabled = locked || !playable;
    byId('clearQueueBtn').disabled = locked;
    for (const control of document.querySelectorAll(
        '#dropCardBtn, #cameraBtn, #sceneChoice, #exportFormat, #ratioQuick, .presets button, .sliders input, #advanced :is(input,select,button), #batchOptions input, .queue-list button'
    )) {
        control.disabled = locked;
    }
}

function queueStatus(item, index) {
    const labels = {done: 'Converted', fail: 'Failed', run: `${item.progress}%`, canceled: 'Canceled'};
    return labels[item.status] || (index === activeIndex ? 'Selected' : 'Ready');
}

function renderQueue() {
    queueBox.hidden = queue.length === 0;
    queueTitle.textContent = `Files (${queue.length})`;
    queueList.replaceChildren();

    queue.forEach((item, i) => {
        const row = document.createElement('li');
        row.className = 'qitem' + (i === activeIndex ? ' active' : '');

        const pick = document.createElement('button');
        pick.className = 'qpick';
        pick.type = 'button';
        pick.setAttribute('aria-pressed', String(i === activeIndex));
        const name = document.createElement('span');
        name.className = 'qname';
        name.title = item.file.name;
        name.textContent = item.file.name;
        const stat = document.createElement('span');
        stat.className = 'qstat ' + item.status;
        stat.textContent = queueStatus(item, i);
        pick.append(name, stat);
        pick.onclick = () => {
            activateQueueItem(i);
            queueList.children[i]?.querySelector('.qpick')?.focus({preventScroll: true});
        };

        const remove = document.createElement('button');
        remove.className = 'qdel';
        remove.type = 'button';
        remove.setAttribute('aria-label', `Remove ${item.file.name}`);
        remove.title = 'Remove file';
        remove.textContent = '×';
        remove.onclick = () => {
            if (busy()) return;
            queue.splice(i, 1);
            if (queue.length === 0 && activeIndex >= 0) showSample();
            else if (i === activeIndex) activateQueueItem(Math.min(i, queue.length - 1));
            else if (i < activeIndex) activeIndex--;
            renderQueue();
            const next = queueList.children[Math.min(i, queue.length - 1)]?.querySelector('.qdel');
            (next || byId('dropCardBtn')).focus({preventScroll: true});
        };

        row.append(pick, remove);
        queueList.append(row);
    });
    updateActionButtons();
}

function fileKind(file) {
    if (!file) return '';
    const type = file.type || '';
    const name = file.name || '';
    if (type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|bmp|svg|heic|heif)$/i.test(name)) return 'image';
    if (type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|avi|ogv|3gp)$/i.test(name)) return 'video';
    return '';
}

function addFilesToQueue(fileList) {
    if (busy()) {
        showHud('Wait for the current export to finish.');
        return;
    }
    const files = Array.from(fileList || []).filter(file => fileKind(file));
    if (!files.length) {
        showHud('Choose an image or video file.');
        return;
    }
    doneBanner.hidden = true;
    const wasEmpty = queue.length === 0;
    const firstNewIndex = queue.length;
    files.forEach(file => queue.push({file, status: 'queued', progress: 0}));
    if (wasEmpty || activeIndex < 0 || !sourceReady || files.length === 1) activateQueueItem(firstNewIndex);
    else renderQueue();
    showHud(files.length === 1 ? 'Added 1 file' : `Added ${files.length} files`);
}

function stepQueue(delta) {
    if (busy() || queue.length < 2) return;
    activateQueueItem((activeIndex + delta + queue.length) % queue.length, false);
}

function activateQueueItem(index, forBatch = false) {
    const item = queue[index];
    if (!item) return Promise.resolve(false);
    if (busy() && !forBatch) return Promise.resolve(false);
    activeIndex = index;
    return new Promise(resolve => {
        if (loadWaitResolve) {
            clearTimeout(loadWaitTimer);
            const prev = loadWaitResolve;
            loadWaitResolve = null;
            prev(false);
        }
        loadWaitResolve = ok => {
            clearTimeout(loadWaitTimer);
            loadWaitResolve = null;
            resolve(ok);
        };
        loadWaitTimer = setTimeout(() => {
            markSourceError('This file took too long to load. Select it to retry.');
        }, forBatch ? 15000 : 20000);
        loadFile(item.file, forBatch);
        renderQueue();
    });
}

function stopExport(canceled = false) {
    if (!exporting && !batchRunning) return;
    exportCanceled = canceled;
    clearInterval(exportTimer);
    if (recorder && recorder.state !== 'inactive') {
        try { recorder.stop(); } catch (_) {}
    } else if (canceled && loadWaitResolve) {
        loadWaitResolve(false);
    }
}

function finishExportUI() {
    exporting = false;
    video.loop = true;
    video.playbackRate = values.playback / 100;
    video.muted = sourceKind === 'camera' || batchRunning || values.muted;
    setOption('compare', savedCompare);
    if (savedPlayback !== null) {
        paused = savedPlayback;
        savedPlayback = null;
        if (paused) video.pause();
        else if (usesVideoElement() && !batchRunning) video.play().catch(() => {});
    }
    if (!batchRunning) exportBar.hidden = true;
    syncUI();
    renderQueue();
}

function recordCurrentOnce({mimeType, batchLabel = '', item = null, collectInto = null, onDone = null} = {}) {
    if (exporting || !canPreview()) { if (onDone) onDone(false); return; }
    if (!canRecord()) {
        showHud('Video export is not supported in this browser');
        if (onDone) onDone(false);
        return;
    }
    const timedClip = sourceKind !== 'video';
    const dur = timedClip ? 6 : (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null);

    const compare = values.compare;
    let stream;
    try {
        setOption('compare', 0);
        render();
        stream = canvas.captureStream(30);
    } catch (err) {
        setOption('compare', compare);
        renderStill();
        showHud('Could not capture the preview for export');
        if (onDone) onDone(false);
        return;
    }

    savedCompare = compare;
    savedPlayback = paused;
    paused = false;
    exportCanceled = false;
    exportChunks = [];
    exporting = true;
    doneBanner.hidden = true;
    if (item) { item.status = 'run'; item.progress = 0; }
    renderQueue();
    syncUI();
    exportBar.hidden = false;
    exportFill.value = 0;
    exportLabel.textContent = dur ? `${batchLabel}0% · 0.0s / ${dur.toFixed(1)}s` : `${batchLabel}Recording…`;

    const baseName = item
        ? item.file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase() || 'video'
        : currentFileName;

    const release = ok => {
        clearInterval(exportTimer);
        stream.getTracks().forEach(track => track.stop());
        recorder = null;
        exportChunks = [];
        finishExportUI();
        if (onDone) onDone(ok);
    };
    const startFailed = () => {
        if (item) item.status = exportCanceled ? 'canceled' : 'fail';
        if (!batchRunning) reportExport(exportCanceled ? 'Export canceled.' : 'Could not record this video.');
        release(false);
    };
    const beginRec = () => {
        if (exportCanceled) {
            startFailed();
            return;
        }
        try {
            const opts = {videoBitsPerSecond: 6000000};
            if (mimeType) opts.mimeType = mimeType;
            recorder = new MediaRecorder(stream, opts);
        } catch (err) {
            startFailed();
            return;
        }

        recorder.ondataavailable = e => {
            if (e.data && e.data.size > 0) exportChunks.push(e.data);
        };
        recorder.onstop = () => {
            const ext = (recorder.mimeType || mimeType).includes('mp4') ? 'mp4' : 'webm';
            const blob = new Blob(exportChunks, {type: recorder.mimeType || mimeType || 'video/webm'});
            const wasCanceled = exportCanceled;
            const ok = !wasCanceled && blob.size > 0;
            if (item) {
                item.status = wasCanceled ? 'canceled' : (ok ? 'done' : 'fail');
                item.progress = ok ? 100 : item.progress;
            }
            if (ok) {
                const indexPrefix = item && collectInto ? `${String(batchIndex + 1).padStart(2, '0')}-` : '';
                const filename = `${indexPrefix}ascii-${baseName}.${ext}`;
                if (collectInto) {
                    collectInto.push({name: filename, blob});
                } else {
                    triggerDownload(blob, filename);
                    if (!batchRunning) {
                        reportExport(`Downloaded ${filename}`);
                    }
                }
            } else if (!batchRunning) {
                reportExport(wasCanceled ? 'Export canceled.' : 'Export failed. Try downloading again.');
            }
            release(ok);
        };

        recorder.onerror = () => {
            recorder.onstop = null;
            startFailed();
        };
        exportStartTime = performance.now();
        try { recorder.start(250); }
        catch (_) { startFailed(); return; }
        if (!timedClip) {
            video.loop = false;
            video.playbackRate = 1.0;
            video.play().catch(() => {});
        }
        if (sourceKind === 'camera') video.play().catch(() => stopExport(true));
        restart();

        let lastProgressTime = exportStartTime, previousElapsed = 0;
        exportTimer = setInterval(() => {
            const wallElapsed = performance.now() - exportStartTime;
            const elapsed = timedClip ? wallElapsed / 1000 : video.currentTime;
            if (elapsed > previousElapsed) lastProgressTime = performance.now();
            previousElapsed = elapsed;
            const pct = dur ? clamp(Math.round((elapsed / dur) * 100), 0, 100) : 0;
            if (dur) exportFill.value = pct;
            else exportFill.removeAttribute('value');
            exportLabel.textContent = dur ? `${batchLabel}${pct}% · ${elapsed.toFixed(1)}s / ${dur.toFixed(1)}s`
                : `${batchLabel}Recording · ${elapsed.toFixed(1)}s`;
            if (item && item.progress !== pct) {
                item.progress = pct;
                const status = queueList.children[activeIndex]?.querySelector('.qstat');
                if (status) status.textContent = queueStatus(item, activeIndex);
            }
            if (timedClip && elapsed >= dur) stopExport(false);
            if (!timedClip && (video.ended || (dur && elapsed >= dur - 0.05))) stopExport(false);
            else if (!timedClip && performance.now() - lastProgressTime >= 25000) {
                recorder.onstop = null;
                recorder.stop();
                startFailed();
            }
        }, 140);
    };

    if (!timedClip) {
        video.pause();
        let started = false;
        const go = () => {
            if (started) return;
            started = true;
            video.removeEventListener('seeked', go);
            beginRec();
        };
        video.addEventListener('seeked', go);
        setTimeout(go, 450);
        try {
            if (video.currentTime < 0.05) go();
            else video.currentTime = 0;
        } catch (_) {
            go();
        }
    } else {
        beginRec();
    }
}

function reportExport(text) {
    doneBanner.textContent = text;
    doneBanner.hidden = false;
}

function startPrimaryExport() {
    if (busy()) return;
    if (activeIndex >= 0 && queue.length > 1) startBatchExport();
    else exportCurrent({item: queue[activeIndex] || null});
}

async function startBatchExport() {
    if (batchRunning || exporting || queue.length === 0) return;
    const useZip = queue.length > 1 && zipBatchCheck.checked;
    const collected = useZip ? [] : null;

    batchRunning = true;
    exportCanceled = false;
    batchDoneCount = 0;
    batchFailCount = 0;
    doneBanner.hidden = true;
    const selected = activeIndex;
    const selectedValues = {...values};
    const selectedPreset = activePreset;
    queue.forEach(q => { q.status = 'queued'; q.progress = 0; });
    exportBar.hidden = false;
    renderQueue();

    for (batchIndex = 0; batchIndex < queue.length; batchIndex++) {
        if (!batchRunning || exportCanceled) break;
        const item = queue[batchIndex];
        const tag = `${batchIndex + 1}/${queue.length} · `;
        item.status = 'run';
        item.progress = 0;
        exportLabel.textContent = `${tag}Loading ${item.file.name}…`;
        exportFill.value = 0;
        renderQueue();

        const loaded = await activateQueueItem(batchIndex, true);
        if (!batchRunning || exportCanceled) {
            item.status = 'canceled';
            break;
        }
        if (!loaded) {
            item.status = 'fail';
            batchFailCount++;
            renderQueue();
            continue;
        }

        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (!batchRunning || exportCanceled) {
            item.status = 'canceled';
            break;
        }
        if (batchAutoCheck.checked) {
            for (const [key, value] of Object.entries(selectedValues)) setOption(key, value);
            autoTune(true);
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        }

        if (exportCanceled) {
            item.status = 'canceled';
            break;
        }

        const ok = await exportCurrent({batchLabel: tag, item, collectInto: collected});
        if (ok) batchDoneCount++;
        else if (!exportCanceled) batchFailCount++;

        if (!useZip && batchRunning && batchIndex < queue.length - 1) {
            await new Promise(r => setTimeout(r, 420));
        }
    }

    try {
        if (useZip && collected.length > 0 && !exportCanceled) {
            exportFill.value = 100;
            exportLabel.textContent = `Packing ${collected.length} files into a ZIP…`;
            const zipBlob = await buildZipBlob(collected);
            if (!exportCanceled) {
                const zipName = `ascii-files-${collected.length}.zip`;
                triggerDownload(zipBlob, zipName);
                reportExport(`Downloaded ${zipName}${batchFailCount ? ` · ${batchFailCount} failed` : ''}`);
            }
        } else if (!exportCanceled) {
            const noun = batchDoneCount === 1 ? 'file' : 'files';
            reportExport(`Downloaded ${batchDoneCount} ${noun}${batchFailCount ? ` · ${batchFailCount} failed` : ''}`);
        }
    } catch (_) {
        reportExport('Could not create the ZIP. Turn off ZIP bundling and try again.');
    } finally {
        if (exportCanceled) {
            const count = useZip ? 0 : batchDoneCount;
            reportExport(count ? `Export canceled. ${count} downloaded.` : 'Export canceled.');
        }
        batchRunning = false;
        exportBar.hidden = true;
        activePreset = selectedPreset;
        for (const [key, value] of Object.entries(selectedValues)) setOption(key, value);
        if (selected !== activeIndex || (sourceKind === 'video' && !exportCanceled)) activateQueueItem(selected);
        else {
            video.playbackRate = values.playback / 100;
            video.muted = values.muted;
            renderQueue();
        }
        syncUI();
    }
}

function syncUI() {
    for (const [key, [, kind]] of Object.entries(spec)) {
        const input = byId('o-' + key);
        if (!input) continue;
        if (kind === 'bool') input.checked = values[key];
        else input.value = kind === 'color' ? toHex(values[key]) : values[key];
        if (kind === 'slider') input.nextSibling.value = values[key] + '%';
        const conditions = {
            glyphs: values.glyphset === 'custom', tint: values.colormode === 'tinted',
            bloomstrength: values.bloom, timecolor: values.clockface, datecolor: values.daystamp
        };
        input.parentElement.hidden = conditions[key] === false;
    }

    for (const key of ['density', 'brightness', 'bloomstrength']) {
        const value = key === 'bloomstrength' && !values.bloom ? 0 : values[key];
        byId('s-' + key).value = value;
        byId('o-s-' + key).value = value + '%';
    }

    document.querySelectorAll('[data-preset]').forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn.dataset.preset === activePreset));
    });

    document.body.dataset.ratio = values.ratio;
    ratioSelect.value = values.ratio;
    const comparing = values.compare > 0;
    document.body.dataset.compare = String(comparing);
    compareBtn.setAttribute('aria-pressed', String(comparing));
    byId('comparisonLabels').hidden = !comparing;
    byId('compareTools').hidden = !comparing;
    comparePosition.value = clamp(values.compare || 50, 1, 99);
    const playbackLabel = paused ? 'Play preview' : 'Pause preview';
    playPauseBtn.setAttribute('aria-label', playbackLabel);
    playPauseBtn.title = playbackLabel;
    byId('playIcon').textContent = paused ? '▶' : 'Ⅱ';
    const cameraActive = sourceKind === 'camera';
    byId('cameraBtn').textContent = cameraActive ? 'Stop webcam' : 'Use webcam';
    byId('cameraBtn').setAttribute('aria-pressed', String(cameraActive));
    byId('sceneChoice').value = sourceKind === 'scene' ? currentFileName : '';
    sourceName.textContent = sourceLabel;
    sourceName.title = sourceLabel;
    if (gpu) showSourceState();
    updateActionButtons();
    updateStats();
    renderStill();
}

function toggleCompare() {
    if (busy() || !canPreview()) return;
    setOption('compare', values.compare > 0 ? 0 : 50);
    syncUI();
}

function toggleFullscreen() {
    const action = document.fullscreenElement
        ? document.exitFullscreen()
        : preview.requestFullscreen?.();
    if (action) action.catch(() => showHud('Fullscreen is unavailable in this browser'));
}

function resetSettings() {
    if (busy()) return;
    activePreset = 'neon';
    for (const [key, value] of Object.entries(defaults)) setOption(key, value);
    syncUI();
    showHud('Settings restored');
}

function buildPanel() {
    const sections = {
        fit: 'Video and playback',
        density: 'ASCII lettering',
        colormode: 'Color',
        clockface: 'Clock and date',
        scramble: 'Effects'
    };
    for (const [key, [label, kind, , lo, hi]] of Object.entries(spec)) {
        if (key === 'ratio' || key === 'compare') continue;
        if (sections[key]) {
            const h = document.createElement('h3');
            h.textContent = sections[key];
            byId('controls').append(h);
        }
        const field = document.createElement('label');
        const caption = document.createElement('span');
        caption.textContent = label;
        const input = document.createElement(kind === 'combo' ? 'select' : 'input');
        input.id = 'o-' + key;
        if (kind === 'combo') {
            for (const [v, text] of lo) input.add(new Option(text, v));
        } else {
            input.type = ({slider: 'range', bool: 'checkbox'})[kind] || kind;
        }
        if (kind === 'text') input.maxLength = 64;
        field.dataset.type = input.type;
        field.append(caption, input);
        if (kind === 'slider') {
            input.min = lo;
            input.max = hi;
            const output = document.createElement('output');
            output.htmlFor.add(input.id);
            field.append(output);
        }
        input.oninput = () => {
            if (!['fit', 'playback', 'flipx', 'muted'].includes(key)) activePreset = '';
            setOption(key, kind === 'bool' ? input.checked : kind === 'color' ? fromHex(input.value) : input.value);
            syncUI();
        };
        byId('controls').append(field);
    }

    // Wire 3 simple sliders
    for (const k of ['density', 'brightness', 'bloomstrength']) {
        const s = byId('s-' + k);
        s.oninput = () => {
            activePreset = '';
            if (k === 'bloomstrength') setOption('bloom', Number(s.value) > 0);
            setOption(k, s.value);
            syncUI();
        };
    }

    document.querySelectorAll('[data-preset]').forEach(btn => {
        btn.onclick = () => applyPreset(btn.dataset.preset);
    });

    byId('helpBtn').onclick = () => byId('helpDialog').showModal();
    byId('sceneChoice').onchange = chooseScene;
    byId('cameraBtn').onclick = toggleCamera;
    byId('dropCardBtn').onclick = () => picker.click();
    bigExportBtn.onclick = startPrimaryExport;
    exportOneBtn.onclick = () => {
        if (!busy()) exportCurrent({item: queue[activeIndex] || null});
    };
    detectFormats();
    byId('exportFormat').onchange = updateActionButtons;
    zipBatchCheck.onchange = updateActionButtons;
    byId('autoBtn').onclick = () => autoTune(false);
    byId('pngBtn').onclick = savePng;
    byId('clearQueueBtn').onclick = () => {
        if (busy()) return;
        queue = [];
        doneBanner.hidden = true;
        if (activeIndex >= 0) showSample();
        renderQueue();
        byId('dropCardBtn').focus({preventScroll: true});
        showHud('File list cleared');
    };
    byId('cancelExport').onclick = () => stopExport(true);
    compareBtn.onclick = toggleCompare;
    comparePosition.oninput = () => {
        setOption('compare', comparePosition.value);
        syncUI();
    };
    ratioSelect.onchange = () => {
        setOption('ratio', ratioSelect.value);
        syncUI();
    };
    playPauseBtn.onclick = togglePause;
    byId('defaults').onclick = resetSettings;
    const fullscreenBtn = byId('fullscreenBtn');
    fullscreenBtn.hidden = !document.fullscreenEnabled;
    fullscreenBtn.onclick = toggleFullscreen;
    document.addEventListener('fullscreenchange', () => {
        const label = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen';
        fullscreenBtn.title = label;
        fullscreenBtn.setAttribute('aria-label', label);
    });

    // Drag across canvas while Before / After is active
    let wiping = false;
    const setWipe = clientX => {
        const rect = canvas.getBoundingClientRect();
        setOption('compare', Math.round(clamp((clientX - rect.left) / Math.max(1, rect.width), .01, .99) * 100));
        syncUI();
    };
    canvas.addEventListener('pointerdown', e => {
        if (values.compare > 0) {
            wiping = true;
            canvas.setPointerCapture(e.pointerId);
            setWipe(e.clientX);
        }
    });
    canvas.addEventListener('pointermove', e => { if (wiping) setWipe(e.clientX); });
    canvas.addEventListener('pointerup', () => { wiping = false; });
    canvas.addEventListener('pointercancel', () => { wiping = false; });

    picker.addEventListener('change', () => {
        if (picker.files && picker.files.length > 0) addFilesToQueue(picker.files);
        picker.value = '';
    });

    window.addEventListener('keydown', e => {
        if (byId('helpDialog').open || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
        if (e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable]')) return;
        const k = e.key.toLowerCase();
        if (k === 's') {
            if (inWallpaper) document.body.dataset.wallpaper = String(document.body.dataset.wallpaper !== 'true');
            else {
                advanced.open = !advanced.open;
                advanced.querySelector('summary').focus();
            }
        }
        else if (e.code === 'Space' && !e.target.closest?.('button,summary,a')) {
            e.preventDefault();
            togglePause();
        }
        else if (k === 'c') toggleCompare();
        else if (k === 'p') savePng();
        else if (e.key === '[') stepQueue(-1);
        else if (e.key === ']') stepQueue(1);
        else if (k === 'f' && document.fullscreenEnabled) toggleFullscreen();
        else if (k === 'm' && !busy()) { setOption('muted', !values.muted); syncUI(); showHud(values.muted ? 'Muted' : 'Unmuted'); }
        else if (k === 'r') resetSettings();
    });

    const dropCardBtn = byId('dropCardBtn');
    let dragDepth = 0;
    const isFileDrag = e => {
        const dt = e.dataTransfer;
        if (!dt) return false;
        if (dt.files && dt.files.length > 0) return true;
        if (dt.items && Array.from(dt.items).some(item => item.kind === 'file')) return true;
        return Array.from(dt.types || []).some(type => {
            const t = String(type).toLowerCase();
            return t === 'files' || t === 'application/x-moz-file' || t === 'public.file-url';
        });
    };
    const getDroppedFiles = dt => {
        if (!dt) return [];
        if (dt.files && dt.files.length > 0) return Array.from(dt.files);
        if (dt.items) {
            return Array.from(dt.items)
                .filter(item => item.kind === 'file')
                .map(item => item.getAsFile())
                .filter(Boolean);
        }
        return [];
    };
    const showDropState = () => {
        if (busy()) return;
        dropOverlay.hidden = false;
        dropCardBtn.classList.add('drag-over');
    };
    const hideDropState = () => {
        dragDepth = 0;
        dropOverlay.hidden = true;
        dropCardBtn.classList.remove('drag-over');
    };
    window.addEventListener('dragenter', e => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = busy() ? 'none' : 'copy';
        dragDepth++;
        showDropState();
    }, true);
    window.addEventListener('dragover', e => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = busy() ? 'none' : 'copy';
        showDropState();
    }, true);
    window.addEventListener('dragleave', e => {
        if (dragDepth === 0) return;
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0 || !e.relatedTarget) hideDropState();
    }, true);
    window.addEventListener('dragend', hideDropState, true);
    window.addEventListener('blur', hideDropState);
    window.addEventListener('drop', e => {
        const files = getDroppedFiles(e.dataTransfer);
        if (!isFileDrag(e) && files.length === 0) return;
        e.preventDefault();
        hideDropState();
        if (files.length > 0) {
            addFilesToQueue(files);
        } else {
            showHud('Choose an image or video file from your device.');
        }
    }, true);

    new ResizeObserver(() => {
        if (!busy() && (values.ratio === 'full' || inWallpaper)) needsSize = true;
        renderStill();
    }).observe(canvas);
    syncUI();
}

function togglePause() {
    if (busy() || !canPreview()) return;
    paused = !paused;
    if (paused) video.pause();
    else {
        if (sourceReady && usesVideoElement()) video.play().catch(() => showHud('Could not play this video'));
        restart();
    }
    syncUI();
}

function releaseSource() {
    sourceRevision++;
    sourceReady = false;
    video.pause();
    if (video.srcObject) {
        video.srcObject.getTracks().forEach(track => track.stop());
        video.srcObject = null;
    }
    if (video.hasAttribute('src')) {
        video.removeAttribute('src');
        video.load();
    }
    imageFrame = null;
    if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
    sourceError = false;
    taintedWarned = false;
    sceneShape = 0;
}

function selectStandalone(kind) {
    if (loadWaitResolve) loadWaitResolve(false);
    releaseSource();
    activeIndex = -1;
    sourceKind = kind;
    doneBanner.hidden = true;
    renderQueue();
}

function showSample() {
    selectStandalone('sample');
    sourceReady = true;
    currentFileName = 'sample';
    sourceLabel = 'Sample animation';
    syncUI();
}

function showSourceState() {
    if (sourceError) {
        message.textContent = sourceError;
    } else if (!sourceReady) {
        message.textContent = 'Loading preview…';
    }
    message.hidden = canPreview();
}

function markSourceError(text) {
    sourceReady = false;
    sourceError = text;
    const item = queue[activeIndex];
    if (item) item.status = 'fail';
    if (loadWaitResolve) loadWaitResolve(false);
    const status = queueList.children[activeIndex]?.querySelector('.qstat');
    if (status) {
        status.className = 'qstat fail';
        status.textContent = 'Failed';
    }
    syncUI();
}

function loadSource(url, forBatch) {
    sourceKind = 'video';
    sourceError = false;
    sourceReady = false;
    video.loop = !forBatch;
    video.src = url;
    video.playbackRate = forBatch ? 1 : values.playback / 100;
    video.muted = forBatch || values.muted;
    video.load();
    if (!paused && !forBatch) video.play().catch(() => {});
    syncUI();
}

function loadFile(file, forBatch = false) {
    releaseSource();
    currentObjectUrl = URL.createObjectURL(file);
    sourceLabel = file.name;
    currentFileName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase() || 'video';
    taintedWarned = false;
    if (fileKind(file) === 'video') {
        loadSource(currentObjectUrl, forBatch);
        return;
    }
    sourceKind = 'image';
    const revision = sourceRevision;
    const img = new Image();
    img.onload = () => {
        if (revision !== sourceRevision || sourceError) return;
        // Bound the upload size even for high-resolution phone photos.
        const limit = gl && gpu ? Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)) : 4096;
        const scale = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight));
        const frame = document.createElement('canvas');
        frame.width = Math.max(1, Math.round(img.naturalWidth * scale));
        frame.height = Math.max(1, Math.round(img.naturalHeight * scale));
        try {
            frame.getContext('2d').drawImage(img, 0, 0, frame.width, frame.height);
            imageFrame = frame;
            imageNeedsUpload = true;
            markSourceReady();
        } catch {
            markSourceError('Could not read this image. Try PNG, JPEG, or WebP.');
        }
    };
    img.onerror = () => {
        if (revision === sourceRevision) markSourceError('This browser could not decode the image. Try PNG, JPEG, or WebP.');
    };
    img.src = currentObjectUrl;
    syncUI();
}

function loadVideoPath(path) {
    let url = String(path).trim();
    if (!url) return;
    if (!/^([a-z]+:|\/|\.)/i.test(url)) url = 'file:///' + url.replace(/\\/g, '/').replace(/^\/+/, '');
    releaseSource();
    sourceLabel = 'Wallpaper video';
    currentFileName = 'wallpaper';
    taintedWarned = false;
    loadSource(url, false);
}

function chooseScene() {
    const choice = byId('sceneChoice').value;
    if (!choice) { showSample(); return; }
    selectStandalone('scene');
    sceneShape = choice === 'globe' ? 2 : 1;
    sourceLabel = sceneShape === 2 ? 'Globe' : 'Crystal';
    currentFileName = choice;
    sourceReady = true;
    syncUI();
}

async function toggleCamera() {
    if (busy()) return;
    if (sourceKind === 'camera') { showSample(); return; }
    if (!navigator.mediaDevices?.getUserMedia) {
        showHud('Webcam access needs HTTPS or localhost and a browser with camera support.');
        return;
    }
    selectStandalone('camera');
    sourceLabel = 'Webcam';
    currentFileName = 'webcam';
    const revision = sourceRevision;
    syncUI();
    try {
        const stream = await navigator.mediaDevices.getUserMedia({video: true, audio: false});
        if (revision !== sourceRevision) {
            stream.getTracks().forEach(track => track.stop());
            return;
        }
        stream.getVideoTracks()[0].onended = () => {
            if (revision !== sourceRevision) return;
            if (exporting) stopExport(true);
            showSample();
            showHud('Webcam disconnected.');
        };
        video.muted = true;
        video.srcObject = stream;
        await video.play();
        if (revision === sourceRevision && paused) video.pause();
    } catch (error) {
        if (revision !== sourceRevision) return;
        showSample();
        showHud(error.name === 'NotAllowedError' ? 'Camera access was denied. Allow camera access to try again.' : 'Could not start the webcam. Check that a camera is connected and available.');
    }
}

window.addEventListener('pagehide', () => {
    if (sourceKind === 'camera') {
        if (exporting) stopExport(true);
        showSample();
    }
});

function markSourceReady() {
    if (sourceReady) return;
    sourceError = false;
    sourceReady = true;
    const item = queue[activeIndex];
    if (item?.status === 'fail') item.status = 'queued';
    if (!paused && !batchRunning && usesVideoElement()) video.play().catch(() => {});
    if (loadWaitResolve) loadWaitResolve(true);
    if (!batchRunning) {
        const status = queueList.children[activeIndex]?.querySelector('.qstat');
        if (status && item) {
            status.className = 'qstat ' + item.status;
            status.textContent = queueStatus(item, activeIndex);
        }
    }
    syncUI();
}

function onVideoReady() {
    if (usesVideoElement() && video.readyState >= 2) markSourceReady();
}
video.addEventListener('loadeddata', onVideoReady);
video.addEventListener('canplay', onVideoReady);
video.addEventListener('ended', () => { if (exporting) stopExport(false); });

video.addEventListener('error', () => {
    if (!usesVideoElement() || !video.error) return;
    if (inWallpaper && !currentObjectUrl && !probedWebm && video.getAttribute('src') === './video.mp4') {
        probedWebm = true;
        video.src = './video.webm';
    } else if (inWallpaper && !currentObjectUrl && video.getAttribute('src') === './video.webm') {
        showSample();
    } else {
        markSourceError('Could not open this video. Try an MP4 or WebM your browser can play.');
    }
});

function buildFont() {
    const img = document.createElement('canvas');
    img.width = 256; img.height = 384;
    const ctx = img.getContext('2d', {alpha: false});
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, img.width, img.height);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px Consolas, "Yu Gothic", "Segoe UI Symbol", monospace';
    const base = values.glyphset === 'custom' ? values.glyphs : ramps[values.glyphset];
    const chars = Array.from((base && base.trim()) || ramps.classic).slice(0, 64);
    gpu.characters = chars;
    gpu.glyphCount = chars.length;
    chars.forEach((ch, i) => ctx.fillText(ch, (i % 8) * 32 + 16, Math.floor(i / 8) * 48 + 24, 28));
    gl.bindTexture(gl.TEXTURE_2D, gpu.font);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
    gl.generateMipmap(gl.TEXTURE_2D);
    needsFont = false;
}

function program(name) {
    const p = gl.createProgram();
    for (const [kind, code] of [
        [gl.VERTEX_SHADER, window.ASCII_SHADERS.vertex],
        [gl.FRAGMENT_SHADER, window.ASCII_SHADERS[name]]
    ]) {
        const sh = gl.createShader(kind);
        gl.shaderSource(sh, code);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(name + ' shader: ' + gl.getShaderInfoLog(sh));
        gl.attachShader(p, sh);
        gl.deleteShader(sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const loc = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const uname = gl.getActiveUniform(p, i).name;
        loc[uname] = gl.getUniformLocation(p, uname);
    }
    return {p, loc};
}

function createTexture(mip = false) {
    const id = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, id);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return id;
}

function createTarget() { return {tex: createTexture(false), fb: gl.createFramebuffer(), w: 0, h: 0}; }

function allocate(obj, w, h) {
    obj.w = w; obj.h = h;
    gl.bindTexture(gl.TEXTURE_2D, obj.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, obj.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, obj.tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Cannot create framebuffer.');
}

function initialize() {
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    const videoTex = createTexture(false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    const labels = createTexture(false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    gpu = {
        scene: program('scene'), blur: program('blur'), ink: program('ink'),
        frame: createTarget(), temp: createTarget(), glow: createTarget(),
        font: createTexture(true), videoTex, labels,
        cols: 120, rows: 60, glyphCount: 32
    };
    needsSize = needsFont = imageNeedsUpload = true;
    message.hidden = true;
}

function resize() {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    const scale = Math.min(1280 / Math.max(cssW, cssH), window.devicePixelRatio || 1);
    const [w, h] = (!inWallpaper && outputSizes[values.ratio]) || [
        Math.max(2, Math.round(cssW * scale / 2) * 2),
        Math.max(2, Math.round(cssH * scale / 2) * 2)
    ];
    canvas.width = w;
    canvas.height = h;
    byId('previewResolution').textContent = `${w} × ${h}`;
    const refH = Math.min(h, w * 1.85);
    const line = Math.max(6.0, 11.5 * Math.pow(refH / 1080, 0.45) * 100 / values.density);
    gpu.cols = Math.max(1, Math.floor(w / Math.max(4, Math.round(line * 0.60))));
    gpu.rows = Math.max(1, Math.floor(h / Math.max(6, Math.round(line))));
    allocate(gpu.frame, gpu.cols, gpu.rows);
    allocate(gpu.temp, gpu.cols, gpu.rows);
    allocate(gpu.glow, gpu.cols, gpu.rows);
    needsSize = false;
    updateStats();
}

function begin(prog, buffer, textures) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer ? buffer.fb : null);
    gl.viewport(0, 0, buffer ? buffer.w : canvas.width, buffer ? buffer.h : canvas.height);
    gl.useProgram(prog.p);
    let unit = 0;
    for (const name in textures) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, textures[name]);
        gl.uniform1i(prog.loc[name], unit++);
    }
    return prog.loc;
}

function draw() { gl.drawArrays(gl.TRIANGLES, 0, 3); }

function overlay(w, h) {
    const v = values;
    if (!(v.clockface || v.daystamp || v.spectrum)) return 0;
    const factor = Math.min(1, 1920 / w, 1440 / h);
    const dw = Math.round(w * factor), dh = Math.round(h * factor);
    if (dial.width !== dw || dial.height !== dh) { dial.width = dw; dial.height = dh; }
    pen.clearRect(0, 0, dw, dh);
    pen.textAlign = 'center'; pen.textBaseline = 'middle';
    pen.strokeStyle = '#000'; pen.lineJoin = 'round';
    const now = new Date();
    if (v.clockface) {
        const size = Math.round(clamp(dh * 0.085, 28, 120));
        pen.font = 'bold ' + size + 'px Consolas, ui-monospace, monospace';
        pen.lineWidth = Math.max(4, size * 0.08);
        pen.fillStyle = toHex(v.timecolor);
        pen.strokeText(now.toTimeString().slice(0, 8), dw * 0.5, dh * 0.5);
        pen.fillText(now.toTimeString().slice(0, 8), dw * 0.5, dh * 0.5);
    }
    if (v.daystamp) {
        const size = Math.round(clamp(dh * 0.026, 14, 34));
        pen.font = 'bold ' + size + 'px Consolas, ui-monospace, monospace';
        pen.lineWidth = Math.max(3, size * 0.12);
        pen.fillStyle = toHex(v.datecolor);
        const y = v.clockface ? dh * 0.5 + clamp(dh * 0.075, 26, 92) : dh * 0.5;
        pen.strokeText(now.toLocaleDateString('en-CA'), dw * 0.5, y);
        pen.fillText(now.toLocaleDateString('en-CA'), dw * 0.5, y);
    }
    if (v.spectrum) {
        const r = Math.min(dw, dh) * 0.24;
        const size = Math.round(clamp(dh * 0.022, 12, 26));
        pen.font = 'bold ' + size + 'px Consolas, ui-monospace, monospace';
        pen.fillStyle = '#fff5bc'; pen.lineWidth = 3;
        for (let i = 0; i < 64; i++) {
            const a = bands[Math.abs(i - 32) % 32];
            if (a <= 0.01) continue;
            const ang = (i / 64) * Math.PI * 2;
            const rad = r * (0.85 + 0.55 * a);
            pen.strokeText(a > 0.36 ? '#' : '+', dw * 0.5 + Math.cos(ang) * rad, dh * 0.5 + Math.sin(ang) * rad);
            pen.fillText(a > 0.36 ? '#' : '+', dw * 0.5 + Math.cos(ang) * rad, dh * 0.5 + Math.sin(ang) * rad);
        }
    }
    return 1;
}

function render(textFrame = false) {
    if (needsSize) resize();
    if (needsFont) buildFont();
    const g = gpu, v = values;
    const w = canvas.width, h = canvas.height;
    const fitIndex = Math.max(0, fitModes.indexOf(v.fit));
    const usingDemo = sourceKind === 'sample';
    const textureSource = imageFrame || video;
    if (sourceReady && (imageFrame ? imageNeedsUpload : usesVideoElement() && video.readyState >= 2)) {
        gl.bindTexture(gl.TEXTURE_2D, g.videoTex);
        try {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textureSource);
            imageNeedsUpload = false;
        } catch (err) {
            if (!taintedWarned && err && err.name === 'SecurityError') {
                taintedWarned = true;
                markSourceError('Could not access this video. Choose the file from your device.');
            }
        }
    }

    let u = begin(g.scene, g.frame, {videoTex: g.videoTex});
    gl.uniform2f(u.resolution, g.frame.w, g.frame.h);
    gl.uniform2f(u.videoSize, imageFrame?.width || video.videoWidth || 16, imageFrame?.height || video.videoHeight || 9);
    gl.uniform1i(u.sceneShape, sceneShape);
    gl.uniform1f(u.sceneAspect, w / h);
    gl.uniform1i(u.fitMode, fitIndex);
    gl.uniform1f(u.flipX, +v.flipx);
    gl.uniform1f(u.useDemo, +usingDemo);
    gl.uniform1f(u.clock, clock);
    gl.uniform1f(u.sharpness, v.sharpness * 0.01);
    gl.uniform1f(u.contrast, v.contrast * 0.01);
    gl.uniform1f(u.gammaVal, v.gamma * 0.01);
    gl.uniform1f(u.saturation, v.saturation * 0.01);
    gl.uniform1f(u.invertLum, +v.invert);
    gl.uniform1f(u.vignette, v.vignette * 0.01);
    draw();

    if (v.bloom && v.bloomstrength > 0) {
        u = begin(g.blur, g.temp, {source: g.frame.tex});
        gl.uniform2f(u.resolution, g.cols, g.rows);
        gl.uniform2f(u.delta, 1.78 / g.cols, 0);
        draw();
        u = begin(g.blur, g.glow, {source: g.temp.tex});
        gl.uniform2f(u.delta, 0, 1.08 / g.rows);
        draw();
    }

    const labelMode = overlay(w, h);
    if (labelMode) {
        gl.bindTexture(gl.TEXTURE_2D, g.labels);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, dial);
    }

    u = begin(g.ink, textFrame ? g.temp : null, {
        scene: g.frame.tex, videoTex: g.videoTex, atlas: g.font, glow: g.glow.tex, labels: g.labels
    });
    gl.uniform1i(u.textFrame, +textFrame);
    gl.uniform2f(u.resolution, textFrame ? g.cols : w, textFrame ? g.rows : h);
    gl.uniform2f(u.videoSize, imageFrame?.width || video.videoWidth || 16, imageFrame?.height || video.videoHeight || 9);
    gl.uniform1i(u.sceneShape, sceneShape);
    gl.uniform1f(u.sceneAspect, w / h);
    gl.uniform1i(u.fitMode, fitIndex);
    gl.uniform1f(u.flipX, +v.flipx);
    gl.uniform1f(u.useDemo, +usingDemo);
    gl.uniform1f(u.comparePos, v.compare * 0.01);
    gl.uniform2f(u.cells, g.cols, g.rows);
    gl.uniform1f(u.labelMode, labelMode);
    gl.uniform4f(u.fx, +v.scramble, +v.matrix, +v.pulse, 0);
    gl.uniform1f(u.glyphCount, g.glyphCount);
    gl.uniform1f(u.brightness, v.brightness * 0.01);
    gl.uniform1f(u.threshold, v.threshold * 0.01);
    gl.uniform1f(u.dither, v.dither * 0.01);
    gl.uniform1f(u.clock, clock);
    gl.uniform1f(u.bloom, +v.bloom);
    gl.uniform1f(u.bloomStrength, v.bloomstrength * 0.01);
    gl.uniform1f(u.crt, +v.scanlines);
    gl.uniform1f(u.glitch, +v.glitch);
    gl.uniform1i(u.colorMode, Math.max(0, colorModes.indexOf(v.colormode)));
    gl.uniform3fv(u.tintColor, rgb(v.tint));
    gl.uniform3fv(u.bgColor, rgb(v.bgcolor));
    draw();
}

function fail(error) {
    gpu = null;
    message.hidden = false;
    message.textContent = 'The preview needs WebGL 2. Try a current browser with hardware acceleration enabled.';
    updateActionButtons();
    console.error(error);
}

function schedule() {
    if (!request && !paused && !document.hidden && gpu && !gl.isContextLost()) request = requestAnimationFrame(tick);
}

function tick(now) {
    request = 0;
    if (paused || document.hidden || !gpu || gl.isContextLost()) return;
    if (now + 0.65 >= deadline) {
        const step = 1000 / fps;
        deadline = deadline === 0 || now - deadline > step ? now + step : deadline + step;
        const dt = lastTime ? clamp((now - lastTime) * 0.001, 0, 0.16) : 0;
        lastTime = now;
        clock += dt;
        if (dt > 0) {
            fpsSamples.push(1 / dt);
            if (fpsSamples.length >= 20) {
                displayFps = Math.round(fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length);
                fpsSamples.length = 0;
                if (advanced.open) updateStats();
            }
        }
        if (canPreview()) {
            try { render(); } catch (e) { fail(e); return; }
        }
    }
    schedule();
}

function restart() { lastTime = deadline = 0; schedule(); }
document.addEventListener('visibilitychange', restart);

window.wallpaperPropertyListener = {
    applyUserProperties(props) {
        for (const key in props) {
            if (!props[key]) continue;
            if (key === 'video') { if (props[key].value && !busy()) loadVideoPath(props[key].value); }
            else setOption(key, props[key].value);
        }
        syncUI();
    },
    applyGeneralProperties(props) {
        if (Number(props.fps) > 0) { fps = clamp(Number(props.fps), 1, 240); deadline = 0; }
    },
    setPaused(value) {
        paused = Boolean(value);
        if (paused) video.pause();
        else if (sourceReady && usesVideoElement()) video.play().catch(() => {});
        syncUI();
        restart();
    }
};

canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    if (busy()) stopExport(true);
    gpu = null;
    message.textContent = 'Preview interrupted. Waiting for the graphics connection to recover.';
    message.hidden = false;
    updateActionButtons();
});
canvas.addEventListener('webglcontextrestored', () => {
    try {
        initialize();
        syncUI();
        restart();
    } catch (e) { fail(e); }
});

try {
    if (inWallpaper) document.body.dataset.wallpaper = 'true';
    buildPanel();
    gl = canvas.getContext('webgl2', {alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'default'});
    if (!gl) throw Error('WebGL 2 context unavailable.');
    initialize();
    if (inWallpaper) loadVideoPath('./video.mp4');
    syncUI();
    schedule();
} catch (e) {
    fail(e);
}
})();
