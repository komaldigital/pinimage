// ── State ──────────────────────────────────────────────────────────────────
let kwData = null;
let selectedKws = [];
let genPins = [];
let affPins = [];
let queue = [];
let viralData = null;

// ── Navigation ──────────────────────────────────────────────────────────────
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
  document.getElementById('page-' + name).classList.add('active');
  document.querySelectorAll(`[data-page="${name}"]`).forEach(el => el.classList.add('active'));
}

// ── Claude API ──────────────────────────────────────────────────────────────
async function callClaude(prompt, maxTokens = 1200) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }]
    })
  });
  if (!res.ok) throw new Error('API error ' + res.status);
  const d = await res.json();
  return d.content.map(i => i.text || '').join('').trim().replace(/```json|```/g, '').trim();
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function volClass(v) { return v === 'High' ? 'b-green' : v === 'Medium' ? 'b-amber' : 'b-gray'; }
function compClass(c) { return c === 'Low' ? 'b-teal' : c === 'Medium' ? 'b-amber' : 'b-red'; }
function trendClass(t) { return t === 'Rising' ? 'b-green' : t === 'Seasonal' ? 'b-purple' : 'b-gray'; }

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2800);
}

function setLoading(prefix, on) {
  const l = document.getElementById(prefix + '-loading');
  if (l) on ? l.classList.remove('hidden') : l.classList.add('hidden');
}

function setBtnDisabled(id, on) {
  const b = document.getElementById(id);
  if (b) b.disabled = on;
}

function updateQueueBadge() {
  document.getElementById('queueBadge').textContent = queue.length + ' pin' + (queue.length !== 1 ? 's' : '') + ' ready';
}

// ── Module 01: Keyword Research ─────────────────────────────────────────────
async function runResearch() {
  const niche = document.getElementById('nicheInput').value.trim();
  if (!niche) { toast('Enter a niche first'); return; }
  document.getElementById('r-results').classList.add('hidden');
  setLoading('r', true);
  setBtnDisabled('researchBtn', true);
  try {
    const txt = await callClaude(`You are a Pinterest SEO expert. Niche: "${niche}".
Return ONLY valid JSON (no markdown, no explanation):
{
  "summary":{"total":10,"competition":"Medium","topKw":"<best keyword>","trendScore":8},
  "core":[{"kw":"<keyword>","vol":"High|Medium|Low","comp":"Low|Medium|High","trend":"Rising|Stable|Seasonal"}],
  "longtail":[{"kw":"<3-6 word phrase>","vol":"High|Medium|Low","comp":"Low|Medium|High"}],
  "titles":[{"title":"<Pinterest optimised title with number where natural>","type":"List|How-to|Inspirational|Before & After|Checklist"}]
}
core=8 items, longtail=8 items, titles=6 items. Only JSON.`);
    kwData = JSON.parse(txt);
    selectedKws = kwData.core.map(k => k.kw);
    renderResearch(kwData);
  } catch (e) { toast('Error — please try again'); console.error(e); }
  finally { setLoading('r', false); setBtnDisabled('researchBtn', false); }
}

function renderResearch(d) {
  const s = d.summary;
  document.getElementById('r-stats').innerHTML = `
    <div class="stat-card"><div class="stat-label">Keywords found</div><div class="stat-value">${s.total}</div></div>
    <div class="stat-card"><div class="stat-label">Avg competition</div><div class="stat-value">${s.competition}</div></div>
    <div class="stat-card"><div class="stat-label">Trend score</div><div class="stat-value">${s.trendScore}<span style="font-size:14px;color:var(--text3)">/10</span></div></div>
    <div class="stat-card"><div class="stat-label">Top opportunity</div><div class="stat-value" style="font-size:14px;line-height:1.3">${s.topKw}</div></div>`;

  document.getElementById('r-pills').innerHTML = d.core.map(k => `
    <span class="kw-pill sel" data-kw="${escHtml(k.kw)}" onclick="toggleKw(this)">
      ${escHtml(k.kw)}
      <span class="badge ${volClass(k.vol)}">${k.vol}</span>
      <span class="badge ${trendClass(k.trend)}">${k.trend}</span>
    </span>`).join('');

  document.getElementById('r-longtail').innerHTML = d.longtail.map(k => `
    <span class="kw-pill" data-kw="${escHtml(k.kw)}" onclick="toggleKw(this)">
      ${escHtml(k.kw)}
      <span class="badge ${compClass(k.comp)}">${k.comp} comp</span>
    </span>`).join('');

  document.getElementById('r-titles').innerHTML = d.titles.map(t => `
    <div class="title-card" onclick="useTitle(this)" data-title="${escHtml(t.title)}">
      <div class="title-type">${t.type}</div>
      <div class="title-text">${escHtml(t.title)}</div>
    </div>`).join('');

  document.getElementById('r-results').classList.remove('hidden');
}

