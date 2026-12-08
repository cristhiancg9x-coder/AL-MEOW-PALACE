#!/usr/bin/env node
/**
 * Al-Meow Palace — static site generator (zero dependencies).
 *
 * Reads:  src/site.config.json  (real data: payments, donors, goals…)
 *         src/content/<lang>.json (all visible text, one file per language)
 * Writes: index.html (es), en/index.html, 404.html, sitemap.xml, site.webmanifest
 *
 * Every language is a real, crawlable HTML page (no client-side translation),
 * which is what search engines need to index and rank each version.
 *
 * Usage: npm run generate   (or: node scripts/build.mjs)
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const readJSON = (p) => JSON.parse(read(p));

const config = readJSON('src/site.config.json');
// English is the main audience (US); Spanish lives at /es/.
const LANGS = ['en', 'es'];
const DEFAULT_LANG = 'en';
const content = Object.fromEntries(LANGS.map((l) => [l, readJSON(`src/content/${l}.json`)]));
const SITE = config.siteUrl.replace(/\/$/, '');
const TODAY = new Date().toISOString().slice(0, 10);
const YEAR = new Date().getFullYear();

// Three.js r128 from cdnjs, pinned with Subresource Integrity.
const THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
const THREE_SRI = 'sha512-dLxUelApnYxpLt6K2iomGngnHO83iUvZytA3YjDUCjT0HDOHKXnVYdf3hU4JjM8uEhxf9nD1/ey98U3t2vZ0qQ==';

const warnings = [];

/* ---------- helpers ---------- */
const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** Escapes text, then allows **bold** only. */
const md = (s = '') => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const plain = (s = '') => String(s).replace(/\*\*(.+?)\*\*/g, '$1');
const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const pageUrl = (lang) => SITE + content[lang].path;
const ogFile = (lang) => (lang === DEFAULT_LANG ? 'assets/og-cover.jpg' : `assets/og-cover-${lang}.jpg`);

