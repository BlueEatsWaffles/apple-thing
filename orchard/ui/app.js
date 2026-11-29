"use strict";

/* =====================================================================
   Orchard UI. Talks to Python through window.pywebview.api; Python pushes
   updates back through window.__orchardEvent(name, payload).
   ===================================================================== */

function reportError(text) {
  try { window.pywebview?.api?.log_client_error?.(String(text)); } catch { /* bridge not ready */ }
}
window.addEventListener("error", (e) => reportError(`${e.message} @ ${e.filename}:${e.lineno}:${e.colno}`));
window.addEventListener("unhandledrejection", (e) => reportError(`unhandled: ${e.reason && (e.reason.stack || e.reason)}`));

// ------------------------------------------------------------------ icons

const ICONS = {
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 5.5h3"/>',
  tablet: '<rect x="4" y="2.5" width="16" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  battery: '<rect x="2.5" y="7" width="16" height="10" rx="2.5"/><path d="M21.5 10.5v3"/><path d="M6 10v4"/><path d="M9.5 10v4"/>',
  apps: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  folder: '<path d="M3 7.5a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  openFolder: '<path d="M3 17.5V7.5a2 2 0 0 1 2-2h4l2 2.5h6a2 2 0 0 1 2 2V11"/><path d="M3 17.5 5.6 12a2 2 0 0 1 1.8-1.1H20a1 1 0 0 1 .9 1.4l-2.6 5.5a2 2 0 0 1-1.8 1.2H5a2 2 0 0 1-2-1.5z"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  backup: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/>',
  console: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m7.5 10 3 2.5-3 2.5"/><path d="M13 15h4"/>',
  tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3.5 17.3a1.8 1.8 0 0 0 2.6 2.6l5.8-5.8a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.4-.4-2.4z"/>',
  cable: '<path d="M9 2.5v4M15 2.5v4"/><rect x="6.5" y="6.5" width="11" height="6.5" rx="2"/><path d="M12 13v3.5a4 4 0 0 1-4 4H6"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0"/><path d="M5.8 12.6a9 9 0 0 1 12.4 0"/><path d="M9.2 16.1a4 4 0 0 1 5.6 0"/><path d="M12 19.5h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  download: '<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>',
  upload: '<path d="M12 20V9"/><path d="m7 14 5-5 5 5"/><path d="M5 4h14"/>',
  trash: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4.5h6V7"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20v-4h-4"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  eye: '<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A9.7 9.7 0 0 1 12 5c6 0 9.5 7 9.5 7a16 16 0 0 1-2.9 3.7M6.6 6.6C3.9 8.3 2.5 12 2.5 12S6 19 12 19a9 9 0 0 0 4.4-1.1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  power: '<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v5h5"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  alert: '<path d="M10.3 4.2 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4"/><path d="M12 17h.01"/>',
  bug: '<rect x="7.5" y="7.5" width="9" height="12.5" rx="4.5"/><path d="M12 11v9"/><path d="M4 13.5h3.5M16.5 13.5H20M5 8.5l2.7 1.8M19 8.5l-2.7 1.8M5 19l2.7-1.8M19 19l-2.7-1.8"/><path d="M9.5 7.5a2.5 2.5 0 0 1 5 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  bolt: '<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 7.7-1.5"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.5 3.2 8.3 7.5 9.5 4.3-1.2 7.5-5 7.5-9.5V6z"/>',
  thermo: '<path d="M14 14.5V5a2 2 0 0 0-4 0v9.5a4 4 0 1 0 4 0z"/>',
  cycle: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 4v5h-5"/>',
  storage: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  gauge: '<path d="M4.5 18a9 9 0 1 1 15 0"/><path d="m12 13 4-5"/><circle cx="12" cy="13.5" r="1"/>',
  hand: '<path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.6-2.2L3.2 15.4a1.5 1.5 0 0 1 2.2-2l2.6 2.1V9a1.5 1.5 0 0 1 3 0"/>',
};

