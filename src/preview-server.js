import http from 'node:http';
import { read, norm } from './lib.js';
import {
  cleanCreatorName,
  buildVideoLabSubject,
  buildVideoLabTextEmail,
  buildVideoLabHtmlEmail
} from './creator-utils.js';
import {
  cleanStoreName,
  buildEcommerceSubject,
  buildEcommerceTextEmail,
  buildEcommerceHtmlEmail
} from './ecommerce-utils.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

function safeReadArray(file) {
  try {
    const data = read(file);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function getOverviewData() {
  const prospects = safeReadArray('data/prospects.json');
  const sendLog = safeReadArray('data/send-log.json');
  const queue = safeReadArray('data/approval-queue.json');
  const suppression = safeReadArray('data/suppression.json');

  const sentSet = new Set(
    sendLog.filter(x => x.status === 'sent').map(x => norm(x.email))
  );
  const suppressedSet = new Set(
    suppression.map(x => norm(typeof x === 'string' ? x : x.email))
  );

  let sentCount = 0;
  let readyCount = 0;
  let reviewCount = 0;
  let errorCount = 0;
  let creatorCount = 0;
  let ecommerceCount = 0;

  for (const p of prospects) {
    const aud = p.audience === 'creator' ? 'creator' : 'ecommerce';
    if (aud === 'creator') creatorCount += 1;
    else ecommerceCount += 1;

    if (p.status === 'sent' || sentSet.has(norm(p.email))) {
      sentCount += 1;
    } else if (p.status === 'new' && p.eligible === true && !suppressedSet.has(norm(p.email))) {
      readyCount += 1;
    } else if (p.status === 'review_required') {
      reviewCount += 1;
    } else if (p.status === 'error') {
      errorCount += 1;
    }
  }

  const recentProspects = [...prospects]
    .reverse()
    .slice(0, 120)
    .map(p => ({
      id: p.id,
      email: p.email,
      audience: p.audience === 'creator' ? 'creator' : 'ecommerce',
      creatorType: p.creatorType || 'creator',
      name: p.creatorName || p.storeName || '',
      url: p.creatorUrl || p.storeUrl || '',
      status: p.status || 'new',
      eligible: Boolean(p.eligible),
      discoveredAt: p.discoveredAt || '',
      lastSentAt: p.lastSentAt || ''
    }));

  return {
    counts: {
      total: prospects.length,
      sent: sentCount,
      ready: readyCount,
      review: reviewCount,
      errors: errorCount,
      queued: queue.length,
      suppressed: suppressedSet.size,
      creators: creatorCount,
      ecommerce: ecommerceCount
    },
    prospects: recentProspects
  };
}

function buildPreviewPayload(params) {
  const audience = params.get('audience') === 'ecommerce' ? 'ecommerce' : 'creator';
  const creatorType = params.get('type') || 'youtuber';
  const rawName = params.get('name') || '';
  const url = params.get('url') || '';
  const email = params.get('email') || '';

  if (audience === 'ecommerce') {
    const resolvedName = cleanStoreName(rawName || 'Wishbones Pet Boutique', url || 'https://wishbonespet.com');
    const subject = buildEcommerceSubject(resolvedName);
    const text = buildEcommerceTextEmail(resolvedName);
    const html = buildEcommerceHtmlEmail(resolvedName, subject);
    return { audience, creatorType: 'ecommerce', resolvedName, subject, text, html };
  }

  const resolvedName = cleanCreatorName(rawName, url, email);
  const subject = buildVideoLabSubject(resolvedName, creatorType);
  const text = buildVideoLabTextEmail(resolvedName, creatorType);
  const html = buildVideoLabHtmlEmail(resolvedName, subject, creatorType);
  return { audience, creatorType, resolvedName, subject, text, html };
}

function renderAppHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Quvirl Outreach Studio</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #f6f7f9;
      --surface: #ffffff;
      --surface-muted: #f9fafb;
      --border: #e5e7eb;
      --border-subtle: #f1f5f9;
      --text: #111827;
      --text-secondary: #4b5563;
      --text-muted: #6b7280;
      --accent: #111827;
      --accent-hover: #1f2937;
      --link: #2563eb;
      --green: #16a34a;
      --amber: #d97706;
      --red: #dc2626;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--text);
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .mono {
      font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
      font-variant-numeric: tabular-nums;
    }
    .tnum { font-variant-numeric: tabular-nums; }
    .app-shell {
      display: grid;
      grid-template-columns: 256px minmax(0, 1fr);
      min-height: 100vh;
    }
    .sidebar {
      background: var(--surface);
      border-right: 1px solid var(--border);
      padding: 20px 16px;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 8px;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: var(--text);
      text-decoration: none;
      white-space: nowrap;
    }
    .brand-mark {
      width: 24px;
      height: 24px;
      border-radius: 6px;
      background: #111827;
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 700;
      flex-shrink: 0;
    }
    .nav-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .nav-btn {
      width: 100%;
      text-align: left;
      background: transparent;
      border: 0;
      border-radius: 8px;
      padding: 10px 12px;
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      color: var(--text-secondary);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      white-space: nowrap;
      transition: background 150ms ease, color 150ms ease;
    }
    .nav-btn:hover { background: var(--surface-muted); color: var(--text); }
    .nav-btn[aria-current="page"] {
      background: #f1f5f9;
      color: var(--text);
      font-weight: 600;
    }
    .nav-btn:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible {
      outline: 2px solid var(--link);
      outline-offset: 2px;
    }
    .sidebar-section {
      border-top: 1px solid var(--border-subtle);
      padding-top: 18px;
      padding-left: 8px;
      padding-right: 8px;
    }
    .sidebar-title {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-muted);
      margin: 0 0 12px 0;
    }
    .mini-stat {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      padding: 6px 0;
      font-size: 13px;
      color: var(--text-secondary);
      border-bottom: 1px solid var(--border-subtle);
    }
    .mini-stat:last-child { border-bottom: 0; }
    .mini-stat strong { color: var(--text); font-weight: 600; }

    .main-col {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .topbar {
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      padding: 14px 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
    }
    .breadcrumb {
      font-size: 14px;
      color: var(--text-muted);
      white-space: nowrap;
    }
    .breadcrumb strong { color: var(--text); font-weight: 600; }
    .btn-primary {
      background: var(--accent);
      color: #ffffff;
      border: 0;
      border-radius: 7px;
      padding: 9px 16px;
      font: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: background 150ms ease;
    }
    .btn-primary:hover { background: var(--accent-hover); }

    .content {
      padding: 24px 28px 40px;
      max-width: 1180px;
      width: 100%;
    }
    .kpi-strip {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      margin-bottom: 24px;
    }
    .kpi {
      padding: 16px 20px;
      border-right: 1px solid var(--border);
    }
    .kpi:last-child { border-right: 0; }
    .kpi-label {
      font-size: 12px;
      font-weight: 500;
      color: var(--text-muted);
      margin-bottom: 6px;
    }
    .kpi-value {
      font-size: 24px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: var(--text);
    }
    .kpi-sub {
      font-size: 12px;
      color: var(--text-muted);
      margin-top: 4px;
    }

    .panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
    }
    .toolbar {
      padding: 16px 20px;
      border-bottom: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .segmented {
      display: inline-flex;
      background: #f1f5f9;
      padding: 3px;
      border-radius: 8px;
      gap: 2px;
    }
    .seg-btn {
      border: 0;
      background: transparent;
      color: var(--text-secondary);
      font: inherit;
      font-size: 13px;
      font-weight: 500;
      padding: 6px 12px;
      border-radius: 6px;
      cursor: pointer;
      white-space: nowrap;
      transition: background 150ms ease, color 150ms ease;
    }
    .seg-btn[aria-pressed="true"] {
      background: #ffffff;
      color: var(--text);
      font-weight: 600;
      box-shadow: 0 1px 2px rgba(0,0,0,0.06);
    }
    .controls-row {
      padding: 14px 20px;
      border-bottom: 1px solid var(--border-subtle);
      background: var(--surface-muted);
      display: grid;
      grid-template-columns: 180px minmax(180px, 1fr) minmax(200px, 1fr);
      gap: 12px;
      align-items: end;
    }
    .field label {
      display: block;
      font-size: 12px;
      font-weight: 500;
      color: var(--text-muted);
      margin-bottom: 5px;
    }
    .field input, .field select {
      width: 100%;
      height: 38px;
      border: 1px solid var(--border);
      border-radius: 7px;
      background: #ffffff;
      padding: 0 11px;
      font: inherit;
      font-size: 13px;
      color: var(--text);
    }
    .meta-bar {
      padding: 14px 20px;
      border-bottom: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
      font-size: 13px;
    }
    .subject-line {
      color: var(--text);
      font-weight: 600;
    }
    .meta-muted {
      color: var(--text-muted);
      font-size: 12px;
    }
    .preview-stage {
      background: #eef1f5;
      padding: 24px 16px;
      display: flex;
      justify-content: center;
    }
    .preview-frame {
      width: 100%;
      max-width: 720px;
      height: 760px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: #f6f7f9;
      transition: max-width 200ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .preview-frame.mobile {
      max-width: 390px;
      height: 844px;
    }
    .text-preview {
      width: 100%;
      max-width: 720px;
      background: #ffffff;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 24px;
      margin: 0;
      white-space: pre-wrap;
      font-size: 13px;
      line-height: 1.65;
      color: var(--text);
    }

    .table-wrap { overflow-x: auto; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    th {
      text-align: left;
      padding: 11px 16px;
      font-size: 12px;
      font-weight: 600;
      color: var(--text-muted);
      border-bottom: 1px solid var(--border);
      background: var(--surface-muted);
      white-space: nowrap;
    }
    td {
      padding: 11px 16px;
      border-bottom: 1px solid var(--border-subtle);
      color: var(--text-secondary);
      vertical-align: middle;
    }
    tr:hover td { background: var(--surface-muted); }
    .cell-primary { color: var(--text); font-weight: 500; }
    .status-sent { color: var(--green); font-weight: 600; }
    .status-new { color: var(--link); font-weight: 600; }
    .status-review { color: var(--amber); font-weight: 600; }
    .status-error { color: var(--red); font-weight: 600; }
    .link-btn {
      background: transparent;
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 5px 10px;
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      color: var(--text);
      cursor: pointer;
      white-space: nowrap;
    }
    .link-btn:hover { background: #f3f4f6; }
    .hidden { display: none !important; }
    .empty-state {
      padding: 40px 24px;
      text-align: center;
      color: var(--text-muted);
      font-size: 14px;
    }

    @media (max-width: 900px) {
      .app-shell { grid-template-columns: 1fr; }
      .sidebar {
        border-right: 0;
        border-bottom: 1px solid var(--border);
        padding: 14px 16px;
        gap: 12px;
      }
      .sidebar-section { display: none; }
      .nav-group { flex-direction: row; }
      .nav-btn { width: auto; }
      .topbar { padding: 12px 16px; }
      .content { padding: 16px; }
      .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .kpi:nth-child(2) { border-right: 0; }
      .kpi:nth-child(1), .kpi:nth-child(2) { border-bottom: 1px solid var(--border); }
      .controls-row { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="app-shell">
    <aside class="sidebar">
      <a href="/" class="brand">
        <span class="brand-mark" aria-hidden="true">Q</span>
        <span>Quvirl</span>
      </a>

      <nav class="nav-group" aria-label="Workspace navigation">
        <button type="button" class="nav-btn" id="nav-preview" aria-current="page">
          <span>Email Preview</span>
        </button>
        <button type="button" class="nav-btn" id="nav-queue">
          <span>Campaign Queue</span>
          <span class="tnum" id="nav-queue-count">0</span>
        </button>
      </nav>

      <div class="sidebar-section">
        <h2 class="sidebar-title">Audience Split</h2>
        <div class="mini-stat"><span>Creators</span><strong class="tnum" id="stat-creators">0</strong></div>
        <div class="mini-stat"><span>E-commerce</span><strong class="tnum" id="stat-ecommerce">0</strong></div>
        <div class="mini-stat"><span>Suppressed</span><strong class="tnum" id="stat-suppressed">0</strong></div>
        <div class="mini-stat"><span>SMTP Relay</span><strong class="mono">Mailjet</strong></div>
      </div>
    </aside>

    <div class="main-col">
      <header class="topbar">
        <div class="breadcrumb">Quvirl / <strong id="page-crumb">Email Preview</strong></div>
        <button type="button" class="btn-primary" id="refresh-btn">Refresh Data</button>
      </header>

      <main class="content">
        <section class="kpi-strip" aria-label="Campaign metrics">
          <div class="kpi">
            <div class="kpi-label">Sent Emails</div>
            <div class="kpi-value tnum" id="kpi-sent">0</div>
            <div class="kpi-sub">Logged in send-log.json</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Ready to Send</div>
            <div class="kpi-value tnum" id="kpi-ready">0</div>
            <div class="kpi-sub">Approved for next Mailjet run</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Pending Review</div>
            <div class="kpi-value tnum" id="kpi-review">0</div>
            <div class="kpi-sub">Awaiting batch approval</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Total Prospects</div>
            <div class="kpi-value tnum" id="kpi-total">0</div>
            <div class="kpi-sub">Creators and Shopify stores</div>
          </div>
        </section>

        <!-- Email Preview View -->
        <section class="panel" id="view-preview" aria-label="Email preview studio">
          <div class="toolbar">
            <div class="segmented" role="group" aria-label="Target audience">
              <button type="button" class="seg-btn" id="aud-creator" aria-pressed="true">Creator · AI Video Lab</button>
              <button type="button" class="seg-btn" id="aud-ecommerce" aria-pressed="false">E-commerce · Dual Product</button>
            </div>

            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
              <div class="segmented" role="group" aria-label="Email format">
                <button type="button" class="seg-btn" id="fmt-html" aria-pressed="true">HTML</button>
                <button type="button" class="seg-btn" id="fmt-text" aria-pressed="false">Plain Text</button>
              </div>
              <div class="segmented" role="group" aria-label="Viewport width">
                <button type="button" class="seg-btn" id="vp-desktop" aria-pressed="true">Desktop</button>
                <button type="button" class="seg-btn" id="vp-mobile" aria-pressed="false">Mobile</button>
              </div>
            </div>
          </div>

          <div class="controls-row">
            <div class="field" id="creator-type-field">
              <label for="creator-type">Creator Type</label>
              <select id="creator-type">
                <option value="youtuber">YouTuber</option>
                <option value="podcaster">Podcaster</option>
                <option value="streamer">Streamer (Twitch / Kick)</option>
                <option value="influencer">Influencer</option>
                <option value="clipper">Short-form Clipper</option>
                <option value="creator">General Creator</option>
              </select>
            </div>
            <div class="field">
              <label for="recipient-name">Scraped Name or Title (test fallback)</label>
              <input id="recipient-name" type="text" placeholder="Leave blank for Hi there, or test a title" />
            </div>
            <div class="field">
              <label for="recipient-url">Source URL (optional)</label>
              <input id="recipient-url" type="text" placeholder="https://youtube.com/@channel" />
            </div>
          </div>

          <div class="meta-bar">
            <div>
              <span class="meta-muted">Subject: </span>
              <span class="subject-line" id="preview-subject">Loading preview...</span>
            </div>
            <div class="meta-muted">
              Resolved Greeting Name: <strong style="color: var(--text);" id="resolved-name">Fallback ("Hi there,")</strong>
            </div>
          </div>

          <div class="preview-stage">
            <iframe id="preview-iframe" class="preview-frame" title="Rendered HTML email preview"></iframe>
            <pre id="preview-text" class="text-preview mono hidden"></pre>
          </div>
        </section>

        <!-- Campaign Queue View -->
        <section class="panel hidden" id="view-queue" aria-label="Campaign queue">
          <div class="toolbar">
            <div class="segmented" role="group" aria-label="Status filter">
              <button type="button" class="seg-btn" data-status="all" aria-pressed="true">All</button>
              <button type="button" class="seg-btn" data-status="new" aria-pressed="false">Ready to Send</button>
              <button type="button" class="seg-btn" data-status="sent" aria-pressed="false">Sent</button>
              <button type="button" class="seg-btn" data-status="review_required" aria-pressed="false">Pending Review</button>
            </div>
            <div class="field" style="min-width: 240px;">
              <label for="queue-search" class="hidden">Search prospects</label>
              <input id="queue-search" type="search" aria-label="Search prospects" placeholder="Filter by email or name..." />
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Recipient</th>
                  <th>Audience</th>
                  <th>Status</th>
                  <th>Source</th>
                  <th style="text-align: right;">Action</th>
                </tr>
              </thead>
              <tbody id="queue-body"></tbody>
            </table>
            <div id="queue-empty" class="empty-state hidden">No prospects match this filter.</div>
          </div>
        </section>
      </main>
    </div>
  </div>

  <script>
    const state = {
      tab: 'preview',
      audience: 'creator',
      creatorType: 'youtuber',
      format: 'html',
      viewport: 'desktop',
      name: '',
      url: '',
      email: '',
      statusFilter: 'all',
      search: '',
      prospects: []
    };

    const $ = id => document.getElementById(id);

    function setTab(tab) {
      state.tab = tab;
      $('nav-preview').setAttribute('aria-current', tab === 'preview' ? 'page' : 'false');
      $('nav-queue').setAttribute('aria-current', tab === 'queue' ? 'page' : 'false');
      $('view-preview').classList.toggle('hidden', tab !== 'preview');
      $('view-queue').classList.toggle('hidden', tab !== 'queue');
      $('page-crumb').textContent = tab === 'preview' ? 'Email Preview' : 'Campaign Queue';
    }

    async function loadOverview() {
      const res = await fetch('/api/overview');
      const data = await res.json();
      const c = data.counts;
      $('kpi-sent').textContent = c.sent.toLocaleString();
      $('kpi-ready').textContent = c.ready.toLocaleString();
      $('kpi-review').textContent = c.review.toLocaleString();
      $('kpi-total').textContent = c.total.toLocaleString();
      $('nav-queue-count').textContent = c.ready.toLocaleString();
      $('stat-creators').textContent = c.creators.toLocaleString();
      $('stat-ecommerce').textContent = c.ecommerce.toLocaleString();
      $('stat-suppressed').textContent = c.suppressed.toLocaleString();
      state.prospects = data.prospects || [];
      renderQueue();
    }

    async function loadPreview() {
      const q = new URLSearchParams({
        audience: state.audience,
        type: state.creatorType,
        name: state.name,
        url: state.url,
        email: state.email
      });
      const res = await fetch('/api/preview?' + q.toString());
      const data = await res.json();

      $('preview-subject').textContent = data.subject;
      $('resolved-name').textContent = data.resolvedName ? data.resolvedName : 'Fallback ("Hi there,")';
      $('preview-iframe').srcdoc = data.html;
      $('preview-text').textContent = data.text;

      $('preview-iframe').classList.toggle('hidden', state.format !== 'html');
      $('preview-text').classList.toggle('hidden', state.format !== 'text');
      $('preview-iframe').classList.toggle('mobile', state.viewport === 'mobile');
      $('creator-type-field').classList.toggle('hidden', state.audience !== 'creator');
    }

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function renderQueue() {
      const term = state.search.trim().toLowerCase();
      const filtered = state.prospects.filter(p => {
        if (state.statusFilter !== 'all' && p.status !== state.statusFilter) return false;
        if (!term) return true;
        return (
          String(p.email || '').toLowerCase().includes(term) ||
          String(p.name || '').toLowerCase().includes(term) ||
          String(p.creatorType || '').toLowerCase().includes(term)
        );
      });

      const tbody = $('queue-body');
      $('queue-empty').classList.toggle('hidden', filtered.length > 0);
      tbody.innerHTML = filtered.slice(0, 60).map((p, idx) => {
        const statusLabel = p.status === 'new' ? 'Ready to Send'
          : p.status === 'sent' ? 'Sent'
          : p.status === 'review_required' ? 'Pending Review'
          : p.status === 'error' ? 'Error'
          : p.status;
        const statusClass = p.status === 'sent' ? 'status-sent'
          : p.status === 'new' ? 'status-new'
          : p.status === 'error' ? 'status-error'
          : 'status-review';
        const audienceLabel = p.audience === 'creator'
          ? ('Creator · ' + (p.creatorType || 'creator'))
          : 'E-commerce';

        return '<tr>' +
          '<td><div class="cell-primary mono">' + escapeHtml(p.email) + '</div><div class="meta-muted">' + escapeHtml(p.name || 'No scraped name') + '</div></td>' +
          '<td>' + escapeHtml(audienceLabel) + '</td>' +
          '<td class="' + statusClass + '">' + escapeHtml(statusLabel) + '</td>' +
          '<td class="meta-muted" style="max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">' + escapeHtml(p.url || '—') + '</td>' +
          '<td style="text-align: right;"><button type="button" class="link-btn" data-preview-idx="' + idx + '">Preview Email</button></td>' +
        '</tr>';
      }).join('');

      tbody.querySelectorAll('[data-preview-idx]').forEach(btn => {
        btn.addEventListener('click', () => {
          const item = filtered[Number(btn.dataset.previewIdx)];
          if (!item) return;
          state.audience = item.audience;
          state.creatorType = item.creatorType || 'creator';
          state.name = item.name || '';
          state.url = item.url || '';
          state.email = item.email || '';
          syncAudienceButtons();
          $('creator-type').value = state.creatorType;
          $('recipient-name').value = state.name;
          $('recipient-url').value = state.url;
          setTab('preview');
          loadPreview();
        });
      });
    }

    function syncAudienceButtons() {
      $('aud-creator').setAttribute('aria-pressed', String(state.audience === 'creator'));
      $('aud-ecommerce').setAttribute('aria-pressed', String(state.audience === 'ecommerce'));
    }

    $('nav-preview').addEventListener('click', () => setTab('preview'));
    $('nav-queue').addEventListener('click', () => setTab('queue'));
    $('refresh-btn').addEventListener('click', () => { loadOverview(); loadPreview(); });

    $('aud-creator').addEventListener('click', () => {
      state.audience = 'creator';
      state.email = '';
      syncAudienceButtons();
      loadPreview();
    });
    $('aud-ecommerce').addEventListener('click', () => {
      state.audience = 'ecommerce';
      state.email = '';
      syncAudienceButtons();
      loadPreview();
    });

    $('fmt-html').addEventListener('click', () => {
      state.format = 'html';
      $('fmt-html').setAttribute('aria-pressed', 'true');
      $('fmt-text').setAttribute('aria-pressed', 'false');
      loadPreview();
    });
    $('fmt-text').addEventListener('click', () => {
      state.format = 'text';
      $('fmt-html').setAttribute('aria-pressed', 'false');
      $('fmt-text').setAttribute('aria-pressed', 'true');
      loadPreview();
    });

    $('vp-desktop').addEventListener('click', () => {
      state.viewport = 'desktop';
      $('vp-desktop').setAttribute('aria-pressed', 'true');
      $('vp-mobile').setAttribute('aria-pressed', 'false');
      $('preview-iframe').classList.remove('mobile');
    });
    $('vp-mobile').addEventListener('click', () => {
      state.viewport = 'mobile';
      $('vp-desktop').setAttribute('aria-pressed', 'false');
      $('vp-mobile').setAttribute('aria-pressed', 'true');
      $('preview-iframe').classList.add('mobile');
    });

    $('creator-type').addEventListener('change', e => {
      state.creatorType = e.target.value;
      loadPreview();
    });
    $('recipient-name').addEventListener('input', e => {
      state.name = e.target.value;
      loadPreview();
    });
    $('recipient-url').addEventListener('input', e => {
      state.url = e.target.value;
      loadPreview();
    });

    document.querySelectorAll('[data-status]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.statusFilter = btn.dataset.status;
        document.querySelectorAll('[data-status]').forEach(b =>
          b.setAttribute('aria-pressed', String(b === btn))
        );
        renderQueue();
      });
    });

    $('queue-search').addEventListener('input', e => {
      state.search = e.target.value;
      renderQueue();
    });

    loadOverview();
    loadPreview();
  </script>
</body>
</html>`;
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', `http://localhost:${PORT}`);

  if (urlObj.pathname === '/api/overview') {
    const payload = getOverviewData();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload));
    return;
  }

  if (urlObj.pathname === '/api/preview') {
    const payload = buildPreviewPayload(urlObj.searchParams);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload));
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(renderAppHtml());
});

server.listen(PORT, HOST, () => {
  console.log(`Quvirl Outreach Studio running at http://${HOST}:${PORT}`);
});