const assetHashes = new Map();
/** Root-absolute URL with a content hash, so files can be cached forever safely. */
function asset(path) {
  if (!path) return '';
  if (/^https?:/.test(path)) return path;
  const clean = path.replace(/^\//, '');
  if (!assetHashes.has(clean)) {
    const file = join(ROOT, clean);
    if (!existsSync(file)) {
      warnings.push(`Falta el archivo: ${clean}`);
      assetHashes.set(clean, 'missing');
    } else {
      assetHashes.set(clean, createHash('sha1').update(readFileSync(file)).digest('hex').slice(0, 10));
    }
  }
  return `/${clean}?v=${assetHashes.get(clean)}`;
}

function money(amount, currency, c) {
  const n = Number(amount).toLocaleString(c.numberLocale, { maximumFractionDigits: 2 });
  return currency === 'PEN' ? `S/ ${n}` : `US$ ${n}`;
}
function toCurrency(amount, from, to) {
  if (from === to) return amount;
  return from === 'USD' ? amount * config.usdToPen : amount / config.usdToPen;
}
function titleFor(amount, currency, c) {
  const tiers = c.impact.tiers;
  const value = c.currency === 'USD' ? toUSD(Number(amount), currency) : toCurrency(Number(amount), currency, c.currency);
  let t = tiers[0];
  for (const tier of tiers) if (value >= tier.amount) t = tier;
  return t.title;
}
function formatDate(iso, c) {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return esc(iso);
  return d.toLocaleDateString(c.numberLocale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
const flag = (cc = '') =>
  /^[A-Za-z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc.toUpperCase()].map((ch) => 0x1f1a5 + ch.charCodeAt(0))) : '';

/* ---------- donors, thrones & Founding Patron (real data only) ---------- */
const AVATAR_COLORS = ['#F4A340', '#F2F2F2', '#3A3A44', '#C98B4A', '#E8D2A6', '#9AA3AE', '#E07B39'];
const toUSD = (amount, currency = 'USD') => (currency === 'PEN' ? amount / config.usdToPen : amount);
const DONORS = (config.donors || [])
  .filter((d) => d && d.name && Number(d.amount) > 0)
  .map((d, i) => {
    const hash = [...d.name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
    return {
      ...d,
      order: i,
      currency: d.currency || 'USD',
      usd: toUSD(Number(d.amount), d.currency || 'USD'),
      color: /^#[0-9a-f]{6}$/i.test(d.avatarColor || '') ? d.avatarColor : AVATAR_COLORS[hash % AVATAR_COLORS.length],
    };
  });
/** Greedy: each donor (largest first) takes the highest free throne whose minimum they meet. */
const THRONES = (() => {
  const mins = config.thrones?.minimums || [1000, 500, 250];
  const seats = mins.map((min) => ({ min, holder: null }));
  const sorted = [...DONORS].sort((a, b) => b.usd - a.usd || String(a.date).localeCompare(String(b.date)) || a.order - b.order);
  for (const d of sorted) {
    const seat = seats.find((s) => !s.holder && d.usd >= s.min);
    if (seat) seat.holder = d;
  }
  return seats;
})();
const FOUNDER = DONORS.length
  ? [...DONORS].sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')) || a.order - b.order)[0]
  : null;
const VACANT = THRONES.filter((t) => !t.holder).length;

/* ---------- reusable blocks ---------- */
function copyField(id, label, value, c, { mono = true } = {}) {
  return `
            <div class="copy-field">
              <span class="copy-label" id="${id}-label">${esc(label)}</span>
              <div class="copy-row">
                <span class="copy-value${mono ? ' mono' : ''}" id="${id}">${esc(value)}</span>
                <button type="button" class="btn-copy" data-copy="${id}" aria-describedby="${id}-label">
                  <span class="btn-copy-text">${esc(c.ui.copy)}</span>
                </button>
              </div>
            </div>`;
}

function catCard(cat, c) {
  const t = c.cats.items[cat.id];
  if (!t) {
    warnings.push(`Falta el texto del gato "${cat.id}" en ${c.lang}.json`);
    return '';
  }
  const img = cat.photo || cat.svg;
  const featured = cat.featured ? ' cat-card--featured' : '';
  const cta = cat.featured ? c.cats.ctaCamada : `${c.cats.cta} ${t.name}`;
  return `
          <article class="cat-card${featured}">
            <figure class="cat-figure">
              <img src="${asset(img)}" alt="${esc(t.alt)}" width="400" height="400" loading="lazy" decoding="async"${cat.photo && /^\d{1,3}% \d{1,3}%$/.test(cat.photoFocus || '') ? ` style="object-position:${cat.photoFocus}"` : ''}>
              <figcaption class="cat-badge">${esc(t.badge)}</figcaption>
            </figure>
            <div class="cat-body">
              <h3 class="cat-name">${hasCatPage(c.lang, cat) ? `<a href="${catPath(c.lang, cat.id)}">${esc(t.name)}</a>` : esc(t.name)}</h3>
              <p class="cat-role">${esc(t.role)}</p>
              <p class="cat-bio">${md(t.bio)}</p>
              <p class="cat-needs"><span class="cat-needs-label">${esc(c.cats.needsLabel)}:</span> ${t.needs.map((n) => `<span class="chip">${esc(n)}</span>`).join(' ')}</p>
              <a class="btn ${cat.featured ? 'btn-gold' : 'btn-outline'} btn-sm" href="#donate">${esc(cta)}</a>
            </div>
          </article>`;
}

function paymentCard(method, c) {
  const p = config.payments;
  const d = c.donate;
  if (method === 'bcp' && p.bcp?.length) {
    const accounts = p.bcp
      .map(
        (acc, i) => `
            <div class="bank-account">
              ${copyField(`bcp-account-${i + 1}`, fill(d.bcp.accountLabel, { n: i + 1 }), acc.account, c)}
              ${copyField(`bcp-cci-${i + 1}`, fill(d.bcp.cciLabel, { n: i + 1 }), acc.cci, c)}
            </div>`
      )
      .join('');
    return `
          <article class="pay-card" id="pay-bcp">
            <header class="pay-head">
              <span class="pay-icon" aria-hidden="true">🏦</span>
              <div>
                <h3 class="pay-title">${esc(d.bcp.title)}</h3>
                <p class="pay-sub">${esc(d.bcp.sub)}</p>
              </div>
            </header>
            <p class="pay-holder"><span>${esc(d.holderLabel)}:</span> <strong>${esc(p.holder)}</strong></p>
            ${accounts}
            <p class="pay-note">${esc(d.bcp.note)}</p>
          </article>`;
  }
  if (method === 'paypal' && p.paypal?.email) {
    const url = `https://www.paypal.com/donate/?business=${encodeURIComponent(p.paypal.email)}&currency_code=USD`;
    return `
          <article class="pay-card" id="pay-paypal">
            <header class="pay-head">
              <span class="pay-icon" aria-hidden="true">🌎</span>
              <div>
                <h3 class="pay-title">${esc(d.paypal.title)}</h3>
                <p class="pay-sub">${esc(d.paypal.sub)}</p>
              </div>
            </header>
            ${copyField('paypal-email', d.paypal.emailLabel, p.paypal.email, c)}
            <a class="btn btn-gold btn-block" href="${esc(url)}" target="_blank" rel="noopener">${esc(d.paypal.button)} <span aria-hidden="true">↗</span></a>
            <p class="pay-note">${esc(d.paypal.note)}</p>
          </article>`;
  }
  if (method === 'crypto' && (p.usdt?.address || p.btc?.address)) {
    const coins = [
      p.usdt?.address && { key: 'usdt', label: 'USDT (TRC20)', coin: 'USDT', ...p.usdt, warn: d.crypto.usdtWarning },
      p.btc?.address && { key: 'btc', label: 'Bitcoin (BTC)', coin: 'Bitcoin', ...p.btc, warn: d.crypto.btcWarning },
    ].filter(Boolean);
    const tabs = coins
      .map(
        (k, i) =>
          `<button type="button" role="tab" class="crypto-tab" id="tab-${k.key}" aria-controls="panel-${k.key}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${esc(k.label)}</button>`
      )
      .join('');
    const panels = coins
      .map(
        (k) => `
            <div class="crypto-panel" role="tabpanel" id="panel-${k.key}" aria-labelledby="tab-${k.key}">
              <h4 class="crypto-panel-title">${esc(k.label)}</h4>
              ${k.qr ? `<img class="crypto-qr" src="${asset(k.qr)}" alt="${esc(fill(d.crypto.qrAlt, { coin: k.coin }))}" width="160" height="160" loading="lazy" decoding="async">` : ''}
              <p class="pay-holder"><span>${esc(d.crypto.networkLabel)}:</span> <strong>${esc(k.network)}</strong></p>
              ${copyField(`${k.key}-address`, `${d.crypto.addressLabel} ${k.coin}`, k.address, c)}
              <p class="pay-warning" role="note">⚠️ ${esc(k.warn)}</p>
            </div>`
      )
      .join('');
    return `
          <article class="pay-card" id="pay-crypto">
            <header class="pay-head">
              <span class="pay-icon" aria-hidden="true">⚡</span>
              <div>
                <h3 class="pay-title">${esc(d.crypto.title)}</h3>
                <p class="pay-sub">${esc(d.crypto.sub)}</p>
              </div>
            </header>
            <div class="crypto-tabs" role="tablist" aria-label="${esc(d.crypto.tabsLabel)}">${tabs}</div>
            ${panels}
          </article>`;
  }
  if (method === 'card' && /^https:\/\//.test(p.card?.url || '')) {
    return `
          <article class="pay-card" id="pay-card">
            <header class="pay-head">
              <span class="pay-icon" aria-hidden="true">💳</span>
              <div>
                <h3 class="pay-title">${esc(d.card.title)}</h3>
                <p class="pay-sub">${esc(d.card.sub)}</p>
              </div>
            </header>
            <a class="btn btn-gold btn-block" href="${esc(p.card.url)}" target="_blank" rel="noopener">${esc(d.card.button)} <span aria-hidden="true">↗</span></a>
          </article>`;
  }
  return '';
}

/* ---------- Real videos (proof the cats exist) ---------- */
const VIDEOS = (config.videos || []).filter((v) => v && v.file && existsSync(join(ROOT, v.file)));
function videosBlock(c) {
  if (!VIDEOS.length || !c.videos) return '';
  const v = c.videos;
  const cards = VIDEOS.map((vid) => {
    const t = v.items[vid.id] || { title: vid.id, caption: '' };
    return `
          <li class="video-card">
            <div class="video-frame">
              <video muted loop playsinline preload="none" poster="${asset(vid.poster)}" width="540" height="960" aria-label="${esc(t.title)}" data-label-play="${esc(v.play)}" data-label-pause="${esc(v.pause)}">
                <source src="${asset(vid.file)}" type="video/mp4">
              </video>
              <button type="button" class="video-toggle js-only" aria-label="${esc(v.play)}"><span aria-hidden="true">▶</span></button>
              <span class="video-real">● REAL</span>
            </div>
            <div class="video-meta">
              <h3>${esc(t.title)}</h3>
              <p>${esc(t.caption)}</p>
              <time datetime="${esc(vid.date)}">${esc(v.filmed)} ${formatDate(vid.date, c)}</time>
            </div>
          </li>`;
  }).join('');
  return `
    <section class="section videos" id="videos" aria-labelledby="videos-title">
      <div class="container">
        <header class="section-head">
          <p class="kicker">${esc(v.kicker)}</p>
          <h2 class="section-title" id="videos-title">${esc(v.title)}</h2>
          <p class="section-sub">${md(v.subtitle)}</p>
        </header>
        <ul class="video-grid">${cards}
        </ul>
        <p class="video-note">${esc(v.note)}</p>
        <div class="video-cta">
          <p>${esc(v.ctaTitle)}</p>
          <a class="btn btn-gold btn-lg" href="#donate">${esc(v.cta)} <span aria-hidden="true">🐾</span></a>
        </div>
      </div>
    </section>`;
}
function videoLd(c) {
  return VIDEOS.map((vid) => {
    const t = c.videos?.items[vid.id] || { title: vid.id, caption: '' };
    return {
      '@type': 'VideoObject',
      name: `${t.title} | Al-Meow Palace`,
      description: t.caption || t.title,
      thumbnailUrl: SITE + asset(vid.poster),
      contentUrl: SITE + asset(vid.file),
      uploadDate: `${vid.date}T12:00:00-05:00`,
      ...(vid.duration ? { duration: `PT${Math.round(vid.duration)}S` } : {}),
      inLanguage: c.htmlLang,
    };
  });
}

/* ---------- Throne Room ---------- */
const MEDALS = ['🥇', '🥈', '🥉'];
function thronesBlock(c) {
  const t = c.thrones;
  const cards = THRONES.map((seat, i) => {
    const h = seat.holder;
    const claim = h ? fill(t.beatIt, { amount: money(Math.floor(h.usd), 'USD', c) }) : fill(t.claimFrom, { amount: money(seat.min, 'USD', c) });
    const holder = h
      ? `<p class="throne-holder">${esc(t.heldBy)} <strong><span aria-hidden="true">${flag(h.country)}</span> ${esc(h.name)}</strong></p>
              <p class="throne-amount">${money(h.amount, h.currency, c)}${h.currency !== 'USD' ? ` <span class="throne-approx">≈ ${money(Math.round(h.usd), 'USD', c)}</span>` : ''}</p>`
      : `<p class="throne-vacant">${esc(t.vacant)}</p>`;
    return `
            <li class="throne-card throne-${['gold', 'silver', 'bronze'][i] || 'gold'}${h ? ' is-taken' : ''}" data-throne="${i}">
              <span class="throne-medal" aria-hidden="true">${MEDALS[i] || '👑'}</span>
              <h3 class="throne-name">${esc(t.names[i])}</h3>
              <p class="throne-rank">${esc(t.ranks[i])}</p>
              ${holder}
              <p class="throne-claim">${esc(claim)}</p>
              <a class="btn ${i === 0 ? 'btn-gold' : 'btn-outline'} btn-sm" href="#donate">${esc(t.claimCta)}</a>
            </li>`;
  }).join('');
  const f = t.founding;
  const founder = FOUNDER
    ? `<div class="founder-card is-taken">
          <span class="founder-icon" aria-hidden="true">🏅</span>
          <div>
            <h3>${esc(f.titleTaken)}: <span aria-hidden="true">${flag(FOUNDER.country)}</span> ${esc(FOUNDER.name)}</h3>
            <p>${esc(fill(f.textTaken, { name: FOUNDER.name }))}</p>
          </div>
        </div>`
    : `<div class="founder-card">
          <span class="founder-icon" aria-hidden="true">🏅</span>
          <div>
            <h3>${esc(f.titleOpen)}</h3>
            <p>${esc(f.textOpen)}</p>
          </div>
          <a class="btn btn-gold btn-md" href="#donate">${esc(f.cta)}</a>
        </div>`;
  return `
    <section class="section thrones" id="thrones" aria-labelledby="thrones-title">
      <div class="container">
        <header class="section-head">
          <p class="kicker">${esc(t.kicker)}</p>
          <h2 class="section-title" id="thrones-title">${esc(VACANT === THRONES.length ? t.titleEmpty : t.title)}</h2>
          <p class="section-sub">${md(t.subtitle)}${VACANT === THRONES.length ? ` ${md(t.subtitleEmpty)}` : ''}</p>
        </header>
        <div class="throne-stage" id="throne-stage" aria-hidden="true">
          <p class="throne-hint">${esc(t.hint)}</p>
        </div>
        <ol class="throne-list">${cards}
        </ol>
        ${founder}
        <p class="throne-note">${esc(t.note)}</p>
      </div>
    </section>`;
}

/** USD goal with a progress bar (only with a real goal amount). */
function goalBlock(c) {
  const g = config.goal || {};
  if (!(Number(g.amount) > 0) || !c.goalBlock) return '';
  const raised = Math.max(0, Number(g.raised) || 0);
  const pct = Math.min(100, Math.round((raised / g.amount) * 100));
  const b = c.goalBlock;
  return `
        <div class="progress-card goal-card">
          <div class="progress-top">
            <h3 class="progress-title">🎯 ${esc(b.title)}</h3>
            <p class="progress-figures"><strong>${money(raised, 'USD', c)}</strong> ${esc(b.raisedOf)} ${money(g.amount, 'USD', c)}</p>
          </div>
          <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(b.title)}">
            <span class="progress-fill" style="width:${pct}%"></span>
          </div>
          <p class="progress-updated">${esc(b.donors)}${g.deadline ? ` ${esc(b.deadline)} ${formatDate(g.deadline, c)}.` : ''}${g.lastUpdated ? ` ${esc(b.updated)} ${formatDate(g.lastUpdated, c)}.` : ''}</p>
        </div>`;
}

/** Matching-gift challenge: shown ONLY when a real patron committed to it. */
function challengeBlock(c, compact = false) {
  const ch = config.challenge || {};
  const expired = ch.deadline && ch.deadline < TODAY;
  if (!ch.active || !ch.matcher || !(Number(ch.matchUpTo) > 0) || expired || !c.challenge) return '';
  const t = c.challenge;
  const text = fill(t.text, { matcher: ch.matcher, amount: money(ch.matchUpTo, 'USD', c) });
  if (compact) return `<p class="unit-pill challenge-pill">${esc(t.kicker)}: ${esc(text)}</p>`;
  return `
        <div class="challenge-card">
          <p class="kicker">${esc(t.kicker)}</p>
          <h3>${esc(t.title)}</h3>
          <p>${esc(text)}${ch.deadline ? ` ${esc(fill(t.deadline, { date: formatDate(ch.deadline, c) }))}` : ''}</p>
          <a class="btn btn-gold btn-md" href="#pay-paypal">${esc(t.cta)} <span aria-hidden="true">🔥</span></a>
        </div>`;
}

function progressBlock(c) {
  const f = config.fundraising || {};
  if (!f.monthlyGoal) return '';
  const raised = Number(f.raisedThisMonth) || 0;
  const pct = Math.min(100, Math.round((raised / f.monthlyGoal) * 100));
  return `
        <div class="progress-card">
          <div class="progress-top">
            <h3 class="progress-title">${esc(c.progress.title)}</h3>
            <p class="progress-figures"><strong>${money(raised, 'PEN', c)}</strong> ${esc(c.progress.raisedOf)} ${money(f.monthlyGoal, 'PEN', c)}</p>
          </div>
          <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(c.progress.title)}">
            <span class="progress-fill" style="width:${pct}%"></span>
          </div>
          ${f.lastUpdated ? `<p class="progress-updated">${esc(c.progress.updated)} ${formatDate(f.lastUpdated, c)}</p>` : ''}
        </div>`;
}

function wallBlock(c) {
  const w = c.wall;
  const donors = (config.donors || []).filter((d) => d && d.name && Number(d.amount) > 0);
  let body;
  if (!donors.length) {
    body = `
        <div class="wall-empty">
          <p class="wall-empty-crown" aria-hidden="true">👑</p>
          <p>${esc(w.empty)}</p>
          <a class="btn btn-gold btn-md" href="#donate">${esc(w.emptyCta)}</a>
        </div>`;
  } else {
    const sorted = [...donors].sort(
      (a, b) => toCurrency(+b.amount, b.currency || 'PEN', 'PEN') - toCurrency(+a.amount, a.currency || 'PEN', 'PEN')
    );
    const rows = sorted
      .map(
        (d, i) => `
              <tr>
                <td class="wall-rank">${i + 1}</td>
                <td><span aria-hidden="true">${flag(d.country)}</span> <strong>${esc(d.name)}</strong>${d.message ? `<br><span class="wall-msg">«${esc(d.message)}»</span>` : ''}</td>
                <td>${esc(titleFor(d.amount, d.currency || 'PEN', c))}</td>
                <td class="wall-amount">${money(d.amount, d.currency || 'PEN', c)}</td>
                <td class="wall-date">${formatDate(d.date, c)}</td>
              </tr>`
      )
      .join('');
    body = `
        <div class="table-scroll">
          <table class="wall-table">
            <thead><tr><th scope="col">#</th><th scope="col">${esc(w.colName)}</th><th scope="col">${esc(w.colTitle)}</th><th scope="col">${esc(w.colAmount)}</th><th scope="col">${esc(w.colDate)}</th></tr></thead>
            <tbody>${rows}
            </tbody>
          </table>
        </div>`;
  }
  return `${body}
        <p class="wall-note">${esc(w.note)}</p>`;
}

function costsBlock(c) {
  const costs = (config.monthlyCosts || []).filter((x) => x && Number(x.amount) > 0);
  if (!costs.length) return '';
  const total = costs.reduce((s, x) => s + Number(x.amount), 0);
  return `
          <div class="costs-card">
            <h3>${esc(c.transparency.costsTitle)}</h3>
            <table class="costs-table">
              <tbody>
                ${costs.map((x) => `<tr><th scope="row">${esc(x[c.lang] || x.es)}</th><td>${money(x.amount, 'PEN', c)}</td></tr>`).join('\n                ')}
              </tbody>
              <tfoot><tr><th scope="row">${esc(c.transparency.costsTotal)}</th><td>${money(total, 'PEN', c)}</td></tr></tfoot>
            </table>
          </div>`;
}

function updatesBlock(c) {
  const ups = (config.updates || []).filter((u) => u && (u[c.lang] || u.es));
  if (!ups.length) return '';
  const items = [...ups]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map(
      (u) => `
            <li class="update">
              <time datetime="${esc(u.date)}">${formatDate(u.date, c)}</time>
              ${u.image ? `<img src="${asset(u.image)}" alt="" width="640" height="480" loading="lazy" decoding="async">` : ''}
              <p>${md(u[c.lang] || u.es)}</p>
            </li>`
    )
    .join('');
  return `
        <div class="updates">
          <h3 class="updates-title">${esc(c.transparency.updatesTitle)}</h3>
          <ol class="updates-list">${items}
          </ol>
        </div>`;
}

/* ---------- Sub-pages: per-cat stories + updates journal (quality-gated) ---------- */
const MIN_STORY_WORDS = 150;
const wordCount = (arr = []) => arr.join(' ').split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
const catPath = (lang, id) => `${content[lang].catPage.base}${id}/`;
/** A cat page exists for a language only with a real photo AND a real story (no thin pages). */
function hasCatPage(lang, cat) {
  const t = content[lang].cats.items[cat.id];
  return Boolean(cat.photo && t && Array.isArray(t.story) && wordCount(t.story) >= MIN_STORY_WORDS);
}
const realUpdates = () =>
  (config.updates || [])
    .filter((u) => u && u.date && (u.en || u.es))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
const hasUpdatesPage = (lang) => realUpdates().some((u) => u[lang]);

/** Generic page shell for sub-pages (same look, header and footer as the home page). */
function shell(lang, { path, title, description, image, alternates, body, graph }) {
  const c = content[lang];
  const url = SITE + path;
  const ogImage = image ? SITE + asset(image) : SITE + asset(ogFile(lang));
  const altLinks = Object.entries(alternates)
    .map(([l, p]) => `<link rel="alternate" hreflang="${content[l].htmlLang}" href="${SITE + p}">`)
    .concat(alternates[DEFAULT_LANG] ? [`<link rel="alternate" hreflang="x-default" href="${SITE + alternates[DEFAULT_LANG]}">`] : [])
    .join('\n  ');
  const langSwitch = LANGS.map((l) => {
    const href = alternates[l] || content[l].path;
    return `<a href="${href}" hreflang="${content[l].htmlLang}" lang="${content[l].htmlLang}"${l === lang ? ' aria-current="page"' : ''} title="${esc(content[l].langName)}">${content[l].langShort}</a>`;
  }).join('');
  const home = c.path;
  return `<!DOCTYPE html>
<!-- GENERATED FILE — do not edit by hand. Edit src/ and run: npm run generate -->
<html lang="${c.htmlLang}" class="no-js">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <meta name="theme-color" content="#0A0A0C">
  <meta name="color-scheme" content="dark">
  <link rel="canonical" href="${url}">
  ${altLinks}
  <link rel="icon" href="${asset('assets/favicon.svg')}" type="image/svg+xml">
  <link rel="apple-touch-icon" href="${asset('assets/apple-touch-icon.png')}">
  <link rel="manifest" href="/site.webmanifest">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Al-Meow Palace">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${ogImage}">
  <meta property="og:locale" content="${c.ogLocale}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${ogImage}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@700;800&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap">
  <link rel="stylesheet" href="${asset('styles.css')}">
  <script defer src="${asset('app.js')}"></script>
  <script type="application/ld+json">
${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2).replace(/</g, '\\u003c')}
  </script>
  <script type="application/json" id="page-data">${JSON.stringify({ lang, locale: c.numberLocale, currency: c.currency, url, shareText: c.share.message, ui: c.ui }).replace(/</g, '\\u003c')}</script>
</head>
<body class="subpage">
  <a class="skip-link" href="#main">${esc(c.ui.skip)}</a>
  <div id="toast-region" class="toast-region" role="status" aria-live="polite"></div>
  <header class="site-header" id="site-header">
    <div class="header-inner">
      <a href="${home}" class="brand" aria-label="${esc(c.ui.homeLabel)}"><img src="${asset('assets/palace-logo.svg')}" alt="" width="200" height="54"></a>
      <div class="header-actions">
        <div class="lang-switch" aria-label="${esc(c.ui.langLabel)}" role="group">${langSwitch}</div>
        <a class="btn btn-gold btn-sm" href="${home}#donate">${esc(c.nav.cta)} <span aria-hidden="true">🐾</span></a>
      </div>
    </div>
  </header>
  <main id="main">
${body}
  </main>
  <footer class="site-footer">
    <div class="container footer-bottom">
      <p class="footer-disclosure">${md(c.transparency.disclosure)}</p>
      <p>© ${YEAR} ${esc(c.footer.rights)} · <a href="${home}">Al-Meow Palace</a></p>
    </div>
  </footer>
  <div class="sticky-donate is-visible" id="sticky-donate">
    <span>${esc(c.ui.stickyText.replace('3', String(VACANT || 3)))}</span>
    <a class="btn btn-gold btn-sm" href="${home}#donate">${esc(c.ui.stickyCta)} 🐾</a>
  </div>
</body>
</html>
`;
}

function breadcrumbs(lang, items) {
  const html = `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol>${items
    .map((it, i) => (i === items.length - 1 ? `<li aria-current="page">${esc(it.name)}</li>` : `<li><a href="${it.path}">${esc(it.name)}</a></li>`))
    .join('')}</ol></nav>`;
  const ld = {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: SITE + it.path })),
  };
  return { html, ld };
}