const icon = (name, cls = "") =>
  `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;

// ------------------------------------------------------------------ helpers

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function fmtBytes(n, digits) {
  if (n == null || isNaN(n)) return "—";
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  let v = Number(n);
  let i = 0;
  while (v >= 1000 && i < units.length - 1) { v /= 1000; i++; }
  const d = digits ?? (i === 0 || v >= 100 ? 0 : 1);
  return `${v.toFixed(d)} ${units[i]}`;
}

function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return "—";
  return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function relTime(iso) {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (isNaN(d)) return "—";
  const sec = (d.getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const steps = [[60, "second"], [3600, "minute"], [86400, "hour"], [604800, "day"], [2629800, "week"], [31557600, "month"], [Infinity, "year"]];
  const div = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2629800, year: 31557600 };
  for (const [limit, unit] of steps) {
    if (Math.abs(sec) < limit) return rtf.format(Math.round(sec / div[unit]), unit);
  }
  return fmtDate(iso);
}

function isTablet(dev) {
  return String(dev?.device_class || dev?.model || "").toLowerCase().includes("ipad");
}

async function call(name, ...args) {
  const fn = window.pywebview && window.pywebview.api && window.pywebview.api[name];
  if (!fn) throw new Error("The app isn't ready yet.");
  const res = await fn(...args);
  if (!res || !res.ok) throw new Error((res && res.error) || "Something went wrong.");
  return res.data;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  toast("Copied to clipboard", "check");
}

// ------------------------------------------------------------------ state

const VIEWS = [
  ["overview", "Overview", "phone"],
  ["battery", "Battery", "battery"],
  ["apps", "Apps", "apps"],
  ["files", "Files", "folder"],
  ["photos", "Photos", "photo"],
  ["backups", "Backups", "backup"],
  ["console", "Console", "console"],
  ["tools", "Tools", "tools"],
];

const S = {
  started: false,
  service: null,
  devices: [],
  selected: null,
  view: "overview",
  version: "",
  demo: false,
  jobs: new Map(),
  cache: {},
  icons: {},
  viewKey: "",
  token: 0,
  timer: null,
  showImei: false,
  renaming: false,
  files: { path: "/", selected: new Set() },
  apps: { query: "", sort: "name" },
  console: { running: false, udid: null, lines: [], filter: "", follow: true },
};

const current = () => S.devices.find((d) => d.udid === S.selected) || null;
const cacheKey = (udid, name) => `${udid}:${name}`;

// ------------------------------------------------------------------ events from Python

window.__orchardEvent = (name, payload) => {
  if (name === "devices") {
    applyState(payload);
    render();
  } else if (name === "job") {
    onJob(payload);
  } else if (name === "console") {
    onConsole(payload);
  }
};

function applyState(state) {
  if (!state) return;
  S.service = state.service;
  S.devices = state.devices || [];
  for (const job of state.jobs || []) S.jobs.set(job.id, job);

  if (!current()) {
    const ready = S.devices.find((d) => d.status === "ready");
    const next = (ready || S.devices[0] || {}).udid || null;
    if (next !== S.selected) selectDevice(next, false);
  }
}

function selectDevice(udid, rerender = true) {
  if (S.console.running && S.console.udid !== udid) stopConsole(true);
  S.selected = udid;
  S.files = { path: "/", selected: new Set() };
  S.renaming = false;
  S.showImei = false;
  if (rerender) render();
}

// ------------------------------------------------------------------ rendering

function render(force = false) {
  renderSidebar();
  renderTopbar();
  const dev = current();
  const key = [S.service, S.devices.length > 0, dev?.udid, dev?.status, dev?.message, S.view].join("|");
  if (force || key !== S.viewKey) {
    S.viewKey = key;
    renderView();
  }
  renderJobs();
}

function renderSidebar() {
  const list = $("#device-list");
  if (!S.devices.length) {
    list.innerHTML = `<div class="side-empty">No devices connected</div>`;
  } else {
    list.innerHTML = S.devices
      .map((d) => {
        const sub = {
          ready: d.model || d.device_class,
          trust: "Waiting for Trust",
          locked: "Locked",
          connecting: "Connecting…",
          denied: "Not trusted",
          error: "Can't connect",
        }[d.status] || "";
        return `<button class="device-item ${d.udid === S.selected ? "active" : ""}" data-udid="${esc(d.udid)}">
          <span class="di-icon">${icon(isTablet(d) ? "tablet" : "phone")}<span class="status-dot ${esc(d.status)}"></span></span>
          <span class="di-text"><div class="di-name">${esc(d.name || "Apple device")}</div><div class="di-sub">${esc(sub)}</div></span>
        </button>`;
      })
      .join("");
  }
  $$(".device-item", list).forEach((b) => b.addEventListener("click", () => selectDevice(b.dataset.udid)));

  const dev = current();
  const enabled = dev && dev.status === "ready";
  $("#nav").innerHTML = VIEWS.map(
    ([id, label, ic]) =>
      `<button class="nav-item ${S.view === id && enabled ? "active" : ""}" data-view="${id}" ${enabled ? "" : "disabled"}>${icon(ic)}<span>${label}</span></button>`
  ).join("");
  $$(".nav-item", $("#nav")).forEach((b) => b.addEventListener("click", () => go(b.dataset.view)));

  $("#version").textContent = S.version ? `Version ${S.version}` : "";
  $("#demo-badge").hidden = !S.demo;
}

function go(view) {
  if (S.view === view) return;
  S.view = view;
  render();
}

function renderTopbar() {
  const bar = $("#topbar");
  const dev = current();
  if (!dev || dev.status !== "ready") {
    bar.innerHTML = "";
    return;
  }
  const title = VIEWS.find((v) => v[0] === S.view)?.[1] || "";
  const conn = dev.connection === "Wi-Fi"
    ? `<span class="pill">${icon("wifi")}Wi-Fi</span>`
    : `<span class="pill">${icon("cable")}USB</span>`;
  const batt = dev.battery != null
    ? `<span class="pill ${dev.charging ? "good" : ""}">${icon(dev.charging ? "bolt" : "battery")}${Math.round(dev.battery)}%</span>`
    : "";
  bar.innerHTML = `
    <div class="grow">
      <h1>${esc(title)}</h1>
      <div class="sub">${esc(dev.name)} · ${esc(dev.model || "")}${dev.ios ? ` · ${isTablet(dev) ? "iPadOS" : "iOS"} ${esc(dev.ios)}` : ""}</div>
    </div>
    <div class="pills"><span class="pill good">${icon("checkCircle")}Connected</span>${conn}${batt}</div>`;
}

function clearTimer() {
  if (S.timer) { clearInterval(S.timer); S.timer = null; }
}

function renderView() {
  clearTimer();
  const el = $("#view");
  el.className = "view";
  void el.offsetWidth; // restart the fade-in animation
  const token = ++S.token;
  const dev = current();

  if (S.service === false) return heroServiceMissing(el);
  if (!S.devices.length) return heroEmpty(el);
  if (!dev) return heroEmpty(el);
  if (dev.status !== "ready") return heroPending(el, dev);

  const views = { overview: viewOverview, battery: viewBattery, apps: viewApps, files: viewFiles, photos: viewPhotos, backups: viewBackups, console: viewConsole, tools: viewTools };
  (views[S.view] || viewOverview)(el, dev, token);
}

const alive = (token) => token === S.token;

function loadingHTML(text = "Loading…") {
  return `<div class="loading"><div class="spinner"></div><span>${esc(text)}</span></div>`;
}

function errorHTML(message, retryId = "retry") {
  return `<div class="card"><div class="empty-list">${icon("alert")}<div>${esc(message)}</div>
    <div style="margin-top:14px"><button class="btn sm" id="${retryId}">${icon("refresh")}Try again</button></div></div></div>`;
}

/* ---- device illustration ---- */

let artId = 0;
function deviceArt(dev, height = 230, ghost = false) {
  const tablet = isTablet(dev);
  const vw = tablet ? 156 : 104;
  const vh = 210;
  const w = Math.round((height * vw) / vh);
  const id = `scr${++artId}`;
  if (ghost) {
    return `<svg class="device-art" width="${w}" height="${height}" viewBox="0 0 ${vw} ${vh}">
      <rect class="ghost-frame" x="3" y="3" width="${vw - 6}" height="${vh - 6}" rx="${tablet ? 14 : 20}"/>
    </svg>`;
  }
  const rx = tablet ? 14 : 20;
  const inset = tablet ? 8 : 6;
  return `<svg class="device-art" width="${w}" height="${height}" viewBox="0 0 ${vw} ${vh}" aria-hidden="true">
    <defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#5be0a3"/>
        <stop offset="0.55" stop-color="#1f9e8f"/>
        <stop offset="1" stop-color="#2b5fd9"/>
      </linearGradient>
    </defs>
    <rect class="frame" x="2" y="2" width="${vw - 4}" height="${vh - 4}" rx="${rx}"/>
    <rect x="${2 + inset}" y="${2 + inset}" width="${vw - 4 - inset * 2}" height="${vh - 4 - inset * 2}" rx="${rx - inset + 2}" fill="url(#${id})"/>
    <circle cx="${vw * 0.3}" cy="${vh * 0.62}" r="${vw * 0.42}" fill="rgba(255,255,255,0.10)"/>
    <circle cx="${vw * 0.8}" cy="${vh * 0.3}" r="${vw * 0.28}" fill="rgba(255,255,255,0.08)"/>
    ${tablet ? `<circle cx="${vw / 2}" cy="${2 + inset / 2 + 0.5}" r="1.6" class="island"/>` : `<rect class="island" x="${vw / 2 - 14}" y="13" width="28" height="8.5" rx="4.25"/>`}
  </svg>`;
}

/* ---- heroes (no device / waiting) ---- */

function heroEmpty(el) {
  el.classList.add("full");
  el.innerHTML = `<div class="hero">
    <div style="position:relative;display:inline-block">
      ${deviceArt(null, 190, true)}
      <div class="pulse" style="position:absolute;inset:0;display:grid;place-items:center;color:var(--text-3)">${icon("cable").replace('class="i ', 'style="width:46px;height:46px" class="i ')}</div>
    </div>
    <h2>Connect your iPhone or iPad</h2>
    <p>Plug your device into this PC with a USB cable. It will show up here automatically.</p>
    <div class="steps">
      <div class="step"><b>1</b>Connect the cable</div>
      <div class="step"><b>2</b>Unlock your device</div>
      <div class="step"><b>3</b>Tap “Trust”</div>
    </div>
  </div>`;
}

function heroServiceMissing(el) {
  el.classList.add("full");
  el.innerHTML = `<div class="hero">
    ${deviceArt(null, 170, true)}
    <h2>One more thing to install</h2>
    <p>Orchard uses Apple's device driver to talk to iPhones and iPads. Install the free <b>Apple Devices</b> app from the Microsoft Store, then open it once.</p>
    <div class="notice">${icon("alert")}<div>The <b>Apple Mobile Device Service</b> isn't running on this PC. Orchard will connect as soon as it is.</div></div>
  </div>`;
}

function heroPending(el, dev) {
  el.classList.add("full");
  const states = {
    connecting: ["Connecting…", dev.message || "Getting ready to talk to your device.", "spinner"],
    trust: ["Trust this computer", dev.message || "Unlock your device and tap Trust on the pop-up.", "hand"],
    locked: ["Unlock your device", dev.message || "Unlock your device to continue.", "lock"],
    denied: ["This PC isn't trusted", dev.message || "Unplug the device and connect it again to retry.", "alert"],
    error: ["Can't connect", dev.message || "Something went wrong talking to the device.", "alert"],
  };
  const [title, body, ic] = states[dev.status] || states.connecting;
  const badge = ic === "spinner"
    ? `<div class="spinner lg"></div>`
    : `<div style="width:54px;height:54px;border-radius:16px;display:grid;place-items:center;background:var(--surface);box-shadow:var(--shadow-lg);color:${dev.status === "error" || dev.status === "denied" ? "var(--danger)" : "var(--accent-text)"}">${icon(ic)}</div>`;
  el.innerHTML = `<div class="hero">
    <div style="position:relative;display:inline-block">
      ${deviceArt(dev, 210)}
      <div style="position:absolute;inset:0;display:grid;place-items:center">${badge}</div>
    </div>
    <h2>${esc(title)}</h2>
    <p>${esc(body)}</p>
    <p class="faint small" style="margin-top:14px">${esc(dev.name || "")}${dev.model ? " · " + esc(dev.model) : ""}</p>
  </div>`;
}

// ------------------------------------------------------------------ overview

function viewOverview(el, dev, token) {
  const okey = cacheKey(dev.udid, "overview");
  const skey = cacheKey(dev.udid, "storage");

  const paint = () => {
    if (!alive(token)) return;
    const info = { ...(S.cache[okey] || {}), ...dev };
    el.innerHTML = `<div class="overview">
      ${deviceCardHTML(info)}
      <div class="stack">
        ${storageCardHTML(info, S.cache[skey])}
        ${statsHTML(info)}
        ${aboutCardHTML(S.cache[okey])}
      </div>
    </div>`;
    bindOverview(el, dev, paint);
  };

  paint();
  if (!S.cache[okey]) {
    call("overview", dev.udid)
      .then((data) => { S.cache[okey] = data; paint(); })
      .catch((e) => { if (alive(token)) toast(e.message, "alert", true); });
  }
  if (!S.cache[skey]) {
    call("storage", dev.udid)
      .then((data) => { S.cache[skey] = data; paint(); })
      .catch(() => { S.cache[skey] = { failed: true }; paint(); });
  }
}

function deviceCardHTML(d) {
  const osName = isTablet(d) ? "iPadOS" : "iOS";
  const nameBlock = S.renaming
    ? `<div class="rename"><input class="input" id="rename-input" maxlength="60" value="${esc(d.name)}"><button class="btn primary sm" id="rename-save">Save</button><button class="btn ghost sm" id="rename-cancel">Cancel</button></div>`
    : `<div class="name-row"><h2 class="selectable">${esc(d.name)}</h2><button class="mini-btn" id="rename" title="Rename">${icon("edit")}</button></div>`;
  return `<div class="card device-card">
    ${deviceArt(d, 250)}
    ${nameBlock}
    <div class="model">${esc(d.model || "")}</div>
    <div class="chips">
      ${d.ios ? `<span class="pill">${osName} ${esc(d.ios)}</span>` : ""}
      ${d.storage_total ? `<span class="pill">${esc(fmtBytes(d.storage_total, 0))}</span>` : ""}
    </div>
    <div class="actions">
      <button class="btn primary" data-act="backup">${icon("backup")}Back Up Now</button>
      <button class="btn" data-act="photos">${icon("photo")}Export Photos</button>
      <button class="btn" data-act="install">${icon("plus")}Install an App</button>
    </div>
  </div>`;
}

function storageCardHTML(d, br) {
  const total = d.storage_total;
  const free = d.storage_free;
  if (!total) {
    return `<div class="card"><div class="card-title">Storage</div><div class="faint">Storage details aren't available.</div></div>`;
  }
  const used = Math.max(0, total - (free || 0));
  const pct = (n) => `${Math.max(0, (n / total) * 100).toFixed(2)}%`;
  let segments;
  let legend;
  if (br && !br.failed) {
    const other = Math.max(0, used - br.apps - br.photos - br.media);
    segments = [
      ["var(--c-apps)", br.apps],
      ["var(--c-photos)", br.photos],
      ["var(--c-media)", br.media],
      ["var(--c-other)", other],
    ];
    legend = [
      ["var(--c-apps)", "Apps", br.apps],
      ["var(--c-photos)", "Photos", br.photos],
      ["var(--c-media)", "Media & files", br.media],
      ["var(--c-other)", "System & other", other],
    ];
  } else {
    segments = [["var(--c-other)", used]];
    legend = [["var(--c-other)", "Used", used]];
  }
  const bar = segments.filter(([, n]) => n > 0).map(([c, n]) => `<span style="width:${pct(n)};background:${c}"></span>`).join("");
  const legendHTML = legend
    .map(([c, label, n]) => `<span><i style="background:${c}"></i>${label} <b>${fmtBytes(n)}</b></span>`)
    .join("");
  const calculating = !br ? `<span class="row small faint"><span class="spinner" style="width:13px;height:13px;border-width:2px"></span>Calculating…</span>` : "";
  return `<div class="card">
    <div class="card-title"><span>Storage</span>${calculating}</div>
    <div class="storage-head"><span class="big">${fmtBytes(used)}</span><span class="muted">used of ${fmtBytes(total, 0)}</span><span class="spacer"></span><span class="muted">${fmtBytes(free)} free</span></div>
    <div class="storage-bar">${bar}</div>
    <div class="legend">${legendHTML}<span><i style="background:var(--surface-3);border:1px solid var(--border-strong)"></i>Free <b>${fmtBytes(free)}</b></span></div>
  </div>`;
}