function toggleKw(el) {
  const kw = el.dataset.kw;
  el.classList.toggle('sel');
  if (el.classList.contains('sel')) {
    if (!selectedKws.includes(kw)) selectedKws.push(kw);
  } else {
    selectedKws = selectedKws.filter(k => k !== kw);
  }
}

function useTitle(el) {
  document.getElementById('genTopic').value = el.dataset.title;
  showPage('generator');
  toast('Title loaded into generator');
}

function sendToGenerator() {
  if (selectedKws.length === 0) { toast('Select at least one keyword'); return; }
  const pills = document.getElementById('gen-kw-pills');
  pills.innerHTML = selectedKws.map(k => `<span class="kw-pill sel">${escHtml(k)}</span>`).join('');
  document.getElementById('gen-kw-row').classList.remove('hidden');
  showPage('generator');
  toast(selectedKws.length + ' keywords sent to generator');
}

function exportKwCSV() {
  if (!kwData) return;
  const rows = [['Keyword', 'Type', 'Volume', 'Competition', 'Trend']];
  kwData.core.forEach(k => rows.push([k.kw, 'Core', k.vol, k.comp, k.trend]));
  kwData.longtail.forEach(k => rows.push([k.kw, 'Long-tail', k.vol, k.comp, '']));
  downloadCSV(rows, 'pinsyft-keywords.csv');
}

// ── Module 02: Pin Generator ─────────────────────────────────────────────────
async function runGenerator() {
  const topic = document.getElementById('genTopic').value.trim();
  const count = parseInt(document.getElementById('genCount').value);
  const style = document.getElementById('genStyle').value;
  if (!topic) { toast('Enter a topic or URL'); return; }
  document.getElementById('gen-results').classList.add('hidden');
  setLoading('gen', true);
  setBtnDisabled('genBtn', true);
  const kwHint = selectedKws.length > 0 ? `Incorporate these keywords naturally: ${selectedKws.slice(0, 6).join(', ')}.` : '';
  const styleHint = style !== 'mixed' ? `All pins should be ${style} style.` : '';
  try {
    const txt = await callClaude(`Pinterest content expert. Topic: "${topic}". ${kwHint} ${styleHint}
Create ${count} optimised Pinterest pins. Return ONLY JSON array:
[{
  "title":"<pin title max 100 chars>",
  "description":"<2-3 sentence pin description with keywords>",
  "overlayText":"<short punchy text for image overlay, max 6 words>",
  "imagePrompt":"<detailed AI image generation prompt, photorealistic style>",
  "pinType":"Inspirational|How-to|List|Before & After|Tips|Checklist",
  "keywords":["kw1","kw2","kw3"]
}]
Only the JSON array, no markdown.`, 1400);
    genPins = JSON.parse(txt);
    renderPins('gen-pins', genPins, 'gen');
    document.getElementById('gen-results').classList.remove('hidden');
  } catch (e) { toast('Error generating — please try again'); console.error(e); }
  finally { setLoading('gen', false); setBtnDisabled('genBtn', false); }
}