function renderCatPage(lang, cat) {
  const c = content[lang];
  const p = c.catPage;
  const t = c.cats.items[cat.id];
  const path = catPath(lang, cat.id);
  const alternates = Object.fromEntries(LANGS.filter((l) => hasCatPage(l, cat)).map((l) => [l, catPath(l, cat.id)]));
  const crumbs = breadcrumbs(lang, [
    { name: p.home, path: c.path },
    { name: c.cats.title, path: `${c.path}#cats` },
    { name: t.name, path },
  ]);
  const others = config.cats
    .filter((x) => x.id !== cat.id)
    .map((x) => {
      const o = c.cats.items[x.id];
      const href = hasCatPage(lang, x) ? catPath(lang, x.id) : `${c.path}#cats`;
      return `<li><a class="other-cat" href="${href}"><img src="${asset(x.photo || x.svg)}" alt="" width="96" height="96" loading="lazy" decoding="async"><span>${esc(o.name)}</span></a></li>`;
    })
    .join('');
  const body = `
    <article class="section container narrow cat-page">
      ${crumbs.html}
      <p class="kicker">${esc(t.role)}</p>
      <h1 class="section-title">${esc(fill(p.h1, { name: t.name }))}</h1>
      <figure class="cat-page-photo">
        <img src="${asset(cat.photo)}" alt="${esc(t.alt)}" width="1200" height="900" fetchpriority="high" decoding="async">
      </figure>
      ${t.story.map((s) => `<p>${md(s)}</p>`).join('\n      ')}
      <p class="cat-needs"><span class="cat-needs-label">${esc(c.cats.needsLabel)}:</span> ${t.needs.map((n) => `<span class="chip">${esc(n)}</span>`).join(' ')}</p>
      <div class="after-card">
        <h2>${esc(fill(p.helpTitle, { name: t.name }))}</h2>
        <p>${md(p.helpText)}</p>
        <a class="btn btn-gold btn-lg" href="${c.path}#donate">${esc(c.nav.cta)} <span aria-hidden="true">🐾</span></a>
      </div>
      <h2 class="others-title">${esc(p.others)}</h2>
      <ul class="other-cats">${others}</ul>
    </article>`;
  const url = SITE + path;
  return shell(lang, {
    path,
    title: fill(p.title, { name: t.name }),
    description: fill(p.description, { name: t.name, bio: plain(t.bio).slice(0, 110) }),
    image: cat.photo,
    alternates,
    body,
    graph: [
      { '@type': 'WebPage', '@id': `${url}#webpage`, url, name: fill(p.title, { name: t.name }), inLanguage: c.htmlLang, isPartOf: { '@id': `${SITE}/#website` }, primaryImageOfPage: { '@type': 'ImageObject', url: SITE + asset(cat.photo) }, dateModified: TODAY },
      crumbs.ld,
    ],
  });
}