function statsHTML(d) {
  const batt = d.battery != null ? `${Math.round(d.battery)}<small>%${d.charging ? " · charging" : ""}</small>` : "—";
  const enc = d.backup_encrypted == null ? "—" : d.backup_encrypted ? "On" : "Off";
  return `<div class="stat-row">
    <div class="card stat"><div class="label">${icon(d.charging ? "bolt" : "battery")}Battery</div><div class="value">${batt}</div></div>
    <div class="card stat"><div class="label">${icon("storage")}Free space</div><div class="value">${d.storage_free != null ? fmtBytes(d.storage_free) : "—"}</div></div>
    <div class="card stat"><div class="label">${icon("shield")}Encrypted backups</div><div class="value">${enc}</div></div>
  </div>`;
}

function aboutCardHTML(o) {
  if (!o) {
    return `<div class="card"><div class="card-title">About</div>
      ${[1, 2, 3, 4].map(() => `<div class="skeleton" style="height:18px;margin:14px 0"></div>`).join("")}</div>`;
  }
  const maskedImei = (v) => (S.showImei ? v : "•••••••••••" + String(v).slice(-4));
  const rows = [
    ["Name", o.name],
    ["Model", o.model],
    ["Model number", o.model_number],
    ["Serial number", o.serial, { copy: true, mono: true }],
    [isTablet(o) ? "iPadOS version" : "iOS version", o.ios ? `${o.ios}${o.build ? ` (${o.build})` : ""}` : null],
    ["Capacity", o.storage_total ? fmtBytes(o.storage_total, 0) : null],
    ["Phone number", o.phone_number],
    ["IMEI", o.imei ? maskedImei(o.imei) : null, { copy: o.imei, mono: true, reveal: true }],
    ["IMEI 2", o.imei2 ? maskedImei(o.imei2) : null, { copy: o.imei2, mono: true }],
    ["Wi-Fi address", o.wifi_address, { mono: true }],
    ["Bluetooth", o.bluetooth_address, { mono: true }],
    ["Modem firmware", o.baseband],
    ["Activation", o.activation],
    ["Chip", o.cpu ? `${o.hardware_model || ""} ${o.cpu}`.trim() : null],
    ["Time zone", o.timezone],
    ["UDID", o.udid, { copy: true, mono: true }],
  ].filter((r) => r[1]);
  return `<div class="card">
    <div class="card-title">About</div>
    <div class="info-grid">
      ${rows
        .map(([k, v, opt = {}]) => {
          const copyVal = opt.copy === true ? v : opt.copy;
          return `<div class="info-row"><span class="k">${esc(k)}</span><span class="v">
            <span class="${opt.mono ? "mono" : ""} selectable" title="${esc(v)}">${esc(v)}</span>
            ${opt.reveal ? `<button class="mini-btn" data-reveal title="${S.showImei ? "Hide" : "Show"}">${icon(S.showImei ? "eyeOff" : "eye")}</button>` : ""}
            ${copyVal ? `<button class="mini-btn" data-copy="${esc(copyVal)}" title="Copy">${icon("copy")}</button>` : ""}
          </span></div>`;
        })
        .join("")}
    </div>
  </div>`;
}