function renderPins(containerId, pins, prefix) {
  document.getElementById(containerId).innerHTML = pins.map((p, i) => `
    <div class="pin-card">
      <div class="pin-thumb">${escHtml(p.overlayText)}</div>
      <div class="pin-body">
        <div class="pin-title">${escHtml(p.title)}</div>
        <div class="pin-desc">${escHtml(p.description)}</div>
        <div class="pin-overlay"><strong>Overlay:</strong> ${escHtml(p.overlayText)}</div>
        <div class="pin-prompt">${escHtml(p.imagePrompt)}</div>
        <div class="pin-badges">
          <span class="badge b-accent">${p.pinType}</span>
          ${(p.keywords || []).slice(0, 3).map(k => `<span class="badge b-gray">${escHtml(k)}</span>`).join('')}
        </div>
      </div>
      <div class="pin-actions">
        <button class="btn-ghost btn-sm" onclick="addPinToQueue('${prefix}',${i})">+ Queue</button>
        <button class="btn-ghost btn-sm" onclick="copyPinText('${prefix}',${i})">Copy</button>
      </div>
    </div>`).join('');
}

function addPinToQueue(prefix, i) {
  const pins = prefix === 'gen' ? genPins : affPins;
  const p = pins[i];
  queue.push({ title: p.title, desc: p.description, board: '', url: '', date: '', status: 'Draft' });
  updateQueue();
  toast('Pin added to queue');
}

function addAllToQueue() {
  genPins.forEach(p => queue.push({ title: p.title, desc: p.description, board: '', url: '', date: '', status: 'Draft' }));
  updateQueue();
  showPage('bulk');
  toast(genPins.length + ' pins added to queue');
}

function addAffToQueue() {
  affPins.forEach(p => queue.push({ title: p.title, desc: p.description, board: '', url: document.getElementById('affLink').value, date: '', status: 'Draft' }));
  updateQueue();
  showPage('bulk');
  toast(affPins.length + ' money pins added to queue');
}

function copyPinText(prefix, i) {
  const pins = prefix === 'gen' ? genPins : affPins;
  const p = pins[i];
  const text = `Title: ${p.title}\n\nDescription: ${p.description}\n\nOverlay: ${p.overlayText}`;
  navigator.clipboard.writeText(text).then(() => toast('Copied to clipboard'));
}

// ── Module 03: Viral Analyzer ────────────────────────────────────────────────
async function runViral() {
  const niche = document.getElementById('viralNiche').value.trim();
  const sort = document.getElementById('viralSort').value;
  if (!niche) { toast('Enter a niche to analyze'); return; }
  document.getElementById('v-results').classList.add('hidden');
  setLoading('v', true);
  setBtnDisabled('viralBtn', true);
  try {
    const txt = await callClaude(`Pinterest viral content analyst. Niche: "${niche}". Simulate top performing pins sorted by ${sort}.
Return ONLY JSON:
{
  "stats":{"analyzed":100,"avgEngagement":"4.8%","topFormat":"Infographic","bestPostTime":"Saturday 8pm EST"},
  "insights":["<insight 1>","<insight 2>","<insight 3>"],
  "pins":[{
    "title":"<viral pin title>",
    "whyItWorks":"<one sentence explanation>",
    "format":"Infographic|Recipe card|Step-by-step|Quote|Before & After|Checklist|Carousel",
    "engagementRate":"<3-14>%",
    "saves":<number 500-50000>,
    "likes":<number 200-20000>,
    "ageInDays":<number 1-180>,
    "colorScheme":"<dominant colors>",
    "hook":"<the opening hook text of this pin>"
  }]
}
pins=8 items. Only JSON.`);
    viralData = JSON.parse(txt);
    renderViral(viralData);
  } catch (e) { toast('Error analyzing — please try again'); console.error(e); }
  finally { setLoading('v', false); setBtnDisabled('viralBtn', false); }
}