function renderUpdatesPage(lang) {
  const c = content[lang];
  const p = c.updatesPage;
  const ups = realUpdates().filter((u) => u[lang]);
  const alternates = Object.fromEntries(LANGS.filter(hasUpdatesPage).map((l) => [l, content[l].updatesPage.path]));
  const crumbs = breadcrumbs(lang, [
    { name: c.catPage.home, path: c.path },
    { name: p.h1, path: p.path },
  ]);
  const items = ups
    .map(
      (u) => `
        <li class="update" id="u-${esc(u.date)}">
          <time datetime="${esc(u.date)}">${formatDate(u.date, c)}</time>
          ${u.image ? `<img src="${asset(u.image)}" alt="" width="640" height="480" loading="lazy" decoding="async">` : ''}
          <p>${md(u[lang])}</p>
        </li>`
    )
    .join('');
  const body = `
    <section class="section container narrow">
      ${crumbs.html}
      <h1 class="section-title">${esc(p.h1)}</h1>
      <p class="section-sub">${md(p.intro)}</p>
      <ol class="updates-list">${items}
      </ol>
      <div class="after-card">
        <h2>${esc(p.ctaTitle)}</h2>
        <a class="btn btn-gold btn-lg" href="${c.path}#donate">${esc(c.nav.cta)} <span aria-hidden="true">🐾</span></a>
      </div>
    </section>`;
  const url = SITE + p.path;
  return shell(lang, {
    path: p.path,
    title: p.title,
    description: p.description,
    image: ups.find((u) => u.image)?.image,
    alternates,
    body,
    graph: [
      { '@type': 'CollectionPage', '@id': `${url}#webpage`, url, name: p.title, inLanguage: c.htmlLang, isPartOf: { '@id': `${SITE}/#website` }, dateModified: ups[0].date },
      crumbs.ld,
    ],
  });
}

