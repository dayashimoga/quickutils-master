/* Genetic Code Studio — Live Codon Sync, 6-Frame ORF, Restriction Mapper & Mutation Sim */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}

const CODON_TABLE = {
  UUU:'Phe',UUC:'Phe',UUA:'Leu',UUG:'Leu',CUU:'Leu',CUC:'Leu',CUA:'Leu',CUG:'Leu',
  AUU:'Ile',AUC:'Ile',AUA:'Ile',AUG:'Met',GUU:'Val',GUC:'Val',GUA:'Val',GUG:'Val',
  UCU:'Ser',UCC:'Ser',UCA:'Ser',UCG:'Ser',CCU:'Pro',CCC:'Pro',CCA:'Pro',CCG:'Pro',
  ACU:'Thr',ACC:'Thr',ACA:'Thr',ACG:'Thr',GCU:'Ala',GCC:'Ala',GCA:'Ala',GCG:'Ala',
  UAU:'Tyr',UAC:'Tyr',UAA:'*',UAG:'*',CAU:'His',CAC:'His',CAA:'Gln',CAG:'Gln',
  AAU:'Asn',AAC:'Asn',AAA:'Lys',AAG:'Lys',GAU:'Asp',GAC:'Asp',GAA:'Glu',GAG:'Glu',
  UGU:'Cys',UGC:'Cys',UGA:'*',UGG:'Trp',CGU:'Arg',CGC:'Arg',CGA:'Arg',CGG:'Arg',
  AGU:'Ser',AGC:'Ser',AGA:'Arg',AGG:'Arg',GGU:'Gly',GGC:'Gly',GGA:'Gly',GGG:'Gly'
};
const ENZYMES = [
  { name: 'EcoRI', site: 'GAATTC' }, { name: 'BamHI', site: 'GGATCC' },
  { name: 'HindIII', site: 'AAGCTT' }, { name: 'NotI', site: 'GCGGCCGC' },
  { name: 'XhoI', site: 'CTCGAG' }, { name: 'PstI', site: 'CTGCAG' }
];

let activeFrame = '+1';
let hoveredCodonIndex = null;
let cleanDna = '';
let mutatedDna = '';
let debounceTimer = null;

function revComp(seq) {
  const map = { A: 'T', T: 'A', C: 'G', G: 'C' };
  return seq.split('').reverse().map((b) => map[b] || b).join('');
}
function getFrameSeq(dna, frame) {
  const strand = frame.startsWith('-') ? revComp(dna) : dna;
  const offset = parseInt(frame.slice(1), 10) - 1;
  return strand.slice(offset);
}
function transcribe(dna) { return dna.replace(/T/g, 'U'); }
function translate(mrna) {
  const codons = mrna.match(/.{1,3}/g) || [];
  return codons.filter((c) => c.length === 3).map((c) => CODON_TABLE[c] || '?');
}
function findLongestOrf(mrna) {
  const codons = (mrna.match(/.{1,3}/g) || []).filter((c) => c.length === 3);
  let best = null;
  let start = -1;
  for (let i = 0; i < codons.length; i++) {
    if (codons[i] === 'AUG' && start < 0) start = i;
    else if (start >= 0 && (codons[i] === 'UAA' || codons[i] === 'UAG' || codons[i] === 'UGA')) {
      if (!best || (i - start + 1) > best.len) best = { start, end: i, len: i - start + 1 };
      start = -1;
    }
  }
  return best;
}

function setHoverIndex(idx) {
  hoveredCodonIndex = idx;
  $$('.codon-pill').forEach((el) => {
    el.classList.toggle('hl', idx !== null && parseInt(el.dataset.ci, 10) === idx);
  });
}