function renderViral(d) {
  const s = d.stats;
  document.getElementById('v-stats').innerHTML = `
    <div class="stat-card"><div class="stat-label">Pins analyzed</div><div class="stat-value">${s.analyzed}</div></div>
    <div class="stat-card"><div class="stat-label">Avg engagement</div><div class="stat-value">${s.avgEngagement}</div></div>
    <div class="stat-card"><div class="stat-label">Top format</div><div class="stat-value" style="font-size:15px">${s.topFormat}</div></div>
    <div class="stat-card"><div class="stat-label">Best post time</div><div class="stat-value" style="font-size:13px;line-height:1.3">${s.bestPostTime}</div></div>`;

  document.getElementById('v-pins').innerHTML = d.pins.map((p, i) => `
    <div class="pin-card">
      <div class="pin-thumb" style="background:var(--accent-dim);border-color:rgba(232,54,93,0.2);color:var(--accent2);font-size:11px;font-weight:500">${p.engagementRate}</div>
      <div class="pin-body">
        <div class="pin-title">${escHtml(p.title)}</div>
        <div class="pin-desc">${escHtml(p.whyItWorks)}</div>
        <div class="pin-overlay"><strong>Hook:</strong> ${escHtml(p.hook)}</div>
        <div class="pin-badges">
          <span class="badge b-purple">${p.format}</span>
          <span class="badge b-green">${Number(p.saves).toLocaleString()} saves</span>
          <span class="badge b-teal">${Number(p.likes).toLocaleString()} likes</span>
          <span class="badge b-gray">${p.ageInDays}d old</span>
        </div>
      </div>
      <div class="pin-actions">
        <button class="btn-ghost btn-sm" onclick="useViralAsInspiration(${i})">Inspire →</button>
      </div>
    </div>`).join('');

  if (d.insights && d.insights.length) {
    const insightHtml = `<div style="margin-bottom:1rem">
      <div class="section-label">Key insights</div>
      ${d.insights.map(ins => `<div style="background:var(--card);border:1px solid var(--border);border-left:3px solid var(--accent);border-radius:var(--radius);padding:10px 14px;margin-bottom:8px;font-size:13px;color:var(--text2)">${escHtml(ins)}</div>`).join('')}
    </div>`;
    document.getElementById('v-results').insertAdjacentHTML('afterbegin', insightHtml);
  }

  document.getElementById('v-results').classList.remove('hidden');
}

function useViralAsInspiration(i) {
  const p = viralData.pins[i];
  document.getElementById('genTopic').value = `Inspired by viral ${p.format} format: ${p.title}`;
  showPage('generator');
  toast('Viral pin loaded as inspiration');
}

function viralToGenerator() {
  if (!viralData) return;
  useViralAsInspiration(0);
}

// ── Module 04: Bulk CSV ──────────────────────────────────────────────────────
function addManualPin() {
  const title = document.getElementById('bulkTitle').value.trim();
  const board = document.getElementById('bulkBoard').value.trim();
  const url = document.getElementById('bulkUrl').value.trim();
  if (!title) { toast('Enter a pin title'); return; }
  queue.push({ title, desc: '', board, url, date: '', status: 'Draft' });
  document.getElementById('bulkTitle').value = '';
  updateQueue();
  toast('Pin added to queue');
}

function updateQueue() {
  const tbody = document.getElementById('csvBody');
  const isEmpty = queue.length === 0;
  document.getElementById('bulk-empty').classList.toggle('hidden', !isEmpty);
  document.getElementById('bulk-table-wrap').classList.toggle('hidden', isEmpty);

  tbody.innerHTML = queue.map((q, i) => `
    <tr>
      <td><input value="${escAttr(q.title)}" onchange="queue[${i}].title=this.value" /></td>
      <td><input value="${escAttr(q.desc)}" placeholder="Description..." onchange="queue[${i}].desc=this.value" /></td>
      <td><input value="${escAttr(q.board)}" placeholder="Board name" onchange="queue[${i}].board=this.value" /></td>
      <td><input value="${escAttr(q.url)}" placeholder="https://..." onchange="queue[${i}].url=this.value" /></td>
      <td><input type="date" value="${escAttr(q.date)}" onchange="queue[${i}].date=this.value;queue[${i}].status='Scheduled';updateQueue()" /></td>
      <td><span class="badge ${q.status === 'Scheduled' ? 'b-green' : 'b-gray'}">${q.status}</span></td>
      <td><button class="btn-ghost btn-sm" onclick="removePin(${i})" style="padding:0 8px;color:var(--text3)">✕</button></td>
    </tr>`).join('');

  const boards = new Set(queue.map(q => q.board).filter(Boolean));
  const sched = queue.filter(q => q.status === 'Scheduled').length;
  document.getElementById('q-count').textContent = queue.length;
  document.getElementById('q-sched').textContent = sched;
  document.getElementById('q-reach').textContent = (queue.length * 420).toLocaleString();
  document.getElementById('q-boards').textContent = boards.size;
  updateQueueBadge();
}