function renderLlms() {
  const c = content[DEFAULT_LANG];
  const lines = [
    '# Al-Meow Palace',
    '',
    `> ${plain(c.meta.description)}`,
    '',
    plain(c.transparency.disclosure),
    '',
    '## Pages',
    ...LANGS.map((l) => `- [${content[l].langName}](${pageUrl(l)}): ${plain(content[l].meta.title)}`),
    ...LANGS.filter(hasUpdatesPage).map((l) => `- [${content[l].updatesPage.h1}](${SITE + content[l].updatesPage.path})`),
    ...config.cats.flatMap((cat) => LANGS.filter((l) => hasCatPage(l, cat)).map((l) => `- [${content[l].cats.items[cat.id].name}](${SITE + catPath(l, cat.id)})`)),
    '',
    '## The cats',
    ...config.cats.map((cat) => `- ${c.cats.items[cat.id].name} (${c.cats.items[cat.id].role}): ${plain(c.cats.items[cat.id].bio)}`),
    '',
    '## How to donate',
    `- PayPal: ${config.payments.paypal.email}`,
    `- USDT (TRC20): ${config.payments.usdt.address}`,
    `- Bitcoin: ${config.payments.btc.address}`,
    `- Contact: ${config.contact.email}`,
    '',
  ];
  return lines.join('\n');
}

function shareLinks(c) {
  const url = pageUrl(c.lang);
  const text = c.share.message;
  const e = encodeURIComponent;
  const links = [
    ['whatsapp', 'WhatsApp', `https://wa.me/?text=${e(`${text} ${url}`)}`],
    ['facebook', 'Facebook', `https://www.facebook.com/sharer/sharer.php?u=${e(url)}`],
    ['x', 'X', `https://twitter.com/intent/tweet?text=${e(text)}&url=${e(url)}`],
    ['telegram', 'Telegram', `https://t.me/share/url?url=${e(url)}&text=${e(text)}`],
  ];
  return links
    .map(([k, label, href]) => `<a class="share-btn share-${k}" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`)
    .join('\n            ');
}

function socialLinks() {
  const s = config.social || {};
  const names = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube' };
  return Object.entries(names)
    .filter(([k]) => /^https:\/\//.test(s[k] || ''))
    .map(([k, label]) => `<li><a href="${esc(s[k])}" target="_blank" rel="noopener me">${label}</a></li>`)
    .join('');
}

function jsonLd(c) {
  const url = pageUrl(c.lang);
  const sameAs = Object.values(config.social || {}).filter((v) => /^https:\/\//.test(v || ''));
  const graph = [
    {
      '@type': 'WebSite',
      '@id': `${SITE}/#website`,
      url: `${SITE}/`,
      name: 'Al-Meow Palace',
      inLanguage: LANGS.map((l) => content[l].htmlLang),
      publisher: { '@id': `${SITE}/#mr-gean` },
    },
    {
      '@type': 'WebPage',
      '@id': `${url}#webpage`,
      url,
      name: c.meta.title,
      description: c.meta.description,
      inLanguage: c.htmlLang,
      isPartOf: { '@id': `${SITE}/#website` },
      about: { '@id': `${SITE}/#mr-gean` },
      primaryImageOfPage: { '@type': 'ImageObject', url: SITE + asset(ogFile(c.lang)), width: 1200, height: 630 },
      dateModified: TODAY,
    },
    {
      '@type': 'Person',
      '@id': `${SITE}/#mr-gean`,
      name: config.payments.holder,
      description: c.story.signatureRole,
      address: { '@type': 'PostalAddress', addressLocality: config.contact.city, addressCountry: config.contact.country },
      ...(config.caretaker?.photo ? { image: SITE + asset(config.caretaker.photo) } : {}),
      ...(sameAs.length ? { sameAs } : {}),
    },
    {
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      inLanguage: c.htmlLang,
      mainEntity: c.faq.items.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: plain(f.a) },
      })),
    },
  ];
  graph.push(...videoLd(c));
  // Escape "<" so content can never close the script tag.
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2).replace(/</g, '\\u003c');
}

function pageData(c) {
  return JSON.stringify({
    lang: c.lang,
    locale: c.numberLocale,
    currency: c.currency,
    url: pageUrl(c.lang),
    shareText: c.share.message,
    ui: c.ui,
    three: { src: THREE_URL, integrity: THREE_SRI },
    altLang: (() => {
      const other = LANGS.find((l) => l !== c.lang);
      return { lang: other, path: content[other].path };
    })(),
    // Only real, confirmed donors ever reach the 3D Throne Room.
    thrones: THRONES.map((s) => (s.holder ? { taken: true, name: s.holder.name, color: s.holder.color } : { taken: false })),
    youLabel: c.thrones.you,
  }).replace(/</g, '\\u003c');
}