function bindOverview(el, dev, paint) {
  $$("[data-copy]", el).forEach((b) => b.addEventListener("click", () => copyText(b.dataset.copy)));
  $$("[data-reveal]", el).forEach((b) => b.addEventListener("click", () => { S.showImei = !S.showImei; paint(); }));
  $("#rename", el)?.addEventListener("click", () => {
    S.renaming = true;
    paint();
    const input = $("#rename-input", el);
    input?.focus();
    input?.select();
  });
  const save = async () => {
    const value = $("#rename-input", el)?.value || "";
    try {
      await call("rename", dev.udid, value);
      S.renaming = false;
      const o = S.cache[cacheKey(dev.udid, "overview")];
      if (o) o.name = value.trim();
      toast("Device renamed", "check");
    } catch (e) {
      toast(e.message, "alert", true);
    }
    paint();
  };
  $("#rename-save", el)?.addEventListener("click", save);
  $("#rename-cancel", el)?.addEventListener("click", () => { S.renaming = false; paint(); });
  $("#rename-input", el)?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") save();
    if (e.key === "Escape") { S.renaming = false; paint(); }
  });
  $$("[data-act]", el).forEach((b) =>
    b.addEventListener("click", () => {
      const act = b.dataset.act;
      if (act === "backup") startBackup(dev);
      if (act === "photos") exportPhotos(dev);
      if (act === "install") installApp(dev);
    })
  );
}

// ------------------------------------------------------------------ battery

function viewBattery(el, dev, token) {
  const key = cacheKey(dev.udid, "battery");
  const paint = () => {
    if (!alive(token)) return;
    const b = S.cache[key];
    if (!b) { el.innerHTML = loadingHTML("Reading battery…"); return; }
    if (b.error) { el.innerHTML = errorHTML(b.error); $("#retry", el).onclick = load; return; }
    const level = b.level ?? dev.battery ?? 0;
    const r = 86;
    const circ = 2 * Math.PI * r;
    const color = level <= 20 ? "var(--danger)" : level <= 40 ? "var(--warning)" : "var(--accent)";
    const health = b.health;
    const hColor = health == null ? "var(--text-3)" : health >= 80 ? "var(--accent)" : health >= 60 ? "var(--warning)" : "var(--danger)";
    const status = b.fully_charged ? "Fully charged" : b.charging ? "Charging" : b.external ? "Plugged in, not charging" : "On battery";
    const amps = b.amperage;
    el.innerHTML = `<div class="battery-layout">
      <div class="card ring-card">
        <div class="ring">
          <svg viewBox="0 0 200 200"><circle class="track" cx="100" cy="100" r="${r}" fill="none" stroke-width="14"/>
          <circle class="fill" cx="100" cy="100" r="${r}" fill="none" stroke-width="14" stroke-linecap="round" style="stroke:${color}" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - level / 100)}"/></svg>
          <div class="center"><div class="pct">${Math.round(level)}%</div><div class="lbl">${b.charging ? icon("bolt") : ""}${esc(status)}</div></div>
        </div>
        <div class="faint small" style="margin-top:18px">Updates every few seconds</div>
      </div>
      <div class="stack">
        <div class="card">
          <div class="card-title"><span>Battery health</span><span class="muted small">compared with when it was new</span></div>
          <div class="storage-head"><span class="big" style="color:${hColor}">${health != null ? health + "%" : "—"}</span><span class="muted">${health == null ? "Not reported by this device" : health >= 80 ? "Normal" : health >= 60 ? "Reduced capacity" : "Consider a battery service"}</span></div>
          <div class="health-meter"><span style="width:${health ?? 0}%;background:${hColor}"></span></div>
          <div class="faint small">${b.full_capacity && b.design_capacity ? `Holds ${b.full_capacity.toLocaleString()} mAh of its original ${b.design_capacity.toLocaleString()} mAh.` : ""}</div>
        </div>
        <div class="stat-row">
          <div class="card stat"><div class="label">${icon("cycle")}Charge cycles</div><div class="value">${b.cycle_count ?? "—"}</div></div>
          <div class="card stat"><div class="label">${icon("thermo")}Temperature</div><div class="value">${b.temperature != null ? b.temperature.toFixed(1) + "<small>°C</small>" : "—"}</div></div>
          <div class="card stat"><div class="label">${icon("gauge")}Voltage</div><div class="value">${b.voltage != null ? (b.voltage / 1000).toFixed(2) + "<small>V</small>" : "—"}</div></div>
        </div>
        <div class="card">
          <div class="card-title">Details</div>
          <div class="info-grid">
            <div class="info-row"><span class="k">Status</span><span class="v">${esc(status)}</span></div>
            <div class="info-row"><span class="k">Current</span><span class="v">${amps != null ? `${amps > 0 ? "+" : ""}${amps.toLocaleString()} mA` : "—"}</span></div>
            <div class="info-row"><span class="k">Design capacity</span><span class="v">${b.design_capacity ? b.design_capacity.toLocaleString() + " mAh" : "—"}</span></div>
            <div class="info-row"><span class="k">Full charge capacity</span><span class="v">${b.full_capacity ? b.full_capacity.toLocaleString() + " mAh" : "—"}</span></div>
          </div>
        </div>
      </div>
    </div>`;
  };
  const load = () =>
    call("battery", dev.udid)
      .then((d) => { S.cache[key] = d; paint(); })
      .catch((e) => { if (!S.cache[key] || S.cache[key].error) { S.cache[key] = { error: e.message }; paint(); } });
  paint();
  load();
  S.timer = setInterval(() => { if (alive(token)) load(); }, 5000);
}