function renderAll() {
  const raw = $('#dnaInput').value.toUpperCase().replace(/[\s\d]/g, '');
  const invalid = raw.match(/[^ATCG]/g);
  const wb = $('#warnBadge');
  if (invalid) {
    wb.textContent = `Ignored ${invalid.length} non-ATCG character(s): ${[...new Set(invalid)].join(', ')}`;
    wb.classList.remove('hidden');
  } else wb.classList.add('hidden');

  cleanDna = raw.replace(/[^ATCG]/g, '');
  if (!mutatedDna) mutatedDna = cleanDna;
  const fDna = getFrameSeq(cleanDna, activeFrame);
  const fMrna = transcribe(fDna);
  const dnaChunks = fDna.match(/.{1,3}/g) || [];
  const mrnaChunks = fMrna.match(/.{1,3}/g) || [];
  const aaList = translate(fMrna);
  const orf = findLongestOrf(fMrna);

  $('#dnaLen').textContent = `${cleanDna.length} bp · Frame ${activeFrame}`;
  $('#orfSummary').textContent = orf ? `Longest ORF: ${orf.len * 3} bp (${orf.len} aa)` : 'No complete AUG→Stop ORF in frame';

  const makePill = (txt, i, extra = '') => `<span class="codon-pill ${extra}" data-ci="${i}">${txt}</span>`;
  $('#dnaCodons').innerHTML = dnaChunks.map((c, i) => makePill(c, i, orf && i >= orf.start && i <= orf.end ? 'orf' : '')).join('');
  $('#mrnaCodons').innerHTML = mrnaChunks.map((c, i) => makePill(c, i, orf && i >= orf.start && i <= orf.end ? 'orf' : c === 'AUG' ? 'start' : (c === 'UAA'||c==='UAG'||c==='UGA') ? 'stop' : '')).join('');
  $('#proteinCodons').innerHTML = aaList.map((a, i) => makePill(a, i, orf && i >= orf.start && i <= orf.end ? 'orf' : a === 'Met' ? 'start' : a === '*' ? 'stop' : '')).join('');

  $$('.codon-pill').forEach((p) => {
    p.addEventListener('pointerenter', () => setHoverIndex(parseInt(p.dataset.ci, 10)));
    p.addEventListener('pointerleave', () => setHoverIndex(null));
  });

  // Restriction Sites
  const hits = [];
  ENZYMES.forEach((enz) => {
    let idx = cleanDna.indexOf(enz.site);
    while (idx >= 0) { hits.push({ name: enz.name, pos: idx + 1, site: enz.site }); idx = cleanDna.indexOf(enz.site, idx + 1); }
  });
  $('#restrictionSites').innerHTML = hits.length
    ? hits.map((h) => `<span class="enzyme-badge" data-pos="${h.pos}">${h.name} (${h.site}) @ ${h.pos}</span>`).join('')
    : '<span style="color:var(--text-muted);font-size:0.8rem;">No matching palindromic cut sites found.</span>';
  $$('.enzyme-badge').forEach((b) => b.addEventListener('click', () => showToast(`Cut site at 1-based index ${b.dataset.pos}`)));

  // GC% sliding window chart
  const gcCount = (cleanDna.match(/[GC]/g) || []).length;
  const overallGc = cleanDna.length ? ((gcCount / cleanDna.length) * 100).toFixed(1) : '0.0';
  $('#gcSummary').textContent = `Overall GC: ${overallGc}%`;
  const win = parseInt($('#gcWindow').value, 10) || 9;
  const pts = [];
  for (let i = 0; i <= Math.max(0, cleanDna.length - win); i++) {
    const sub = cleanDna.slice(i, i + win);
    const gcs = (sub.match(/[GC]/g) || []).length;
    pts.push((gcs / sub.length) * 100);
  }
  const svg = $('#gcChart');
  if (pts.length > 1) {
    const coords = pts.map((v, i) => `${((i / (pts.length - 1)) * 400 + 10).toFixed(1)},${(105 - (v / 100) * 90).toFixed(1)}`).join(' ');
    svg.innerHTML = `<line x1="10" y1="60" x2="410" y2="60" stroke="rgba(255,255,255,0.12)" stroke-dasharray="4 3"/><polyline fill="none" stroke="#22d3ee" stroke-width="2" points="${coords}"/>`;
  } else svg.innerHTML = '';

  // Codon usage
  const counts = {};
  const complete = mrnaChunks.filter((c) => c.length === 3);
  complete.forEach((c) => { counts[c] = (counts[c] || 0) + 1; });
  $('#usageBody').innerHTML = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([c, n]) => `<tr><td>${c}</td><td>${CODON_TABLE[c] || '?'}</td><td>${n}</td><td>${((n / complete.length) * 100).toFixed(1)}%</td></tr>`).join('');

  renderMutationSim();
}