/* ---------- page ---------- */
function renderPage(lang) {
  const c = content[lang];
  const url = pageUrl(lang);
  const ogImage = SITE + asset(ogFile(lang));
  const heroCat = config.cats.find((x) => x.featured) || config.cats[0];
  const heroImg = config.heroPhoto || heroCat.photo || heroCat.svg;
  const mail = config.contact.email;
  const mailto = `mailto:${mail}?subject=${encodeURIComponent(c.donate.after.emailSubject)}&body=${encodeURIComponent(c.donate.after.emailBody)}`;
  const tiers = c.impact.tiers;
  const def = Math.min(c.impact.defaultTier ?? 0, tiers.length - 1);
  const stickyText = VACANT === 0 ? c.ui.stickyTextNone : VACANT === 1 ? c.ui.stickyTextOne : c.ui.stickyText.replace('3', String(VACANT));
  const altLang = LANGS.find((l) => l !== lang);
  const navItems = [
    ...(VIDEOS.length ? [['videos', c.nav.videos]] : []),
    ['thrones', c.nav.thrones],
    ['cats', c.nav.cats],
    ['impact', c.nav.impact],
    ['donate', c.nav.donate],
    ['transparency', c.nav.transparency],
    ['faq', c.nav.faq],
  ];
  const navList = navItems.map(([id, label]) => `<li><a href="#${id}">${esc(label)}</a></li>`).join('\n            ');
  const langSwitch = LANGS.map((l) =>
    l === lang
      ? `<a href="${content[l].path}" hreflang="${content[l].htmlLang}" lang="${content[l].htmlLang}" aria-current="page" title="${esc(content[l].langName)}">${content[l].langShort}</a>`
      : `<a href="${content[l].path}" hreflang="${content[l].htmlLang}" lang="${content[l].htmlLang}" title="${esc(content[l].langName)}">${content[l].langShort}</a>`
  ).join('');
  const hreflangs = [
    ...LANGS.map((l) => `<link rel="alternate" hreflang="${content[l].htmlLang}" href="${pageUrl(l)}">`),
    `<link rel="alternate" hreflang="x-default" href="${pageUrl(DEFAULT_LANG)}">`,
  ].join('\n  ');
  const ogAlternates = LANGS.filter((l) => l !== lang)
    .map((l) => `<meta property="og:locale:alternate" content="${content[l].ogLocale}">`)
    .join('\n  ');
  const social = socialLinks();

  return `<!DOCTYPE html>
<!-- GENERATED FILE — do not edit by hand. Edit src/ and run: npm run generate -->
<html lang="${c.htmlLang}" class="no-js">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(c.meta.title)}</title>
  <meta name="description" content="${esc(c.meta.description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <meta name="google-site-verification" content="${esc(config.googleSiteVerification)}">
  <meta name="theme-color" content="#0A0A0C">
  <meta name="color-scheme" content="dark">
  <link rel="canonical" href="${url}">
  ${hreflangs}

  <link rel="icon" href="${asset('assets/favicon.svg')}" type="image/svg+xml">
  <link rel="icon" href="${asset('assets/icon-192.png')}" type="image/png" sizes="192x192">
  <link rel="apple-touch-icon" href="${asset('assets/apple-touch-icon.png')}">
  <link rel="manifest" href="/site.webmanifest">

  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Al-Meow Palace">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${esc(c.meta.ogTitle)}">
  <meta property="og:description" content="${esc(c.meta.ogDescription)}">
  <meta property="og:image" content="${ogImage}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(c.meta.ogImageAlt)}">
  <meta property="og:locale" content="${c.ogLocale}">
  ${ogAlternates}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(c.meta.ogTitle)}">
  <meta name="twitter:description" content="${esc(c.meta.ogDescription)}">
  <meta name="twitter:image" content="${ogImage}">
  <meta name="twitter:image:alt" content="${esc(c.meta.ogImageAlt)}">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@700;800&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap">
  <link rel="preload" as="image" href="${asset(heroImg)}" fetchpriority="high">
  <link rel="stylesheet" href="${asset('styles.css')}">
  <script defer src="${asset('app.js')}"></script>

  <script type="application/ld+json">
${jsonLd(c)}
  </script>
  <script type="application/json" id="page-data">${pageData(c)}</script>
</head>
<body>
  <a class="skip-link" href="#main">${esc(c.ui.skip)}</a>
  <div id="toast-region" class="toast-region" role="status" aria-live="polite"></div>
  <div class="lang-suggest" id="lang-suggest" lang="${content[altLang].htmlLang}" hidden>
    <span>${esc(c.ui.langSuggest)}</span>
    <a href="${content[altLang].path}" hreflang="${content[altLang].htmlLang}">${esc(c.ui.langSuggestCta)}</a>
    <button type="button" id="lang-suggest-close" aria-label="${esc(c.ui.langSuggestClose)}">✕</button>
  </div>

  <header class="site-header" id="site-header">
    <div class="header-inner">
      <a href="${c.path}" class="brand" aria-label="${esc(c.ui.homeLabel)}">
        <img src="${asset('assets/palace-logo.svg')}" alt="" width="200" height="54">
      </a>
      <nav class="main-nav" id="main-nav" aria-label="${esc(c.ui.navLabel)}">
        <ul>
            ${navList}
        </ul>
      </nav>
      <div class="header-actions">
        <div class="lang-switch" aria-label="${esc(c.ui.langLabel)}" role="group">${langSwitch}</div>
        <a class="btn btn-gold btn-sm header-cta" href="#donate">${esc(c.nav.cta)} <span aria-hidden="true">🐾</span></a>
        <button type="button" class="menu-toggle" id="menu-toggle" aria-expanded="false" aria-controls="main-nav" aria-label="${esc(c.ui.menuOpen)}" data-label-open="${esc(c.ui.menuOpen)}" data-label-close="${esc(c.ui.menuClose)}">
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>
  </header>

  <main id="main">
    <!-- HERO -->
    <section class="hero" aria-labelledby="hero-title">
      <div class="container hero-grid">
        <div class="hero-copy">
          <p class="eyebrow">${esc(c.hero.eyebrow)}</p>
          <p class="hero-kicker">${esc(c.hero.kicker)}</p>
          <h1 class="hero-title" id="hero-title">${esc(c.hero.title)}</h1>
          <p class="hero-lead">${md(c.hero.lead)}</p>
          <div class="hero-ctas">
            <a class="btn btn-gold btn-lg" href="#donate">${esc(c.hero.ctaPrimary)} <span aria-hidden="true">→</span></a>
            <a class="btn btn-ghost btn-lg" href="#thrones">${esc(c.hero.ctaSecondary)}</a>
          </div>
          ${c.hero.unit ? `<p class="unit-pill">🐟 ${md(c.hero.unit)}</p>` : ''}
          ${challengeBlock(c, true)}
        </div>
        <figure class="hero-figure">
          <img src="${asset(heroImg)}" alt="${esc(c.hero.imageAlt)}" width="480" height="480" fetchpriority="high" decoding="async">
        </figure>
      </div>
      <div class="container">
        <ul class="hero-hooks">
          ${c.hero.hooks
            .map(
              (h, i) => `<li><a href="${[VIDEOS.length ? '#videos' : '#cats', '#thrones', '#thrones'][i] || '#donate'}" class="hook">
            <span class="hook-icon" aria-hidden="true">${esc(h.icon)}</span>
            <span class="hook-title">${esc(h.title)}</span>
            <span class="hook-text">${esc(h.text)}</span>
          </a></li>`
            )
            .join('\n          ')}
        </ul>
      </div>
    </section>
${videosBlock(c)}
${thronesBlock(c)}

    <!-- WHY NOW -->
    <section class="urgent" aria-labelledby="urgent-title">
      <div class="container urgent-inner">
        <span class="urgent-icon" aria-hidden="true">🍼</span>
        <div>
          <h2 class="urgent-title" id="urgent-title">${esc(c.urgent.title)}</h2>
          <p>${md(c.urgent.text)}</p>
        </div>
        <a class="btn btn-gold btn-md" href="#donate">${esc(c.nav.cta)}</a>
      </div>
    </section>

    <!-- CATS -->
    <section class="section" id="cats" aria-labelledby="cats-title">
      <div class="container">
        <header class="section-head">
          <p class="kicker">${esc(c.cats.kicker)}</p>
          <h2 class="section-title" id="cats-title">${esc(c.cats.title)}</h2>
          <p class="section-sub">${md(c.cats.subtitle)}</p>
        </header>
        <div class="cats-grid">${config.cats.map((cat) => catCard(cat, c)).join('')}
        </div>
      </div>
    </section>

    <!-- STORY -->
    <section class="section section-alt" id="story" aria-labelledby="story-title">
      <div class="container narrow">
        <article class="story">
          <p class="kicker">${esc(c.story.kicker)}</p>
          <h2 class="section-title" id="story-title">${esc(c.story.title)}</h2>
          ${c.story.paragraphs.map((p) => `<p>${md(p)}</p>`).join('\n          ')}
          <blockquote class="story-quote"><p>${md(c.story.quote)}</p></blockquote>
          ${config.caretaker?.photo ? `<figure class="caretaker"><img src="${asset(config.caretaker.photo)}" alt="${esc(c.story.photoAlt)}" width="160" height="160" loading="lazy" decoding="async"></figure>` : ''}
          <p class="story-sign"><strong>${esc(c.story.signature)}</strong><span>${esc(c.story.signatureRole)}</span></p>
        </article>
      </div>
    </section>

    <!-- IMPACT -->
    <section class="section" id="impact" aria-labelledby="impact-title">
      <div class="container">
        <header class="section-head">
          <p class="kicker">${esc(c.impact.kicker)}</p>
          <h2 class="section-title" id="impact-title">${esc(c.impact.title)}</h2>
          <p class="section-sub">${md(c.impact.subtitle)}</p>
          ${c.impact.unit ? `<p class="unit-line">${md(c.impact.unit)}</p>` : ''}
        </header>
        ${goalBlock(c)}
        <div class="impact" id="impact-form">
          <fieldset class="tier-grid">
            <legend class="sr-only">${esc(c.impact.legend)}</legend>
            ${tiers
              .map(
                (t, i) => `<label class="tier">
              <input type="radio" name="tier" value="${i}"${i === def ? ' checked' : ''} data-amount="${t.amount}" data-title="${esc(t.title)}" data-impact="${esc(t.impact)}">
              <span class="tier-amount">${money(t.amount, c.currency, c)}</span>
              <span class="tier-title">${esc(t.title)}</span>
              <span class="tier-impact">${esc(t.impact)}</span>
            </label>`
              )
              .join('\n            ')}
          </fieldset>
          <div class="impact-result" aria-live="polite">
            <p class="impact-result-label">${esc(c.impact.resultLabel)}</p>
            <p class="impact-result-title" id="impact-title-out">${esc(tiers[def].title)}</p>
            <p class="impact-result-text" id="impact-text-out">${esc(tiers[def].impact)}</p>
            <a class="btn btn-gold btn-lg" href="#donate" id="impact-cta">${esc(c.impact.cta)} <span id="impact-amount-out">${money(tiers[def].amount, c.currency, c)}</span></a>
          </div>
        </div>
        <p class="impact-note">${esc(c.impact.note)}</p>
        ${progressBlock(c)}
      </div>
    </section>

    <!-- DONATE -->
    <section class="section section-alt" id="donate" aria-labelledby="donate-title">
      <div class="container">
        <header class="section-head">
          <p class="kicker">${esc(c.donate.kicker)}</p>
          <h2 class="section-title" id="donate-title">${esc(c.donate.title)}</h2>
          <p class="section-sub">${md(c.donate.subtitle)}</p>
        </header>
        ${challengeBlock(c)}
        <div class="pay-grid">${c.donate.order.map((m) => paymentCard(m, c)).join('')}
        </div>
        <div class="after-card">
          <h3>${esc(c.donate.after.title)}</h3>
          <p>${md(c.donate.after.text)}</p>
          <a class="btn btn-gold btn-md" href="${esc(mailto)}">${esc(c.donate.after.button)} <span aria-hidden="true">✉️</span></a>
          <p class="after-mail">${esc(mail)}</p>
        </div>
      </div>
    </section>

    <!-- WALL OF HONOR -->
    <section class="section" id="wall" aria-labelledby="wall-title">
      <div class="container narrow">
        <header class="section-head">
          <p class="kicker">${esc(c.wall.kicker)}</p>
          <h2 class="section-title" id="wall-title">${esc(c.wall.title)}</h2>
        </header>${wallBlock(c)}
      </div>
    </section>

    <!-- TRANSPARENCY -->
    <section class="section section-alt" id="transparency" aria-labelledby="transparency-title">
      <div class="container narrow">
        <header class="section-head">
          <p class="kicker">${esc(c.transparency.kicker)}</p>
          <h2 class="section-title" id="transparency-title">${esc(c.transparency.title)}</h2>
        </header>
        <div class="transparency-grid">
          <ul class="check-list">
            ${c.transparency.items.map((i) => `<li>${md(i)}</li>`).join('\n            ')}
          </ul>${costsBlock(c)}
        </div>
        <aside class="disclosure" aria-label="${esc(c.transparency.disclosureTitle)}">
          <strong>${esc(c.transparency.disclosureTitle)}:</strong> ${md(c.transparency.disclosure)}
        </aside>${updatesBlock(c)}${hasUpdatesPage(c.lang) ? `
        <p class="text-center"><a class="btn btn-outline btn-sm" href="${c.updatesPage.path}">${esc(c.updatesPage.seeAll)}</a></p>` : ''}
      </div>
    </section>

    <!-- SHARE -->
    <section class="section share" aria-labelledby="share-title">
      <div class="container narrow text-center">
        <h2 class="section-title" id="share-title">${esc(c.share.title)}</h2>
        <p class="section-sub">${md(c.share.text)}</p>
        <div class="share-row">
            ${shareLinks(c)}
            <button type="button" class="share-btn share-native js-only" id="share-native">${esc(c.share.native)}</button>
            <button type="button" class="share-btn share-copy js-only" id="share-copy">${esc(c.share.copyLink)}</button>
        </div>
      </div>
    </section>

    <!-- FAQ -->
    <section class="section section-alt" id="faq" aria-labelledby="faq-title">
      <div class="container narrow">
        <header class="section-head">
          <p class="kicker">${esc(c.faq.kicker)}</p>
          <h2 class="section-title" id="faq-title">${esc(c.faq.title)}</h2>
        </header>
        <div class="faq-list">
          ${c.faq.items
            .map(
              (f) => `<details class="faq-item">
            <summary><h3>${esc(f.q)}</h3></summary>
            <p>${md(f.a)}</p>
          </details>`
            )
            .join('\n          ')}
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">
        <img src="${asset('assets/palace-logo.svg')}" alt="Al-Meow Palace" width="180" height="48" loading="lazy" decoding="async">
        <p>${esc(c.footer.tagline)}</p>
      </div>
      <nav aria-label="${esc(c.footer.navTitle)}">
        <h2 class="footer-title">${esc(c.footer.navTitle)}</h2>
        <ul class="footer-links">
          ${navItems.map(([id, label]) => `<li><a href="#${id}">${esc(label)}</a></li>`).join('\n          ')}
        </ul>
      </nav>
      <div>
        <h2 class="footer-title">${esc(c.footer.contactTitle)}</h2>
        <p><a href="mailto:${esc(mail)}">${esc(mail)}</a></p>
        <p>📍 ${esc(config.contact.city)}, ${config.contact.country === 'PE' ? (lang === 'es' ? 'Perú' : 'Peru') : esc(config.contact.country)}</p>
        ${social ? `<h2 class="footer-title">${esc(c.footer.followTitle)}</h2><ul class="footer-links">${social}</ul>` : ''}
      </div>
    </div>
    <div class="container footer-bottom">
      <p class="footer-disclosure">${md(c.transparency.disclosure)}</p>
      <p>© ${YEAR} ${esc(c.footer.rights)} · ${esc(c.footer.updated)} <time datetime="${TODAY}">${formatDate(TODAY, c)}</time></p>
      <p class="footer-joke">${esc(c.footer.joke)}</p>
    </div>
  </footer>

  <div class="sticky-donate" id="sticky-donate">
    <span>${esc(stickyText)}</span>
    <a class="btn btn-gold btn-sm" href="#donate">${esc(c.ui.stickyCta)} 🐾</a>
  </div>
</body>
</html>
`;
}

