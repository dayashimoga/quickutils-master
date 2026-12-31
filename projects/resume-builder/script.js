/* Resume Builder — Drag-Reorder, Design Controls, ATS Checker & Draft Auto-Save */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

const DEFAULT_STATE = {
  personal: {
    name: 'John Doe', title: 'Senior Software Engineer', email: 'john@example.com',
    phone: '+1 (555) 123-4567', location: 'San Francisco, CA', link: 'https://linkedin.com/in/johndoe'
  },
  summary: 'Experienced software engineer with 8+ years building scalable web applications in TypeScript, React, Node.js, and cloud infrastructure.',
  experience: [
    { role: 'Senior Software Engineer', company: 'TechCorp Inc.', dates: '2021 – Present', desc: 'Led microservices platform serving 2M+ users. Reduced API p95 latency by 40%.' },
    { role: 'Software Engineer', company: 'StartupXYZ', dates: '2018 – 2021', desc: 'Built full-stack features with React and Node.js. Raised test coverage from 45% to 92%.' }
  ],
  education: [
    { degree: 'B.S. Computer Science', school: 'University of California', dates: '2014 – 2018', desc: 'GPA: 3.8/4.0 · Distributed task scheduling capstone.' }
  ],
  skills: 'JavaScript, TypeScript, React, Node.js, Python, AWS, Docker, PostgreSQL, GraphQL, CI/CD',
  projects: [
    { name: 'QuickUtils Suite', link: 'https://quickutils.top', desc: 'Zero-backend collection of 90+ client-side developer and productivity utilities.' }
  ],
  certifications: 'AWS Certified Solutions Architect\nCKAD — Kubernetes Application Developer',
  languages: 'English (Native), Spanish (Conversational)',
  sectionOrder: ['summary', 'experience', 'education', 'skills', 'projects', 'certifications', 'languages'],
  enabledSections: { summary: true, experience: true, education: true, skills: true, projects: true, certifications: false, languages: false },
  design: { accent: '#6366f1', font: "'Inter', system-ui, sans-serif", density: 'standard' }
};

let state = structuredClone(DEFAULT_STATE);
try {
  const saved = JSON.parse(localStorage.getItem('qu_resume_draft') || 'null');
  if (saved && saved.personal) state = { ...state, ...saved, design: { ...state.design, ...(saved.design || {}) }, enabledSections: { ...state.enabledSections, ...(saved.enabledSections || {}) } };
} catch { /* ignore */ }

function saveDraft() {
  localStorage.setItem('qu_resume_draft', JSON.stringify(state));
}

function applyDesign() {
  const r = document.documentElement.style;
  r.setProperty('--resume-accent', state.design.accent);
  r.setProperty('--resume-font', state.design.font);
  const dMap = { compact: ['28px', '1.35'], standard: ['40px', '1.5'], spacious: ['52px', '1.65'] };
  const [pad, lh] = dMap[state.design.density] || dMap.standard;
  r.setProperty('--resume-pad', pad);
  r.setProperty('--resume-lh', lh);
  $('#accentPicker').value = state.design.accent;
  $('#fontPairing').value = state.design.font;
  $$('#densityRow .btn').forEach((b) => b.classList.toggle('active', b.dataset.dens === state.design.density));
}

function hydrateInputs() {
  $('#pName').value = state.personal.name;
  $('#pTitle').value = state.personal.title;
  $('#pEmail').value = state.personal.email;
  $('#pPhone').value = state.personal.phone;
  $('#pLoc').value = state.personal.location;
  $('#pLink').value = state.personal.link;
  $('#pSummary').value = state.summary;
  $('#pSkills').value = state.skills;
  $('#pCerts').value = state.certifications;
  $('#pLangs').value = state.languages;
  renderArrayEditors();
  renderSectionOrder();
}