function renderMutationSim() {
  const baseEl = $('#mutBases');
  baseEl.innerHTML = mutatedDna.split('').map((b, i) => `<button class="base-chip" data-bi="${i}" title="Pos ${i + 1}">${b}</button>`).join('');
  $$('[data-bi]').forEach((btn) => btn.addEventListener('click', () => {
    const idx = parseInt(btn.dataset.bi, 10);
    const type = $('#mutType').value;
    const base = $('#mutBase').value;
    const arr = mutatedDna.split('');
    if (type === 'sub') arr[idx] = base;
    else if (type === 'ins') arr.splice(idx, 0, base);
    else if (type === 'del') arr.splice(idx, 1);
    mutatedDna = arr.join('');
    renderMutationSim();
  }));

  const wtProt = translate(transcribe(cleanDna));
  const mtProt = translate(transcribe(mutatedDna));
  let cls = 'Silent', badge = 'mut-silent';
  if ((mutatedDna.length - cleanDna.length) % 3 !== 0) { cls = 'Frameshift'; badge = 'mut-frameshift'; }
  else {
    const firstDiff = wtProt.findIndex((a, i) => a !== mtProt[i]);
    if (firstDiff >= 0) {
      if (mtProt[firstDiff] === '*') { cls = 'Nonsense (Premature Stop)'; badge = 'mut-nonsense'; }
      else { cls = 'Missense'; badge = 'mut-missense'; }
    }
  }
  $('#mutResult').innerHTML = `
    <div style="margin-bottom:0.65rem;"><span class="mut-badge ${badge}">${cls}</span> <span class="mono" style="font-size:0.78rem;color:var(--text-muted);margin-left:0.5rem;">WT: ${cleanDna.length}bp → Mut: ${mutatedDna.length}bp</span></div>
    <div class="grid-2">
      <div><div class="mono" style="font-size:0.72rem;color:var(--text-muted);margin-bottom:0.25rem;">Wild-Type Protein</div><div class="codon-wrap">${wtProt.map((a) => `<span class="codon-pill">${a}</span>`).join('')}</div></div>
      <div><div class="mono" style="font-size:0.72rem;color:var(--text-muted);margin-bottom:0.25rem;">Mutated Protein</div><div class="codon-wrap">${mtProt.map((a, i) => `<span class="codon-pill ${a !== wtProt[i] ? 'diff' : ''}">${a}</span>`).join('')}</div></div>
    </div>`;
}

// Populate Codon Table
$('#codonTableGrid').innerHTML = Object.entries(CODON_TABLE).map(([c, aa]) => `<div class="codon-pill" style="display:flex;justify-content:space-between;"><span>${c}</span><span style="color:#c4b5fd;">${aa}</span></div>`).join('');

// Events
$('#dnaInput').addEventListener('input', () => { clearTimeout(debounceTimer); debounceTimer = setTimeout(() => { mutatedDna = ''; renderAll(); }, 150); });
$('#gcWindow').addEventListener('change', renderAll);
$$('[data-frame]').forEach((b) => b.addEventListener('click', () => {
  $$('[data-frame]').forEach((x) => x.classList.remove('active')); b.classList.add('active');
  activeFrame = b.dataset.frame; renderAll();
}));
$('#randomDnaBtn').addEventListener('click', () => {
  const b = 'ATCG';
  const seq = 'ATG' + Array.from({ length: 39 }, () => b[Math.floor(Math.random() * 4)]).join('') + 'TAA';
  $('#dnaInput').value = seq; mutatedDna = ''; renderAll();
});
$('#clearDnaBtn').addEventListener('click', () => { $('#dnaInput').value = ''; mutatedDna = ''; renderAll(); });
$('#resetMutBtn').addEventListener('click', () => { mutatedDna = cleanDna; renderMutationSim(); });

// FASTA Drag/Drop & Exports
const dz = $('#dropFastaZone');
dz.addEventListener('dragover', (e) => e.preventDefault());
dz.addEventListener('drop', async (e) => {
  e.preventDefault();
  const f = e.dataTransfer.files[0]; if (!f) return;
  const txt = await f.text();
  const seq = txt.split(/\r?\n/).filter((l) => !l.startsWith('>')).join('');
  $('#dnaInput').value = seq; mutatedDna = ''; renderAll(); showToast(`Imported ${f.name}`);
});
function dl(content, name, type) {
  const u = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
}
$('#exportFastaBtn').addEventListener('click', () => { dl(`>QuickUtils_Sequence frame=${activeFrame}\n${cleanDna}`, 'sequence.fasta', 'text/plain'); showToast('Exported FASTA'); });
$('#exportCsvBtn').addEventListener('click', () => {
  const mrna = transcribe(getFrameSeq(cleanDna, activeFrame));
  const chunks = (mrna.match(/.{1,3}/g) || []).filter((c) => c.length === 3);
  const rows = ['Index,Codon,AminoAcid', ...chunks.map((c, i) => `${i + 1},${c},${CODON_TABLE[c] || '?'}`)];
  dl(rows.join('\n'), 'codons.csv', 'text/csv'); showToast('Exported CSV');
});

// Tabs & Switcher
$$('#mainTabs .btn').forEach((b) => b.addEventListener('click', () => {
  $$('#mainTabs .btn').forEach((x) => x.classList.remove('active')); b.classList.add('active');
  $$('.tab-view').forEach((v) => v.classList.toggle('hidden', v.id !== `tab-${b.dataset.tab}`));
}));
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

renderAll();
refreshIcons();
window.addEventListener('load', refreshIcons);