function removePin(i) { queue.splice(i, 1); updateQueue(); }

function scheduleAll() {
  if (queue.length === 0) { toast('No pins in queue'); return; }
  let d = new Date();
  queue.forEach((p, i) => {
    if (i > 0) d.setDate(d.getDate() + 3);
    p.date = d.toISOString().split('T')[0];
    p.status = 'Scheduled';
  });
  updateQueue();
  toast('All pins scheduled 3 days apart');
}

function exportCSV() {
  if (queue.length === 0) { toast('No pins to export'); return; }
  const rows = [['Title', 'Description', 'Link', 'Board', 'Publish date']];
  queue.forEach(p => rows.push([p.title, p.desc, p.url, p.board, p.date]));
  downloadCSV(rows, 'pinterest-bulk-upload.csv');
  toast('CSV exported — upload to Pinterest Bulk Pin Creator');
}

function clearQueue() {
  if (queue.length === 0) return;
  if (confirm('Clear all ' + queue.length + ' pins from queue?')) {
    queue = [];
    updateQueue();
    toast('Queue cleared');
  }
}

// ── Module 05: Video Scripts ─────────────────────────────────────────────────
async function runScripts() {
  const topic = document.getElementById('scriptTopic').value.trim();
  const len = document.getElementById('scriptLen').value;
  const tone = document.getElementById('scriptTone').value;
  if (!topic) { toast('Enter a topic first'); return; }
  document.getElementById('s-results').classList.add('hidden');
  setLoading('s', true);
  setBtnDisabled('scriptBtn', true);
  try {
    const txt = await callClaude(`Pinterest video pin script writer. Topic: "${topic}". Length: ${len} seconds. Tone: ${tone}.
Create 3 video pin scripts. Return ONLY JSON array:
[{
  "scriptNum":1,
  "hook":"<first 3 seconds — attention-grabbing opening line>",
  "body":"<main content — ${len === '15' ? '1-2' : len === '30' ? '3-4' : '5-7'} punchy sentences>",
  "cta":"<call to action — save, follow, click link>",
  "textOverlays":["<overlay 1>","<overlay 2>","<overlay 3>"],
  "visualNotes":"<brief direction for what to show on screen>",
  "hashtags":["#tag1","#tag2","#tag3","#tag4","#tag5"]
}]
Only JSON array.`, 1400);
    const scripts = JSON.parse(txt);
    renderScripts(scripts);
    document.getElementById('s-results').classList.remove('hidden');
  } catch (e) { toast('Error — please try again'); console.error(e); }
  finally { setLoading('s', false); setBtnDisabled('scriptBtn', false); }
}

function renderScripts(scripts) {
  document.getElementById('s-scripts').innerHTML = scripts.map((s, i) => `
    <div class="script-card">
      <div class="script-header">
        <span class="script-num">Script ${s.scriptNum || i + 1}</span>
        <button class="btn-ghost btn-sm" onclick="copyScript(${i})">Copy script</button>
      </div>
      <div class="script-section">
        <div class="script-section-label">Hook (0-3s)</div>
        <div class="script-text">${escHtml(s.hook)}</div>
      </div>
      <div class="script-section">
        <div class="script-section-label">Body</div>
        <div class="script-text">${escHtml(s.body)}</div>
      </div>
      <div class="script-section">
        <div class="script-section-label">Call to action</div>
        <div class="script-text">${escHtml(s.cta)}</div>
      </div>
      <div class="script-section">
        <div class="script-section-label">Text overlays</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${(s.textOverlays || []).map(o => `<span class="badge b-purple" style="font-size:12px;padding:4px 10px">${escHtml(o)}</span>`).join('')}
        </div>
      </div>
      <div class="script-section">
        <div class="script-section-label">Visual notes</div>
        <div class="script-text" style="color:var(--text2)">${escHtml(s.visualNotes)}</div>
      </div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:0.5rem">
        ${(s.hashtags || []).map(h => `<span class="badge b-gray">${escHtml(h)}</span>`).join('')}
      </div>
    </div>`).join('');

  window._scripts = scripts;
}