// ------------------------------------------------------------------ apps

function viewApps(el, dev, token) {
  const key = cacheKey(dev.udid, "apps");
  const icons = (S.icons[dev.udid] = S.icons[dev.udid] || {});

  el.innerHTML = `<div class="toolbar">
      <div class="search">${icon("search")}<input class="input" id="app-q" placeholder="Search apps" value="${esc(S.apps.query)}"></div>
      <select class="input" id="app-sort">
        <option value="name" ${S.apps.sort === "name" ? "selected" : ""}>Sort by name</option>
        <option value="size" ${S.apps.sort === "size" ? "selected" : ""}>Sort by size</option>
      </select>
      <span class="spacer"></span>
      <span class="muted small" id="app-count"></span>
      <button class="btn ghost icon" id="app-refresh" title="Refresh">${icon("refresh")}</button>
      <button class="btn primary" id="app-install">${icon("plus")}Install App (.ipa)</button>
    </div>
    <div id="app-list"></div>`;

  const listEl = $("#app-list", el);

  const paintList = () => {
    if (!alive(token)) return;
    const apps = S.cache[key];
    if (!apps) { listEl.innerHTML = loadingHTML("Reading installed apps…"); return; }
    if (apps.error) { listEl.innerHTML = errorHTML(apps.error); $("#retry", listEl).onclick = () => { delete S.cache[key]; load(); }; return; }
    const q = S.apps.query.trim().toLowerCase();
    let rows = apps.filter((a) => !q || a.name.toLowerCase().includes(q) || a.bundle.toLowerCase().includes(q));
    if (S.apps.sort === "size") rows = [...rows].sort((a, b) => b.size - a.size);
    const total = apps.reduce((n, a) => n + a.size, 0);
    $("#app-count", el).textContent = `${apps.length} apps · ${fmtBytes(total)}`;
    if (!rows.length) {
      listEl.innerHTML = `<div class="card"><div class="empty-list">${icon("apps")}<div>${q ? "No apps match your search." : "No apps installed."}</div></div></div>`;
      return;
    }
    listEl.innerHTML = `<div class="card list">${rows
      .map((a) => `<div class="list-row app-row" data-bundle="${esc(a.bundle)}">
        <div class="app-icon">${icons[a.bundle] ? `<img src="${icons[a.bundle]}" alt="">` : esc(a.name.slice(0, 1).toUpperCase())}</div>
        <div style="min-width:0"><div class="app-name">${esc(a.name)}</div><div class="app-sub">${esc(a.version ? "Version " + a.version : "")} · ${esc(a.bundle)}</div></div>
        <div class="num">${fmtBytes(a.app_size)}<span class="faint">App</span></div>
        <div class="num col-data">${fmtBytes(a.data_size)}<span class="faint">Documents & data</span></div>
        <div><button class="btn sm danger" data-uninstall="${esc(a.bundle)}">${icon("trash")}Delete</button></div>
      </div>`)
      .join("")}</div>`;
    $$("[data-uninstall]", listEl).forEach((b) =>
      b.addEventListener("click", () => uninstallApp(dev, apps.find((a) => a.bundle === b.dataset.uninstall), key, paintList))
    );
  };

  const loadIcons = async () => {
    const apps = S.cache[key];
    if (!Array.isArray(apps)) return;
    const missing = apps.map((a) => a.bundle).filter((b) => !(b in icons));
    for (let i = 0; i < missing.length && alive(token); i += 20) {
      const chunk = missing.slice(i, i + 20);
      try {
        const got = await call("app_icons", dev.udid, chunk);
        for (const b of chunk) icons[b] = got[b] || null;
        if (alive(token)) {
          for (const b of chunk) {
            if (!got[b]) continue;
            const cell = $(`.app-row[data-bundle="${CSS.escape(b)}"] .app-icon`, listEl);
            if (cell) cell.innerHTML = `<img src="${got[b]}" alt="">`;
          }
        }
      } catch {
        break;
      }
    }
  };

  const load = () => {
    paintList();
    call("apps", dev.udid)
      .then((apps) => { S.cache[key] = apps; paintList(); loadIcons(); })
      .catch((e) => { S.cache[key] = { error: e.message }; paintList(); });
  };

  $("#app-q", el).addEventListener("input", (e) => { S.apps.query = e.target.value; paintList(); });
  $("#app-sort", el).addEventListener("change", (e) => { S.apps.sort = e.target.value; paintList(); });
  $("#app-refresh", el).addEventListener("click", () => { delete S.cache[key]; load(); });
  $("#app-install", el).addEventListener("click", () => installApp(dev));

  if (S.cache[key] && !S.cache[key].error) { paintList(); loadIcons(); } else load();
}

async function uninstallApp(dev, app, key, repaint) {
  if (!app) return;
  const ok = await confirmModal({
    title: `Delete “${app.name}”?`,
    body: `This removes the app and all of its data (${fmtBytes(app.size)}) from ${dev.name}. This can't be undone.`,
    ok: "Delete App",
    danger: true,
  });
  if (!ok) return;
  const btn = $(`[data-uninstall="${CSS.escape(app.bundle)}"]`);
  if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spinner" style="width:14px;height:14px;border-width:2px"></span>Deleting`; }
  try {
    await call("uninstall", dev.udid, app.bundle);
    const apps = S.cache[key];
    if (Array.isArray(apps)) S.cache[key] = apps.filter((a) => a.bundle !== app.bundle);
    delete S.cache[cacheKey(dev.udid, "storage")];
    toast(`${app.name} was deleted`, "check");
  } catch (e) {
    toast(e.message, "alert", true);
  }
  repaint();
}

async function installApp(dev) {
  try {
    const job = await call("install_ipa", dev.udid);
    if (job) onJob(job);
  } catch (e) {
    toast(e.message, "alert", true);
  }
}

// ------------------------------------------------------------------ files

