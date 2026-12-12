/* ============================================================
   Country Confidence Briefs - generator
   node build.js
     -> out/<country>.txt   (paste into a ThriveCart Learn HTML block)
     -> out/airtable-import.csv  (Resource Finder records)
   ============================================================ */

const fs = require('fs');
const path = require('path');
const briefs = require('./briefs-data.js');

const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

/* government entry pages - verified 11 Dec 2026 */
const GOV = [
  ['United States', s => `https://travel.state.gov/en/international-travel/travel-advisories/${s}.html`, 'travel.state.gov'],
  ['Canada',        s => `https://travel.gc.ca/destinations/${s}`,                                      'travel.gc.ca'],
  ['United Kingdom',s => `https://www.gov.uk/foreign-travel-advice/${s}/entry-requirements`,            'gov.uk'],
  ['Australia',     s => `https://www.smartraveller.gov.au/destinations/asia/${s}`,                     'smartraveller.gov.au'],
  ['New Zealand',   s => `https://safetravel.govt.nz/${s}`,                                             'safetravel.govt.nz']
];
const NZ_NOTE = "Safety advisories. For entry rules, check the destination's own immigration site.";

const esc = s => String(s).replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;');

function bullets(items, cls) {
  return items.map(([lead, body]) =>
    `      <li><span class="ccb-lead">${esc(lead)}</span>${body ? ' ' + body : ''}</li>`
  ).join('\n');
}

function checks(items, slug) {
  return items.map(([lead, body], i) => {
    const id = `${slug}-${i + 1}`;
    return `      <li>
        <input type="checkbox" id="${id}">
        <label for="${id}"><span class="ccb-lead">${esc(lead)}</span>${body ? ' ' + body : ''}</label>
      </li>`;
  }).join('\n');
}

function moreBlock(links, who) {
  if (!links || !links.length) return '';
  const lis = links.map(([title, url, note]) =>
    `        <li><a href="${url}" target="_blank" rel="noopener">${esc(title)}</a>${note ? ` <span class="ccb-caveat">(${esc(note)})</span>` : ''}</li>`
  ).join('\n');
  return `
    <div class="ccb-more">
      <p class="ccb-more-h">For more info from ${esc(who)}</p>
      <ul>
${lis}
      </ul>
    </div>`;
}

function govList(b) {
  let rows = GOV.map(([label, fn, display]) => {
    const extra = label === 'New Zealand' ? `\n        <small>${NZ_NOTE}</small>` : '';
    return `      <li><span class="ccb-ctry">${label}</span><a href="${fn(b.slug)}" target="_blank" rel="noopener">${display}</a>${extra}</li>`;
  });
  if (b.extraGov) {
    const [label, url, display] = b.extraGov;
    rows.push(`      <li><span class="ccb-ctry">${esc(label)}</span><a href="${url}" target="_blank" rel="noopener">${display}</a></li>`);
  }
  return rows.join('\n');
}

const CSS = fs.readFileSync(path.join(__dirname, 'brief.css'), 'utf8');

function render(b) {
  const who = b.reviewer.name.split(' ')[0].replace(/,$/, '');
  const whoLabel = b.reviewer.name.includes(' and ') ? b.reviewer.name : who;

  return `<!-- ============================================================
     ${b.name.toUpperCase()} - Country Confidence Brief
     DIY Trip Summit Asia 2027 / First Class Pass
     Generated from briefs-data.js - do not hand-edit, edit the source
     ============================================================ -->
<style>
${CSS}</style>

<div class="ccb-wrap">

  <header class="ccb-mast">
    <p class="ccb-eyebrow">Country Confidence Brief &nbsp;&middot;&nbsp; First Class Pass</p>
    <h1 class="ccb-title"><span class="ccb-flag">${b.flag}</span> ${esc(b.name)}</h1>
    <p class="ccb-standfirst">What catches North American travelers off guard, and what to do about it before you go.</p>
  </header>

  <div class="ccb-reviewer">
    <img class="ccb-face" src="${b.reviewer.photo}" alt="${esc(b.reviewer.name)}">
    <div class="ccb-rev-meta">
      <p class="ccb-rev-label">Reviewed by ${/^[AEIOU]/.test(b.name) ? 'an' : 'a'} ${esc(b.name)} expert</p>
      <p class="ccb-rev-name"><a href="${b.reviewer.url}" target="_blank" rel="noopener">${esc(b.reviewer.name)}</a></p>
      <p class="ccb-rev-brand">${esc(b.reviewer.brand)}</p>
    </div>
  </div>

  <div class="ccb-tools">
    <button class="ccb-btn" onclick="window.print()">Print or save as PDF</button>
    <button class="ccb-btn ccb-btn-ghost" id="ccb-reset-${b.slug}">Clear checkmarks</button>
    <span class="ccb-tip">Your checkmarks save on this device.</span>
  </div>

  <section class="ccb-sec">
    <h2 class="ccb-h2"><span class="ccb-num">1</span>Before you go</h2>
    <p class="ccb-sec-note">Things to set up, download, pack, or book before you leave home.</p>

    <ul class="ccb-check">
${checks(b.before, b.slug)}
    </ul>
${moreBlock(b.beforeMore, whoLabel)}
  </section>

  <section class="ccb-sec">
    <h2 class="ccb-h2"><span class="ccb-num">2</span>Once you're there</h2>

    <ul class="ccb-facts">
${bullets(b.once)}
    </ul>
${moreBlock(b.onceMore, whoLabel)}
  </section>

  <section class="ccb-sec">
    <h2 class="ccb-h2"><span class="ccb-num">3</span>Entry requirements</h2>

    <p class="ccb-asof">${b.entryLead}</p>

    <ul class="ccb-gov">
${govList(b)}
    </ul>
${b.entryNote ? `
    <div class="ccb-revnote">
      <p class="ccb-more-h">From our reviewer</p>
      ${b.entryNote}
    </div>` : ''}${moreBlock(b.entryMore, whoLabel)}
  </section>

  <p class="ccb-foot">
    <span class="ccb-checked">Checked by ${esc(b.reviewer.name)} of ${esc(b.reviewer.brand)} on ${esc(b.reviewer.date)}.</span>
    Part of your First Class Pass &middot; DIY Trip Summit Asia 2027 &middot; Intentional Travelers
  </p>

</div>

<script>
(function () {
  var KEY = 'ccb-${b.slug}-v1';
  var scope = document.currentScript.previousElementSibling;
  var boxes = document.querySelectorAll('.ccb-check input[id^="${b.slug}-"]');

  function save() {
    try {
      var state = {};
      boxes.forEach(function (x) { if (x.checked) state[x.id] = 1; });
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {}
  }
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    boxes.forEach(function (x) { if (saved[x.id]) x.checked = true; });
  } catch (e) {}

  boxes.forEach(function (x) { x.addEventListener('change', save); });

  var reset = document.getElementById('ccb-reset-${b.slug}');
  if (reset) reset.addEventListener('click', function () {
    boxes.forEach(function (x) { x.checked = false; });
    save();
  });
})();
</script>
`;
}