function renderArrayEditors() {
  $('#expEditor').innerHTML = state.experience.map((x, i) => `
    <div style="border-top:1px solid var(--border);padding-top:0.5rem;margin-top:0.4rem;">
      <input type="text" data-arr="experience" data-i="${i}" data-k="role" value="${esc(x.role)}" placeholder="Role">
      <input type="text" data-arr="experience" data-i="${i}" data-k="company" value="${esc(x.company)}" placeholder="Company">
      <input type="text" data-arr="experience" data-i="${i}" data-k="dates" value="${esc(x.dates)}" placeholder="Dates">
      <textarea data-arr="experience" data-i="${i}" data-k="desc" rows="2" placeholder="Impact & achievements">${esc(x.desc)}</textarea>
      <button class="btn btn-sm" data-rm="experience" data-i="${i}">Remove</button>
    </div>
  `).join('');
  $('#eduEditor').innerHTML = state.education.map((x, i) => `
    <div style="border-top:1px solid var(--border);padding-top:0.5rem;margin-top:0.4rem;">
      <input type="text" data-arr="education" data-i="${i}" data-k="degree" value="${esc(x.degree)}" placeholder="Degree">
      <input type="text" data-arr="education" data-i="${i}" data-k="school" value="${esc(x.school)}" placeholder="School">
      <input type="text" data-arr="education" data-i="${i}" data-k="dates" value="${esc(x.dates)}" placeholder="Dates">
      <button class="btn btn-sm" data-rm="education" data-i="${i}">Remove</button>
    </div>
  `).join('');
  $('#projEditor').innerHTML = state.projects.map((x, i) => `
    <div style="border-top:1px solid var(--border);padding-top:0.5rem;margin-top:0.4rem;">
      <input type="text" data-arr="projects" data-i="${i}" data-k="name" value="${esc(x.name)}" placeholder="Project Name">
      <input type="url" data-arr="projects" data-i="${i}" data-k="link" value="${esc(x.link)}" placeholder="URL">
      <textarea data-arr="projects" data-i="${i}" data-k="desc" rows="2" placeholder="Description">${esc(x.desc)}</textarea>
      <button class="btn btn-sm" data-rm="projects" data-i="${i}">Remove</button>
    </div>
  `).join('');

  $$('[data-arr]').forEach((el) => el.addEventListener('input', () => {
    state[el.dataset.arr][parseInt(el.dataset.i, 10)][el.dataset.k] = el.value;
    saveDraft(); renderPreview();
  }));
  $$('[data-rm]').forEach((el) => el.addEventListener('click', () => {
    state[el.dataset.rm].splice(parseInt(el.dataset.i, 10), 1);
    saveDraft(); renderArrayEditors(); renderPreview();
  }));
}

function renderSectionOrder() {
  const list = $('#sectionOrderList');
  let dragIdx = -1;
  list.innerHTML = state.sectionOrder.map((sec, i) => `
    <div class="reorder-item" draggable="true" data-si="${i}">
      <label style="display:flex;align-items:center;gap:0.45rem;cursor:pointer;">
        <input type="checkbox" data-toggle="${sec}" ${state.enabledSections[sec] ? 'checked' : ''} style="width:auto;margin:0;">
        <span style="text-transform:capitalize;">${sec}</span>
      </label>
      <span style="color:var(--text-muted);font-size:0.7rem;">⋮⋮</span>
    </div>
  `).join('');
  $$('[data-toggle]').forEach((cb) => cb.addEventListener('change', () => {
    state.enabledSections[cb.dataset.toggle] = cb.checked; saveDraft(); renderPreview();
  }));
  $$('#sectionOrderList .reorder-item').forEach((el) => {
    const idx = parseInt(el.dataset.si, 10);
    el.addEventListener('dragstart', () => { dragIdx = idx; el.classList.add('dragging'); });
    el.addEventListener('dragend', () => el.classList.remove('dragging'));
    el.addEventListener('dragover', (e) => e.preventDefault());
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      if (dragIdx === idx || dragIdx < 0) return;
      const [mv] = state.sectionOrder.splice(dragIdx, 1);
      state.sectionOrder.splice(idx, 0, mv);
      saveDraft(); renderSectionOrder(); renderPreview();
    });
  });
}