function viewFiles(el, dev, token) {
  const F = S.files;

  const crumbs = () => {
    const parts = F.path.split("/").filter(Boolean);
    let acc = "";
    const items = [`<button class="crumb ${parts.length ? "" : "current"}" data-path="/">${esc(dev.name)}</button>`];
    parts.forEach((p, i) => {
      acc += "/" + p;
      items.push(`<span class="crumb-sep">${icon("chevron")}</span><button class="crumb ${i === parts.length - 1 ? "current" : ""}" data-path="${esc(acc)}">${esc(p)}</button>`);
    });
    return items.join("");
  };

  const paint = (data, error) => {
    if (!alive(token)) return;
    const sel = F.selected.size;
    el.innerHTML = `<div class="toolbar">
        <button class="btn ghost icon" id="f-up" title="Up one level" ${F.path === "/" ? "disabled" : ""}>${icon("up")}</button>
        <div class="crumbs">${crumbs()}</div>
        <span class="spacer"></span>
        <button class="btn ghost icon" id="f-refresh" title="Refresh">${icon("refresh")}</button>
        <button class="btn" id="f-upload">${icon("upload")}Upload Here</button>
        <button class="btn primary" id="f-download" ${sel ? "" : "disabled"}>${icon("download")}Copy to PC${sel ? ` (${sel})` : ""}</button>
      </div>
      <div class="card" style="padding:6px 8px">${
        error
          ? errorHTML(error).replace('class="card"', "")
          : !data
          ? loadingHTML()
          : !data.entries.length
          ? `<div class="empty-list">${icon("folder")}<div>This folder is empty.</div></div>`
          : `<table class="file-table">
              <thead><tr><th style="width:34px"><input type="checkbox" id="f-all" ${sel && sel === data.entries.length ? "checked" : ""}></th><th>Name</th><th class="num" style="width:120px">Size</th><th style="width:200px">Modified</th></tr></thead>
              <tbody>${data.entries
                .map((e) => `<tr class="${F.selected.has(e.path) ? "selected" : ""}" data-path="${esc(e.path)}" data-dir="${e.dir ? 1 : 0}">
                  <td><input type="checkbox" data-check ${F.selected.has(e.path) ? "checked" : ""}></td>
                  <td><span class="fname">${e.dir ? icon("folder", "folder") : icon("file")}${esc(e.name)}</span></td>
                  <td class="num muted">${e.dir ? "—" : fmtBytes(e.size)}</td>
                  <td class="muted">${fmtDate(e.modified)}</td>
                </tr>`)
                .join("")}</tbody>
            </table>`
      }</div>
      <div class="faint small" style="margin-top:12px">This is your device's shared media area (photos in DCIM, downloads, books and more). App data isn't shown here.</div>`;

    $("#f-up", el).onclick = () => open(F.path.split("/").slice(0, -1).join("/") || "/");
    $("#f-refresh", el).onclick = () => load();
    $("#f-upload", el).onclick = async () => {
      try { const job = await call("upload", dev.udid, F.path); if (job) onJob(job, () => load()); } catch (e) { toast(e.message, "alert", true); }
    };
    $("#f-download", el).onclick = async () => {
      try { const job = await call("download", dev.udid, [...F.selected]); if (job) onJob(job); } catch (e) { toast(e.message, "alert", true); }
    };
    $$(".crumb", el).forEach((b) => (b.onclick = () => open(b.dataset.path)));
    $("#f-all", el)?.addEventListener("change", (e) => {
      F.selected = new Set(e.target.checked ? data.entries.map((x) => x.path) : []);
      paint(data);
    });
    $$("tbody tr", el).forEach((tr) => {
      const path = tr.dataset.path;
      const toggle = () => {
        F.selected.has(path) ? F.selected.delete(path) : F.selected.add(path);
        paint(data);
      };
      $("[data-check]", tr).addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
      tr.addEventListener("click", () => (tr.dataset.dir === "1" ? open(path) : toggle()));
    });
    if (error) $("#retry", el).onclick = () => load();
  };

  const open = (path) => {
    F.path = path || "/";
    F.selected = new Set();
    load();
  };

  const load = () => {
    paint(null);
    const want = F.path;
    call("list_dir", dev.udid, want)
      .then((data) => { if (F.path === want) paint(data); })
      .catch((e) => { if (F.path === want) paint(null, e.message); });
  };

  load();
}

// ------------------------------------------------------------------ photos

function viewPhotos(el, dev) {
  const br = S.cache[cacheKey(dev.udid, "storage")];
  const job = [...S.jobs.values()].find((j) => j.kind === "photos" && j.udid === dev.udid && j.status === "running");
  el.innerHTML = `<div class="stack" style="max-width:860px">
    <div class="card" style="padding:28px">
      <div class="photo-hero">
        <div>
          <div class="card-title" style="font-size:18px;margin-bottom:6px">Copy your photos and videos to this PC</div>
          <div class="muted">Everything in your Camera Roll is copied in full quality to a folder you choose.${br && br.photos ? ` About <b>${fmtBytes(br.photos)}</b> on this device.` : ""}</div>
          <ul class="checks">
            <li>${icon("check")}Original files, exactly as on your device (HEIC, JPG, PNG, MOV)</li>
            <li>${icon("check")}Run it again anytime: photos you already copied are skipped</li>
            <li>${icon("check")}Keeps your device's folder layout so nothing gets mixed up</li>
          </ul>
          <div class="row" style="margin-top:22px">
            <button class="btn primary" id="p-export" ${job ? "disabled" : ""}>${icon("download")}${job ? "Exporting…" : "Export Photos & Videos"}</button>
            <button class="btn" id="p-browse">${icon("folder")}Browse DCIM Folder</button>
          </div>
        </div>
        <div class="photo-stack"><div></div><div></div><div></div></div>
      </div>
    </div>
    <div class="card">
      <div class="card-title">Good to know</div>
      <div class="muted small">If <b>iCloud Photos</b> is on with “Optimize iPhone Storage”, only the photos actually stored on the device can be copied. Keep the device unlocked during a large export for the best speed.</div>
    </div>
  </div>`;
  $("#p-export", el).onclick = () => exportPhotos(dev);
  $("#p-browse", el).onclick = () => { S.files = { path: "/DCIM", selected: new Set() }; go("files"); };
}

async function exportPhotos(dev) {
  try {
    const job = await call("export_photos", dev.udid, dev.name || "iPhone");
    if (job) { onJob(job); if (S.view === "photos") render(true); }
  } catch (e) {
    toast(e.message, "alert", true);
  }
}

// ------------------------------------------------------------------ backups

function viewBackups(el, dev, token) {
  const key = cacheKey(dev.udid, "backups");
  const paint = () => {
    if (!alive(token)) return;
    const data = S.cache[key];
    const job = [...S.jobs.values()].find((j) => j.kind === "backup" && j.udid === dev.udid && j.status === "running");
    const list = data?.backups || [];
    const mine = list.find((b) => b.this_device);
    const enc = data?.will_encrypt;
    el.innerHTML = `<div class="stack" style="max-width:920px">
      <div class="card" style="padding:26px">
        <div class="backup-hero">
          <div class="bh-icon">${icon("backup")}</div>
          <div style="flex:1;min-width:0">
            <div class="card-title" style="font-size:18px;margin-bottom:4px">Back up ${esc(dev.name)} to this PC</div>
            <div class="muted">Latest backup: <b>${mine ? `${esc(relTime(mine.date))}` : "never"}</b>${mine ? ` <span class="faint">· ${fmtDate(mine.date)}</span>` : ""}</div>
          </div>
          <button class="btn primary" id="b-now" ${job ? "disabled" : ""}>${job ? `<span class="spinner" style="width:15px;height:15px;border-width:2px;border-top-color:#fff"></span>Backing Up…` : `${icon("backup")}Back Up Now`}</button>
        </div>
        <div class="notice" style="background:var(--surface-2);margin-top:20px">${icon(enc ? "lock" : "unlock")}
          <div class="small">${
            enc == null
              ? "Checking backup encryption…"
              : enc
              ? "<b>Encrypted backups are on.</b> Saved passwords, Wi-Fi settings and Health data are included. You'll need your backup password to restore."
              : "<b>Backups aren't encrypted.</b> Saved passwords and Health data won't be included. Turn on encryption from the Apple Devices app if you need them."
          }</div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Backup location</div>
        <div class="path-box">${icon("folder")}<span class="p selectable" title="${esc(data?.folder || "")}">${esc(data?.folder || "…")}</span>
          <button class="btn sm" id="b-open">${icon("openFolder")}Open</button>
          <button class="btn sm" id="b-change">Change…</button>
        </div>
      </div>

      <div class="card list" style="padding:16px 8px 8px">
        <div class="card-title" style="padding:0 12px">Backups on this PC</div>
        ${
          !data
            ? loadingHTML()
            : data.error
            ? `<div class="empty-list">${esc(data.error)}</div>`
            : !list.length
            ? `<div class="empty-list">${icon("backup")}<div>No backups in this folder yet.</div></div>`
            : list
                .map((b) => `<div class="list-row backup-row">
                  <div class="bi">${icon(isTablet(b) ? "tablet" : "phone")}</div>
                  <div style="min-width:0"><div class="app-name">${esc(b.name)}${b.this_device ? `<span class="tag">This device</span>` : ""}${b.encrypted ? `<span class="tag gray">Encrypted</span>` : ""}</div>
                    <div class="app-sub">${esc(b.model || "")}${b.ios ? ` · iOS ${esc(b.ios)}` : ""} · ${fmtDate(b.date)}</div></div>
                  <div class="num">${fmtBytes(b.size)}</div>
                  <div><button class="btn sm ghost" data-open="${esc(b.path)}">${icon("openFolder")}Show</button></div>
                </div>`)
                .join("")
        }
      </div>
    </div>`;
    $("#b-now", el).onclick = () => startBackup(dev);
    $("#b-open", el).onclick = async () => {
      try { await call("open_path", data.folder); } catch (e) { toast("No backups have been saved to this folder yet.", "alert", true); }
    };
    $("#b-change", el).onclick = async () => {
      try { const f = await call("change_backup_folder"); if (f) { delete S.cache[key]; load(); } } catch (e) { toast(e.message, "alert", true); }
    };
    $$("[data-open]", el).forEach((b) => (b.onclick = () => call("open_path", b.dataset.open).catch((e) => toast(e.message, "alert", true))));
  };
  const load = () => {
    paint();
    call("backups", dev.udid)
      .then((d) => { S.cache[key] = d; paint(); })
      .catch((e) => { S.cache[key] = { error: e.message, backups: [] }; paint(); });
  };
  if (S.cache[key]) paint(); else load();
}