function render404() {
  const es = content.es;
  const en = content.en;
  return `<!DOCTYPE html>
<!-- GENERATED FILE — do not edit by hand. -->
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>404 · Al-Meow Palace</title>
  <meta name="robots" content="noindex">
  <link rel="icon" href="${asset('assets/favicon.svg')}" type="image/svg+xml">
  <link rel="stylesheet" href="${asset('styles.css')}">
</head>
<body class="page-404">
  <main class="container narrow text-center notfound">
    <p class="notfound-cat" aria-hidden="true">🙀</p>
    <h1 class="section-title">404</h1>
    <p class="section-sub">Este gato se escondió… / This cat is hiding…</p>
    <p class="hero-ctas notfound-ctas">
      <a class="btn btn-gold btn-md" href="${es.path}">${esc(es.nav.cta)} · ES</a>
      <a class="btn btn-ghost btn-md" href="${en.path}">${esc(en.nav.cta)} · EN</a>
    </p>
  </main>
</body>
</html>
`;
}

/** Every generated page: [{ alternates: {lang: path}, image }] */
function allPages() {
  const pages = [{ alternates: Object.fromEntries(LANGS.map((l) => [l, content[l].path])), image: (l) => ogFile(l) }];
  for (const cat of config.cats) {
    const alts = Object.fromEntries(LANGS.filter((l) => hasCatPage(l, cat)).map((l) => [l, catPath(l, cat.id)]));
    if (Object.keys(alts).length) pages.push({ alternates: alts, image: () => cat.photo });
  }
  const upAlts = Object.fromEntries(LANGS.filter(hasUpdatesPage).map((l) => [l, content[l].updatesPage.path]));
  if (Object.keys(upAlts).length) pages.push({ alternates: upAlts, image: () => realUpdates().find((u) => u.image)?.image });
  return pages;
}
function renderSitemap() {
  const urls = allPages()
    .flatMap(({ alternates, image }) => {
      const alts = Object.entries(alternates)
        .map(([l, p]) => `    <xhtml:link rel="alternate" hreflang="${content[l].htmlLang}" href="${SITE + p}"/>`)
        .concat(alternates[DEFAULT_LANG] ? [`    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE + alternates[DEFAULT_LANG]}"/>`] : [])
        .join('\n');
      return Object.entries(alternates).map(([l, p]) => {
        const img = image(l);
        return `  <url>
    <loc>${SITE + p}</loc>
    <lastmod>${TODAY}</lastmod>
${alts}${img ? `
    <image:image><image:loc>${SITE}${asset(img)}</image:loc></image:image>` : ''}
  </url>`;
      });
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls}
</urlset>
`;
}

function renderManifest() {
  return `${JSON.stringify(
    {
      name: 'Al-Meow Palace',
      short_name: 'Al-Meow',
      description: plain(content[DEFAULT_LANG].meta.description),
      lang: content[DEFAULT_LANG].htmlLang,
      start_url: '/',
      display: 'standalone',
      background_color: '#0A0A0C',
      theme_color: '#0A0A0C',
      icons: [
        { src: asset('assets/icon-192.png'), sizes: '192x192', type: 'image/png' },
        { src: asset('assets/icon-512.png'), sizes: '512x512', type: 'image/png' },
        { src: asset('assets/icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2
  )}\n`;
}

/* ---------- write ---------- */
function out(path, data) {
  const file = join(ROOT, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  console.log(`  ✓ ${path}`);
}

console.log('Building Al-Meow Palace…');
// Remove previously generated sub-pages so deleted cats/updates never linger online.
for (const lang of LANGS) {
  for (const dir of [content[lang].catPage.base, content[lang].updatesPage.path]) rmSync(join(ROOT, dir.replace(/^\//, '')), { recursive: true, force: true });
}
for (const lang of LANGS) {
  const c = content[lang];
  const p = c.path === '/' ? 'index.html' : `${c.path.replace(/^\//, '')}index.html`;
  out(p, renderPage(lang));
  if (c.meta.title.length > 60) warnings.push(`[${lang}] title tiene ${c.meta.title.length} caracteres (ideal ≤ 60)`);
  if (c.meta.description.length > 160) warnings.push(`[${lang}] description tiene ${c.meta.description.length} caracteres (ideal ≤ 160)`);
}
for (const lang of LANGS) {
  for (const cat of config.cats) {
    if (hasCatPage(lang, cat)) out(`${catPath(lang, cat.id).replace(/^\//, '')}index.html`, renderCatPage(lang, cat));
    else if (cat.photo && !content[lang].cats.items[cat.id]?.story?.length) {
      warnings.push(`[${lang}] ${cat.id}: tiene foto; agrega "story" (≥ ${MIN_STORY_WORDS} palabras) en ${lang}.json para crear su página propia.`);
    }
  }
  if (hasUpdatesPage(lang)) out(`${content[lang].updatesPage.path.replace(/^\//, '')}index.html`, renderUpdatesPage(lang));
}
out('llms.txt', renderLlms());
if (/^[a-f0-9]{32}$/.test(config.indexNowKey || '')) out(`${config.indexNowKey}.txt`, config.indexNowKey);
out('404.html', render404());
out('sitemap.xml', renderSitemap());
out('site.webmanifest', renderManifest());

if (!config.fundraising?.monthlyGoal) warnings.push('Sin meta mensual (fundraising.monthlyGoal): la barra de progreso está oculta.');
if (!config.monthlyCosts?.length) warnings.push('Sin gastos mensuales (monthlyCosts): la tabla de gastos está oculta.');
if (!config.cats.some((x) => x.photo)) warnings.push('Ningún gato tiene foto real (cats[].photo). Las fotos reales aumentan mucho las donaciones.');
if (!Object.values(config.social || {}).some(Boolean)) warnings.push('Sin redes sociales configuradas (social).');

if (warnings.length) {
  console.log('\nAvisos:');
  for (const w of warnings) console.log(`  • ${w}`);
}
console.log('\nListo.');