function renderPreview() {
  const p = state.personal;
  const secRender = {
    summary: () => `<div class="r-section"><div class="r-sec-title">Summary</div><div class="r-item-desc">${esc(state.summary)}</div></div>`,
    experience: () => `<div class="r-section"><div class="r-sec-title">Experience</div>${state.experience.map((x) => `<div class="r-item"><div class="r-item-head"><span>${esc(x.role)}</span><span>${esc(x.dates)}</span></div><div class="r-item-sub">${esc(x.company)}</div><div class="r-item-desc">${esc(x.desc)}</div></div>`).join('')}</div>`,
    education: () => `<div class="r-section"><div class="r-sec-title">Education</div>${state.education.map((x) => `<div class="r-item"><div class="r-item-head"><span>${esc(x.degree)}</span><span>${esc(x.dates)}</span></div><div class="r-item-sub">${esc(x.school)}</div><div class="r-item-desc">${esc(x.desc || '')}</div></div>`).join('')}</div>`,
    skills: () => `<div class="r-section"><div class="r-sec-title">Skills</div><div class="r-skills">${state.skills.split(',').map((s) => s.trim()).filter(Boolean).map((s) => `<span class="r-skill">${esc(s)}</span>`).join('')}</div></div>`,
    projects: () => `<div class="r-section"><div class="r-sec-title">Projects</div>${state.projects.map((x) => `<div class="r-item"><div class="r-item-head"><span>${esc(x.name)}</span><span style="font-size:11px;font-weight:500;">${esc(x.link)}</span></div><div class="r-item-desc">${esc(x.desc)}</div></div>`).join('')}</div>`,
    certifications: () => `<div class="r-section"><div class="r-sec-title">Certifications</div><div class="r-item-desc">${esc(state.certifications)}</div></div>`,
    languages: () => `<div class="r-section"><div class="r-sec-title">Languages</div><div class="r-item-desc">${esc(state.languages)}</div></div>`
  };
  const paper = $('#resumePaper');
  paper.innerHTML = `
    <div class="r-name">${esc(p.name)}</div>
    <div class="r-title">${esc(p.title)}</div>
    <div class="r-contact"><span>${esc(p.email)}</span><span>${esc(p.phone)}</span><span>${esc(p.location)}</span><span>${esc(p.link)}</span></div>
    ${state.sectionOrder.filter((k) => state.enabledSections[k] && secRender[k]).map((k) => secRender[k]()).join('')}
  `;
  const pageH = parseInt($('#paperSize').value, 10);
  const totalH = paper.scrollHeight;
  for (let y = pageH; y < totalH + 100; y += pageH) {
    const g = document.createElement('div');
    g.className = 'page-break-guide';
    g.style.top = `${y}px`;
    g.innerHTML = `<span>Page ${Math.round(y / pageH) + 1}</span>`;
    paper.appendChild(g);
  }
}

// Bind basic inputs
[['pName','name'],['pTitle','title'],['pEmail','email'],['pPhone','phone'],['pLoc','location'],['pLink','link']].forEach(([id, k]) => {
  $(`#${id}`).addEventListener('input', (e) => { state.personal[k] = e.target.value; saveDraft(); renderPreview(); });
});
$('#pSummary').addEventListener('input', (e) => { state.summary = e.target.value; saveDraft(); renderPreview(); });
$('#pSkills').addEventListener('input', (e) => { state.skills = e.target.value; saveDraft(); renderPreview(); });
$('#pCerts').addEventListener('input', (e) => { state.certifications = e.target.value; saveDraft(); renderPreview(); });
$('#pLangs').addEventListener('input', (e) => { state.languages = e.target.value; saveDraft(); renderPreview(); });

$('#addExpBtn').addEventListener('click', () => { state.experience.push({ role: 'Role', company: 'Company', dates: '2024', desc: '' }); renderArrayEditors(); renderPreview(); });
$('#addEduBtn').addEventListener('click', () => { state.education.push({ degree: 'Degree', school: 'University', dates: '2024', desc: '' }); renderArrayEditors(); renderPreview(); });
$('#addProjBtn').addEventListener('click', () => { state.projects.push({ name: 'Project', link: '', desc: '' }); renderArrayEditors(); renderPreview(); });