function copyScript(i) {
  const s = window._scripts[i];
  const text = `HOOK:\n${s.hook}\n\nBODY:\n${s.body}\n\nCTA:\n${s.cta}\n\nOVERLAYS:\n${(s.textOverlays || []).join(' | ')}\n\nHASHTAGS:\n${(s.hashtags || []).join(' ')}`;
  navigator.clipboard.writeText(text).then(() => toast('Script copied to clipboard'));
}

// ── Module 06: Affiliate Link Manager ───────────────────────────────────────
async function runAffiliate() {
  const product = document.getElementById('affProduct').value.trim();
  const link = document.getElementById('affLink').value.trim();
  const price = document.getElementById('affPrice').value.trim();
  const audience = document.getElementById('affAudience').value.trim();
  const count = parseInt(document.getElementById('affCount').value);
  if (!product) { toast('Enter a product name'); return; }
  document.getElementById('a-results').classList.add('hidden');
  setLoading('a', true);
  setBtnDisabled('affBtn', true);
  try {
    const txt = await callClaude(`Pinterest affiliate marketing expert. Product: "${product}". Price: "${price || 'not specified'}". Target audience: "${audience || 'general'}".
Create ${count} money pins optimised for affiliate conversions. Return ONLY JSON array:
[{
  "title":"<benefit-driven pin title max 100 chars>",
  "description":"<2-3 sentences highlighting problem-solution-benefit, include price if given, natural CTA>",
  "overlayText":"<punchy overlay max 6 words>",
  "imagePrompt":"<detailed product lifestyle image prompt>",
  "angle":"Problem-solution|Lifestyle|Before & After|Social proof|Urgency|Educational",
  "cta":"<specific call to action>",
  "keywords":["kw1","kw2","kw3"]
}]
Only JSON array.`, 1400);
    affPins = JSON.parse(txt);
    document.getElementById('a-pins').innerHTML = affPins.map((p, i) => `
      <div class="pin-card money">
        <div class="pin-thumb" style="background:var(--amber-dim);border-color:rgba(245,158,11,0.25);color:var(--amber);font-size:9px">${escHtml(p.overlayText)}</div>
        <div class="pin-body">
          <div class="pin-title">${escHtml(p.title)}</div>
          <div class="pin-desc">${escHtml(p.description)}</div>
          <div class="pin-overlay"><strong>CTA:</strong> ${escHtml(p.cta)}</div>
          <div class="pin-prompt">${escHtml(p.imagePrompt)}</div>
          <div class="pin-badges">
            <span class="badge b-amber">${p.angle}</span>
            ${(p.keywords || []).slice(0, 3).map(k => `<span class="badge b-gray">${escHtml(k)}</span>`).join('')}
          </div>
        </div>
        <div class="pin-actions">
          <button class="btn-ghost btn-sm" onclick="addPinToQueue('aff',${i})">+ Queue</button>
          <button class="btn-ghost btn-sm" onclick="copyPinText('aff',${i})">Copy</button>
        </div>
      </div>`).join('');
    document.getElementById('a-results').classList.remove('hidden');
  } catch (e) { toast('Error — please try again'); console.error(e); }
  finally { setLoading('a', false); setBtnDisabled('affBtn', false); }
}

// ── CSV Download ─────────────────────────────────────────────────────────────
function downloadCSV(rows, filename) {
  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
  a.download = filename;
  a.click();
}

// ── Sanitization ─────────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function escAttr(str) {
  return String(str || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ── Init ─────────────────────────────────────────────────────────────────────
updateQueue();