async function startBackup(dev) {
  const running = [...S.jobs.values()].find((j) => j.kind === "backup" && j.udid === dev.udid && j.status === "running");
  if (running) return toast("A backup is already running", "backup");
  try {
    const job = await call("backup", dev.udid);
    onJob(job);
    if (S.view === "backups") render(true);
  } catch (e) {
    toast(e.message, "alert", true);
  }
}

// ------------------------------------------------------------------ console

function viewConsole(el, dev) {
  const C = S.console;
  el.innerHTML = `<div class="console-wrap">
    <div class="toolbar">
      <button class="btn ${C.running ? "" : "primary"}" id="c-toggle">${C.running ? `${icon("stop")}Stop` : `${icon("play")}Start Live Log`}</button>
      ${C.running ? `<span class="row small muted"><span class="live-dot"></span>Live</span>` : ""}
      <div class="search">${icon("search")}<input class="input" id="c-filter" placeholder="Filter (process, text…)" value="${esc(C.filter)}"></div>
      <label class="row small muted" style="cursor:pointer"><input type="checkbox" id="c-follow" ${C.follow ? "checked" : ""} style="accent-color:var(--accent)">Auto-scroll</label>
      <span class="spacer"></span>
      <span class="small faint" id="c-count"></span>
      <button class="btn ghost" id="c-clear">${icon("trash")}Clear</button>
      <button class="btn" id="c-save">${icon("download")}Save</button>
    </div>
    <div class="console" id="console"></div>
  </div>`;
  rebuildConsole();
  $("#c-toggle", el).onclick = () => (C.running ? stopConsole() : startConsole(dev));
  $("#c-filter", el).oninput = (e) => { C.filter = e.target.value; rebuildConsole(); };
  $("#c-follow", el).onchange = (e) => { C.follow = e.target.checked; };
  $("#c-clear", el).onclick = () => { C.lines = []; rebuildConsole(); };
  $("#c-save", el).onclick = async () => {
    try { const p = await call("console_save", C.lines.join("\n")); if (p) toast("Log saved", "check"); } catch (e) { toast(e.message, "alert", true); }
  };
}