// Design controls
$$('.accent-dot').forEach((d) => d.addEventListener('click', () => { state.design.accent = d.dataset.accent; applyDesign(); saveDraft(); }));
$('#accentPicker').addEventListener('input', (e) => { state.design.accent = e.target.value; applyDesign(); saveDraft(); });
$('#fontPairing').addEventListener('change', (e) => { state.design.font = e.target.value; applyDesign(); saveDraft(); });
$$('#densityRow .btn').forEach((b) => b.addEventListener('click', () => { state.design.density = b.dataset.dens; applyDesign(); saveDraft(); }));

// Zoom & Paper
function updateZoom() {
  const z = parseInt($('#zoomSlider').value, 10);
  $('#zoomVal').textContent = `${z}%`;
  $('#paperWrap').style.transform = `scale(${z / 100})`;
}
$('#zoomSlider').addEventListener('input', updateZoom);
$('#paperSize').addEventListener('change', renderPreview);

// Export / Import JSON & Print PDF
$('#printPdfBtn').addEventListener('click', () => window.print());
$('#exportJsonBtn').addEventListener('click', () => {
  const u = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = u; a.download = 'resume-data.json'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
  showToast('Exported resume-data.json');
});
$('#importJsonBtn').addEventListener('click', () => $('#importJsonInput').click());
$('#importJsonInput').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const parsed = JSON.parse(await f.text());
    if (!parsed.personal || !Array.isArray(parsed.experience)) throw new Error('Missing personal or experience keys');
    state = { ...DEFAULT_STATE, ...parsed };
    saveDraft(); applyDesign(); hydrateInputs(); renderPreview();
    showToast('Imported resume JSON');
  } catch (err) { showToast('Invalid JSON: ' + err.message); }
});

// ATS Keyword Checker
const STOP_WORDS = new Set(['the','and','for','with','that','this','from','will','have','your','about','our','are','was','were','been','into','more','than','some','very','also','such','must','can','all','any','per','you','who','their','they','our','work','experience','years','team','using']);
$('#openAtsBtn').addEventListener('click', () => $('#atsModal').classList.remove('hidden'));
$('#closeAtsBtn').addEventListener('click', () => $('#atsModal').classList.add('hidden'));
$('#runAtsBtn').addEventListener('click', () => {
  const jd = $('#jdInput').value.toLowerCase();
  if (!jd.trim()) return showToast('Paste a job description first');
  const jdTokens = [...new Set((jd.match(/[a-z0-9+#.]{3,}/g) || []).filter((w) => !STOP_WORDS.has(w)))].slice(0, 40);
  const resText = JSON.stringify(state).toLowerCase();
  const matched = jdTokens.filter((w) => resText.includes(w));
  const missing = jdTokens.filter((w) => !resText.includes(w));
  const pct = jdTokens.length ? Math.round((matched.length / jdTokens.length) * 100) : 0;
  $('#atsResults').innerHTML = `
    <div style="margin-bottom:0.65rem;">
      <div style="display:flex;justify-content:space-between;font-size:0.86rem;font-weight:700;margin-bottom:0.3rem;"><span>Keyword Match</span><span class="mono" style="color:${pct>=70?'#34d399':'#fcd34d'};">${pct}% (${matched.length}/${jdTokens.length})</span></div>
      <div style="height:10px;background:var(--bg-input);border-radius:999px;overflow:hidden;"><div style="height:100%;width:${pct}%;background:${pct>=70?'#10b981':'#f59e0b'};"></div></div>
    </div>
    <div style="font-size:0.75rem;color:var(--text-muted);font-weight:700;">Matched</div>
    <div class="kw-pills">${matched.map((w) => `<span class="kw-match">${esc(w)}</span>`).join('') || '—'}</div>
    <div style="font-size:0.75rem;color:var(--text-muted);font-weight:700;margin-top:0.65rem;">Missing</div>
    <div class="kw-pills">${missing.map((w) => `<span class="kw-miss">${esc(w)}</span>`).join('') || '—'}</div>
  `;
});

$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

applyDesign();
hydrateInputs();
renderPreview();
updateZoom();
refreshIcons();
window.addEventListener('load', refreshIcons);