/* ---- write lesson blocks ---- */
briefs.forEach(b => {
  fs.writeFileSync(path.join(OUT, `${b.slug}.txt`), render(b), 'utf8');
});

/* ---- write a browsable preview of all 12 ---- */
const preview = briefs.map(b => render(b)).join('\n<hr style="margin:70px 0;border:none;border-top:3px dashed #ccc">\n');
fs.writeFileSync(path.join(OUT, 'preview-all.html'),
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>All 12 briefs</title></head><body style="background:#f4f5f6;padding:24px 12px">${preview}</body></html>`, 'utf8');

/* ---- Airtable import ---- */
const csvCell = v => `"${String(v).replace(/"/g, '""')}"`;
const strip = h => String(h).replace(/<[^>]+>/g, '');

const rows = [['Country','Slug','Reviewer','Reviewer brand','Reviewer URL','Reviewed','Before you go','Once you there','Entry notes','Resource links','Search keywords']];
briefs.forEach(b => {
  const allLinks = [].concat(b.beforeMore || [], b.onceMore || [], b.entryMore || [])
    .map(([t, u]) => `${strip(t)} | ${u}`).join('\n');
  const kw = [b.name, b.reviewer.name, b.reviewer.brand]
    .concat(b.before.map(x => strip(x[0])))
    .concat(b.once.map(x => strip(x[0]))).join('; ');
  rows.push([
    b.name, b.slug, b.reviewer.name, b.reviewer.brand, b.reviewer.url, b.reviewer.date,
    b.before.map(x => `${strip(x[0])} ${strip(x[1])}`.trim()).join('\n'),
    b.once.map(x => `${strip(x[0])} ${strip(x[1])}`.trim()).join('\n'),
    strip(b.entryNote || ''),
    allLinks,
    kw
  ]);
});
fs.writeFileSync(path.join(OUT, 'airtable-import.csv'),
  rows.map(r => r.map(csvCell).join(',')).join('\n'), 'utf8');

console.log(`Built ${briefs.length} lesson blocks + preview + Airtable CSV into out/`);

/* ---- copy-paste page, matching the repo's learn-blocks.html pattern ---- */
const enc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const sections = briefs.map(b => {
  const html = render(b);
  return `<section id="${b.slug}"><h2>${b.flag} ${esc(b.name)}</h2>` +
    `<p class="meta">Reviewed by ${esc(b.reviewer.name)} &middot; ${esc(b.reviewer.brand)} &middot; <span class="ok">Ready to copy</span></p>` +
    `<textarea readonly rows="6">${enc(html)}</textarea>` +
    `<p><button type="button" class="copy">Copy HTML</button></p></section>`;
}).join('\n');

fs.writeFileSync(path.join(OUT, 'briefs-blocks.html'),
`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Country Confidence Brief blocks</title><style>body{font-family:Arial,sans-serif;max-width:900px;margin:30px auto;padding:0 20px;color:#1a1a1a}.how{background:#f6f5f3;border-left:4px solid #D4E17D;padding:12px 16px;font-size:15px;line-height:1.5}section{border-bottom:1px solid #e9e7e4;padding:22px 0}h2{font-size:19px;margin:0 0 4px}section:target{background:#fffbea}.meta{color:#666;margin:0 0 10px;font-size:14px}.ok{color:#2e7d32;font-weight:700}textarea{width:100%;font:12px/1.4 monospace}button{background:#F2C181;border:0;border-radius:6px;padding:9px 18px;font-weight:700;cursor:pointer}</style></head><body>
<p class="how"><strong>For each country:</strong> click <em>Copy HTML</em> and paste it into that country's lesson HTML block in ThriveCart Learn. Content comes from <code>scripts/country-briefs/briefs-data.js</code> - fix mistakes there, run <code>node build.js</code>, then copy again. Built by the generator; do not edit this page.</p>
${sections}
<script>
document.querySelectorAll('.copy').forEach(function(btn){
  btn.addEventListener('click', function(){
    var ta = btn.closest('section').querySelector('textarea');
    ta.select(); document.execCommand('copy');
    var o = btn.textContent; btn.textContent = 'Copied'; setTimeout(function(){ btn.textContent = o; }, 1500);
  });
});
</script>
</body></html>`, 'utf8');
console.log('Built briefs-blocks.html copy page');