const LINE_RE = /^(\w{3}\s+\d+\s[\d:]+)\s(\S+)\s([^\[\s]+)(\[\d+\])?(.*)$/;

function lineNode(text) {
  const div = document.createElement("div");
  if (/<(Error|Fault)>/.test(text)) div.className = "ln-err";
  else if (/<Warning>/.test(text)) div.className = "ln-warn";
  const m = LINE_RE.exec(text);
  if (m) {
    div.append(`${m[1]} `);
    const proc = document.createElement("span");
    proc.className = "ln-proc";
    proc.textContent = m[3] + (m[4] || "");
    div.append(proc, m[5]);
  } else {
    div.textContent = text;
  }
  return div;
}

function rebuildConsole() {
  const box = $("#console");
  if (!box) return;
  const C = S.console;
  const f = C.filter.trim().toLowerCase();
  const lines = f ? C.lines.filter((l) => l.toLowerCase().includes(f)) : C.lines;
  box.replaceChildren();
  if (!lines.length) {
    const p = document.createElement("div");
    p.className = "placeholder";
    p.textContent = C.running ? "Waiting for messages from the device…" : "Press “Start Live Log” to stream your device's system log in real time.";
    box.append(p);
  } else {
    const frag = document.createDocumentFragment();
    lines.slice(-3000).forEach((l) => frag.append(lineNode(l)));
    box.append(frag);
  }
  const count = $("#c-count");
  if (count) count.textContent = C.lines.length ? `${C.lines.length.toLocaleString()} lines` : "";
  if (C.follow) box.scrollTop = box.scrollHeight;
}

function onConsole(p) {
  const C = S.console;
  if (p.udid !== C.udid || !C.running) return;
  C.lines.push(...p.lines);
  if (C.lines.length > 5000) C.lines.splice(0, C.lines.length - 5000);
  if (p.error) {
    C.running = false;
    toast(`Live log stopped: ${p.error}`, "alert", true);
    if (S.view === "console") render(true);
    return;
  }
  const box = $("#console");
  if (!box || S.view !== "console") return;
  const f = C.filter.trim().toLowerCase();
  const fresh = f ? p.lines.filter((l) => l.toLowerCase().includes(f)) : p.lines;
  if (box.firstChild && box.firstChild.className === "placeholder" && fresh.length) box.replaceChildren();
  const frag = document.createDocumentFragment();
  fresh.forEach((l) => frag.append(lineNode(l)));
  box.append(frag);
  while (box.childNodes.length > 3000) box.firstChild.remove();
  const count = $("#c-count");
  if (count) count.textContent = `${C.lines.length.toLocaleString()} lines`;
  if (C.follow) box.scrollTop = box.scrollHeight;
}

async function startConsole(dev) {
  const C = S.console;
  C.udid = dev.udid;
  C.running = true;
  render(true);
  try {
    await call("console_start", dev.udid);
  } catch (e) {
    C.running = false;
    toast(e.message, "alert", true);
    render(true);
  }
}

function stopConsole(silent = false) {
  S.console.running = false;
  call("console_stop").catch(() => {});
  if (!silent && S.view === "console") render(true);
}

// ------------------------------------------------------------------ tools

function viewTools(el, dev) {
  const tools = [
    ["restart", "restart", "Restart", "Turn the device off and back on.", "warn"],
    ["shutdown", "power", "Shut Down", "Power the device off completely.", "warn"],
    ["sleep", "moon", "Lock Screen", "Put the device to sleep and lock it.", ""],
    ["wallpaper", "photo", "Save Wallpaper", "Save the current home screen wallpaper as a PNG.", "accent"],
    ["crash", "bug", "Export Crash Logs", "Copy crash and diagnostic reports to a folder.", "accent"],
    ["console", "console", "Live System Log", "Watch what the device is doing in real time.", "accent"],
    ["battery", "battery", "Battery Health", "Health, charge cycles, temperature and more.", ""],
    ["backups", "openFolder", "Open Backups Folder", "See the backups saved on this PC.", ""],
  ];
  el.innerHTML = `<div class="grid cols-3">${tools
    .map(([id, ic, title, desc, tone]) => `<button class="card tool ${tone}" data-tool="${id}">
      <div class="t-icon">${icon(ic)}</div><div><div class="t-title">${title}</div><div class="t-desc">${desc}</div></div>
    </button>`)
    .join("")}</div>`;
  $$("[data-tool]", el).forEach((b) => b.addEventListener("click", () => runTool(dev, b.dataset.tool)));
}

async function runTool(dev, id) {
  try {
    if (id === "restart" || id === "shutdown" || id === "sleep") {
      const text = {
        restart: [`Restart ${dev.name}?`, "The device will turn off and back on. Anything running on it will close.", "Restart"],
        shutdown: [`Shut down ${dev.name}?`, "The device will power off. Turn it back on with its side button.", "Shut Down"],
        sleep: [`Lock ${dev.name}?`, "The screen turns off and the device locks.", "Lock"],
      }[id];
      const ok = await confirmModal({ title: text[0], body: text[1], ok: text[2], danger: id !== "sleep" });
      if (!ok) return;
      await call("power", dev.udid, id);
      toast(id === "sleep" ? "Device locked" : id === "restart" ? "Restarting…" : "Shutting down…", "check");
    } else if (id === "wallpaper") {
      const path = await call("save_wallpaper", dev.udid, dev.name || "iPhone");
      if (path) toast("Wallpaper saved", "check");
    } else if (id === "crash") {
      const job = await call("crash_logs", dev.udid);
      if (job) onJob(job);
    } else if (id === "console") {
      go("console");
    } else if (id === "battery") {
      go("battery");
    } else if (id === "backups") {
      const st = await call("get_state");
      await call("open_path", st.backup_dir).catch(() => toast("No backups have been saved yet.", "alert", true));
    }
  } catch (e) {
    toast(e.message, "alert", true);
  }
}

// ------------------------------------------------------------------ jobs

const jobDone = new Map(); // job id -> callback when it finishes

function onJob(job, whenDone) {
  if (!job) return;
  if (whenDone) jobDone.set(job.id, whenDone);
  const prev = S.jobs.get(job.id);
  S.jobs.set(job.id, { ...(prev || {}), ...job });
  const finished = job.status !== "running" && (!prev || prev.status === "running");
  if (finished) {
    const cb = jobDone.get(job.id);
    jobDone.delete(job.id);
    if (job.status === "done") {
      if (job.kind === "backup") delete S.cache[cacheKey(job.udid, "backups")];
      if (job.kind === "install") {
        delete S.cache[cacheKey(job.udid, "apps")];
        delete S.cache[cacheKey(job.udid, "storage")];
      }
      cb && cb();
      if (["backups", "apps", "photos"].includes(S.view)) render(true);
      setTimeout(() => dismissJob(job.id), 15000);
    } else if (S.view === "backups" || S.view === "photos") {
      render(true);
    }
  }
  renderJobs();
}

function dismissJob(id) {
  const job = S.jobs.get(id);
  if (job && job.status !== "running") {
    S.jobs.delete(id);
    renderJobs();
  }
}

function renderJobs() {
  const box = $("#jobs");
  const jobs = [...S.jobs.values()].slice(-4);
  box.innerHTML = jobs
    .map((j) => {
      const running = j.status === "running";
      const head = running
        ? `<div class="spinner" style="width:16px;height:16px;border-width:2px"></div>`
        : j.status === "done"
        ? `<span class="ok-icon">${icon("checkCircle")}</span>`
        : `<span class="err-icon">${icon("alert")}</span>`;
      const bar = running
        ? `<div class="bar ${j.progress == null ? "indeterminate" : ""}"><span style="width:${j.progress ?? 0}%"></span></div>`
        : "";
      const actions = running
        ? ""
        : `<div class="job-actions">${j.path ? `<button class="btn sm" data-jopen="${esc(j.path)}">${icon("openFolder")}Show in Folder</button>` : ""}</div>`;
      return `<div class="job ${esc(j.status)}">
        <div class="job-head">${head}<div class="job-title">${esc(j.title)}</div>
          <button class="mini-btn" data-${running ? "jcancel" : "jclose"}="${esc(j.id)}" title="${running ? "Cancel" : "Dismiss"}">${icon("x")}</button>
        </div>
        <div class="job-msg">${esc(j.message || "")}</div>${bar}${actions}
      </div>`;
    })
    .join("");
  $$("[data-jcancel]", box).forEach((b) =>
    (b.onclick = async () => {
      const ok = await confirmModal({ title: "Cancel this task?", body: "What's already been copied stays where it is.", ok: "Cancel Task", cancel: "Keep Going", danger: true });
      if (ok) call("cancel_job", b.dataset.jcancel).catch(() => {});
    })
  );
  $$("[data-jclose]", box).forEach((b) => (b.onclick = () => dismissJob(b.dataset.jclose)));
  $$("[data-jopen]", box).forEach((b) => (b.onclick = () => call("open_path", b.dataset.jopen).catch((e) => toast(e.message, "alert", true))));
}

// ------------------------------------------------------------------ toasts & modals

function toast(text, ic = "check", error = false) {
  const el = document.createElement("div");
  el.className = `toast ${error ? "error" : ""}`;
  el.innerHTML = `${icon(ic)}<span>${esc(text)}</span>`;
  $("#toasts").append(el);
  setTimeout(() => {
    el.style.transition = "opacity .25s";
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 260);
  }, error ? 5200 : 2600);
}

function confirmModal({ title, body, ok = "Continue", cancel = "Cancel", danger = false }) {
  return new Promise((resolve) => {
    const root = $("#modal-root");
    root.innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">
      <h3>${esc(title)}</h3><p>${esc(body)}</p>
      <div class="modal-actions"><button class="btn" data-no>${esc(cancel)}</button><button class="btn ${danger ? "danger-solid" : "primary"}" data-yes>${esc(ok)}</button></div>
    </div></div>`;
    const done = (v) => { root.innerHTML = ""; document.removeEventListener("keydown", onKey); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") done(false); if (e.key === "Enter") done(true); };
    document.addEventListener("keydown", onKey);
    $("[data-no]", root).onclick = () => done(false);
    $("[data-yes]", root).onclick = () => done(true);
    $(".modal-backdrop", root).onclick = (e) => { if (e.target.classList.contains("modal-backdrop")) done(false); };
    $("[data-yes]", root).focus();
  });
}

// ------------------------------------------------------------------ startup

document.addEventListener("contextmenu", (e) => {
  if (!e.target.closest("input, textarea, .selectable, .console")) e.preventDefault();
});

async function start() {
  if (S.started) return;
  S.started = true;
  try {
    const st = await call("get_state");
    S.version = st.version;
    S.demo = st.demo;
    applyState(st);
  } catch (e) {
    toast(e.message, "alert", true);
  }
  render(true);
}

window.addEventListener("pywebviewready", start);
if (window.pywebview && window.pywebview.api && window.pywebview.api.get_state) start();
render(true);
