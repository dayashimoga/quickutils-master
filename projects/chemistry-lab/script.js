import { ELEMENTS_118, ATOM_MASS, getBohrShells } from './data/elements.js?v=2';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}

// Theme & App Switcher
$('#themeToggleBtn').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  $('#themeToggleBtn').innerHTML = `<i data-lucide="${next === 'dark' ? 'sun' : 'moon'}"></i>`;
  refreshIcons();
});
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

// Tabs
function switchTab(id) {
  $$('#mainTabs .nav-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === id));
  $$('.tab-view').forEach((v) => v.classList.toggle('hidden', v.id !== `tab-${id}`));
  if (id === 'viewer') initOrResize3D();
  refreshIcons();
}
$$('#mainTabs .nav-tab').forEach((t) => t.addEventListener('click', () => switchTab(t.dataset.tab)));

// ── LAB & ANIMATED BEAKER ──
let reactions = [];
let beakerItems = [];
let tempC = 25, phVal = 7.0;
let liquidColor = [56, 189, 248];
let targetColor = [56, 189, 248];
let liquidFill = 0.0, targetFill = 0.0;
let bubbles = [], precipitates = [];
let hasGas = false, hasPrecip = false;

fetch('./data/reactions.json').then((r) => r.json()).then((d) => { reactions = d; renderEquations(''); }).catch(() => {});

const LAB_ELEMENTS = ['H','O','C','N','Na','K','Mg','Fe','Zn','Cu','Al','Cl','S'];
const LAB_COMPOUNDS = ['H2O','HCl','H2SO4','NaOH','KOH','NaCl','AgNO3','BaCl2','Na2SO4','CaCO3','NaHCO3','CuSO4','H2O2','NH3','CO2','KI'];

function addToBeaker(sym) {
  if (!beakerItems.includes(sym)) beakerItems.push(sym);
  targetFill = Math.min(0.78, 0.25 + beakerItems.length * 0.14);
  $('#beakerContents').innerHTML = beakerItems.map((x) => `<span class="c-pill">${x}</span>`).join('');
}

$('#elementChips').innerHTML = LAB_ELEMENTS.map((e) => `<button class="chem-chip" data-add="${e}">${e}</button>`).join('');
$('#compoundChips').innerHTML = LAB_COMPOUNDS.map((c) => `<button class="chem-chip" data-add="${c}">${c}</button>`).join('');
$$('[data-add]').forEach((b) => b.addEventListener('click', () => addToBeaker(b.dataset.add)));

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0,2),16)||56, parseInt(h.slice(2,4),16)||189, parseInt(h.slice(4,6),16)||248];
}

$('#reactBtn').addEventListener('click', () => {
  if (!beakerItems.length) return showToast('Add reactants to the beaker first');
  const match = reactions.find((rx) => rx.reactants.every((r) => beakerItems.includes(r)));
  const out = $('#reactionOut');
  out.classList.remove('hidden');
  if (!match) {
    out.innerHTML = `<strong>No known reaction</strong> for <code>${beakerItems.join(' + ')}</code>. Try <code>HCl + NaOH</code>, <code>Na + H2O</code>, or <code>AgNO3 + NaCl</code>.`;
    return;
  }
  targetColor = hexToRgb(match.colorHex);
  hasGas = match.gas;
  hasPrecip = match.precipitate;
  phVal = Math.max(0, Math.min(14, 7.0 + match.phShift));
  tempC = Math.round(tempC + (match.enthalpy < 0 ? Math.min(90, Math.abs(match.enthalpy) / 10) : -Math.min(20, match.enthalpy / 8)));
  $('#tempVal').textContent = `${tempC}°C`;
  $('#phVal').textContent = phVal.toFixed(1);
  $('#enthVal').textContent = `${match.enthalpy} kJ`;
  out.innerHTML = `
    <div style="font-size:1.1rem;font-weight:800;font-family:var(--font-mono);color:#34d399;">${match.balancedEquation}</div>
    <div style="font-size:0.84rem;margin-top:0.3rem;">Type: <strong>${match.type}</strong> · ΔH = <strong>${match.enthalpy} kJ/mol</strong> · ${hasGas ? 'Gas Evolved ↑' : ''} ${hasPrecip ? 'Precipitate Formed ↓' : ''}</div>
  `;
});
$('#heatBtn').addEventListener('click', () => { tempC += 50; $('#tempVal').textContent = `${tempC}°C`; hasGas = true; });
$('#clearBeakerBtn').addEventListener('click', () => {
  beakerItems = []; targetFill = 0; tempC = 25; phVal = 7.0; hasGas = false; hasPrecip = false; bubbles = []; precipitates = [];
  $('#beakerContents').innerHTML = '<span style="color:var(--text-muted);font-size:0.82rem;">Click elements or compounds on the left to add them</span>';
  $('#tempVal').textContent = '25°C'; $('#phVal').textContent = '7.0'; $('#enthVal').textContent = '0 kJ';
  $('#reactionOut').classList.add('hidden');
});

function startBeakerLoop() {
  const c = $('#beakerCanvas'), ctx = c.getContext('2d');
  function frame() {
    requestAnimationFrame(frame);
    liquidFill += (targetFill - liquidFill) * 0.06;
    for (let i = 0; i < 3; i++) liquidColor[i] += (targetColor[i] - liquidColor[i]) * 0.05;
    ctx.clearRect(0, 0, c.width, c.height);
    const bx = 55, by = 40, bw = 170, bh = 220;
    if (liquidFill > 0.01) {
      const lh = bh * liquidFill;
      const ly = by + bh - lh;
      ctx.fillStyle = `rgba(${Math.round(liquidColor[0])},${Math.round(liquidColor[1])},${Math.round(liquidColor[2])},0.72)`;
      ctx.fillRect(bx + 3, ly, bw - 6, lh - 3);
      if (hasGas && Math.random() < 0.35) bubbles.push({ x: bx + 14 + Math.random() * (bw - 28), y: by + bh - 8, r: 2 + Math.random() * 4, v: 1 + Math.random() * 2 });
      if (hasPrecip && Math.random() < 0.3 && precipitates.length < 70) precipitates.push({ x: bx + 12 + Math.random() * (bw - 24), y: ly + 10, r: 2 + Math.random() * 2.5, v: 0.7 + Math.random() * 1.1 });
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    bubbles = bubbles.filter((b) => { b.y -= b.v; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); return b.y > by + 6; });
    ctx.fillStyle = 'rgba(241,245,249,0.9)';
    precipitates.forEach((p) => { if (p.y < by + bh - 8) p.y += p.v; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); });
    // Glass outline
    ctx.strokeStyle = 'rgba(226,232,240,0.65)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(bx - 10, by); ctx.lineTo(bx, by + 12); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + 12); ctx.lineTo(bx + bw + 10, by); ctx.stroke();
  }
  frame();
}

// ── EQUATIONS & MOLAR MASS ──
function renderEquations(q) {
  const s = q.toLowerCase();
  const list = reactions.filter((r) => !s || r.balancedEquation.toLowerCase().includes(s) || r.type.toLowerCase().includes(s));
  $('#eqList').innerHTML = list.map((r) => `<div style="background:var(--bg-input);border:1px solid var(--border);border-radius:8px;padding:0.55rem 0.75rem;"><div class="mono" style="font-weight:700;">${r.balancedEquation}</div><div style="font-size:0.74rem;color:var(--text-muted);">${r.type} · ΔH = ${r.enthalpy} kJ</div></div>`).join('');
}
$('#eqSearch').addEventListener('input', (e) => renderEquations(e.target.value));

function calcMolarMass(formula) {
  const expand = (f) => {
    const stack = [{}];
    const tokens = f.match(/[A-Z][a-z]?|\d+|\(|\)/g) || [];
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i];
      if (tk === '(') stack.push({});
      else if (tk === ')') {
        const mult = parseInt(tokens[i + 1], 10);
        const factor = !isNaN(mult) ? (i++, mult) : 1;
        const top = stack.pop();
        const dst = stack[stack.length - 1];
        for (const [el, cnt] of Object.entries(top)) dst[el] = (dst[el] || 0) + cnt * factor;
      } else if (/^[A-Z]/.test(tk)) {
        const mult = parseInt(tokens[i + 1], 10);
        const count = !isNaN(mult) ? (i++, mult) : 1;
        stack[stack.length - 1][tk] = (stack[stack.length - 1][tk] || 0) + count;
      }
    }
    return stack[0];
  };
  const counts = expand(formula.trim());
  let total = 0;
  const rows = Object.entries(counts).map(([sym, cnt]) => {
    const m = ATOM_MASS[sym] || 0;
    const sub = m * cnt;
    total += sub;
    return `<div>${sym} × ${cnt}: <strong>${sub.toFixed(3)} g/mol</strong></div>`;
  });
  return { total, rows };
}
function runMolar() {
  const res = calcMolarMass($('#molarInput').value);
  $('#molarOut').innerHTML = `<div class="reaction-out"><div class="mono" style="font-size:1.35rem;font-weight:800;color:#c4b5fd;">${res.total.toFixed(3)} g/mol</div><div style="font-size:0.82rem;margin-top:0.35rem;">${res.rows.join('')}</div></div>`;
}
$('#molarBtn').addEventListener('click', runMolar);

// ── 3D MOLECULE VIEWER (Three.js) ──
const ATOM_COLORS = { H: 0xf8fafc, C: 0x334155, N: 0x3b82f6, O: 0xef4444, Cl: 0x22c55e, Na: 0xa855f7, S: 0xfacc15 };
const CPK_RADIUS = { H: 0.32, C: 0.56, N: 0.52, O: 0.48, Cl: 0.62, Na: 0.72, S: 0.64 };

const MOLECULES = {
  water: { name: 'Water (H₂O)', atoms: [{e:'O',x:0,y:0,z:0},{e:'H',x:0.76,y:0.59,z:0},{e:'H',x:-0.76,y:0.59,z:0}], bonds: [[0,1,1],[0,2,1]] },
  methane: { name: 'Methane (CH₄)', atoms: [{e:'C',x:0,y:0,z:0},{e:'H',x:0.63,y:0.63,z:0.63},{e:'H',x:-0.63,y:-0.63,z:0.63},{e:'H',x:-0.63,y:0.63,z:-0.63},{e:'H',x:0.63,y:-0.63,z:-0.63}], bonds: [[0,1,1],[0,2,1],[0,3,1],[0,4,1]] },
  co2: { name: 'Carbon Dioxide (CO₂)', atoms: [{e:'C',x:0,y:0,z:0},{e:'O',x:-1.16,y:0,z:0},{e:'O',x:1.16,y:0,z:0}], bonds: [[0,1,2],[0,2,2]] },
  ammonia: { name: 'Ammonia (NH₃)', atoms: [{e:'N',x:0,y:0.25,z:0},{e:'H',x:0.94,y:-0.15,z:0},{e:'H',x:-0.47,y:-0.15,z:0.81},{e:'H',x:-0.47,y:-0.15,z:-0.81}], bonds: [[0,1,1],[0,2,1],[0,3,1]] },
  ethanol: { name: 'Ethanol (C₂H₅OH)', atoms: [{e:'C',x:-0.75,y:0,z:0},{e:'C',x:0.75,y:0.2,z:0},{e:'O',x:1.5,y:-0.9,z:0.2},{e:'H',x:2.35,y:-0.7,z:0.2},{e:'H',x:-1.1,y:0.9,z:0.5},{e:'H',x:-1.1,y:-0.9,z:0.5},{e:'H',x:-1.1,y:0,z:-0.95}], bonds: [[0,1,1],[1,2,1],[2,3,1],[0,4,1],[0,5,1],[0,6,1]] },
  benzene: { name: 'Benzene (C₆H₆)', atoms: [0,1,2,3,4,5].flatMap((i)=>{const a=i*Math.PI/3;return [{e:'C',x:Math.cos(a)*1.4,y:Math.sin(a)*1.4,z:0},{e:'H',x:Math.cos(a)*2.35,y:Math.sin(a)*2.35,z:0}];}), bonds: [[0,2,2],[2,4,1],[4,6,2],[6,8,1],[8,10,2],[10,0,1],[0,1,1],[2,3,1],[4,5,1],[6,7,1],[8,9,1],[10,11,1]] },
  nacl: { name: 'Sodium Chloride (NaCl)', atoms: [{e:'Na',x:-1.1,y:0,z:0},{e:'Cl',x:1.1,y:0,z:0}], bonds: [[0,1,1]] },
  so2: { name: 'Sulfur Dioxide (SO₂)', atoms: [{e:'S',x:0,y:0.3,z:0},{e:'O',x:-1.2,y:-0.4,z:0},{e:'O',x:1.2,y:-0.4,z:0}], bonds: [[0,1,2],[0,2,2]] },
  ozone: { name: 'Ozone (O₃)', atoms: [{e:'O',x:0,y:0.4,z:0},{e:'O',x:-1.08,y:-0.25,z:0},{e:'O',x:1.08,y:-0.25,z:0}], bonds: [[0,1,2],[0,2,1]] },
  ethene: { name: 'Ethene (C₂H₄)', atoms: [{e:'C',x:-0.67,y:0,z:0},{e:'C',x:0.67,y:0,z:0},{e:'H',x:-1.2,y:0.9,z:0},{e:'H',x:-1.2,y:-0.9,z:0},{e:'H',x:1.2,y:0.9,z:0},{e:'H',x:1.2,y:-0.9,z:0}], bonds: [[0,1,2],[0,2,1],[0,3,1],[1,4,1],[1,5,1]] },
  ethyne: { name: 'Ethyne (C₂H₂)', atoms: [{e:'C',x:-0.6,y:0,z:0},{e:'C',x:0.6,y:0,z:0},{e:'H',x:-1.65,y:0,z:0},{e:'H',x:1.65,y:0,z:0}], bonds: [[0,1,3],[0,2,1],[1,3,1]] },
  hcl: { name: 'Hydrogen Chloride (HCl)', atoms: [{e:'Cl',x:0.4,y:0,z:0},{e:'H',x:-0.9,y:0,z:0}], bonds: [[0,1,1]] },
  n2: { name: 'Nitrogen (N₂)', atoms: [{e:'N',x:-0.55,y:0,z:0},{e:'N',x:0.55,y:0,z:0}], bonds: [[0,1,3]] },
  o2: { name: 'Oxygen (O₂)', atoms: [{e:'O',x:-0.6,y:0,z:0},{e:'O',x:0.6,y:0,z:0}], bonds: [[0,1,2]] },
  h2: { name: 'Hydrogen (H₂)', atoms: [{e:'H',x:-0.37,y:0,z:0},{e:'H',x:0.37,y:0,z:0}], bonds: [[0,1,1]] },
  h2o2: { name: 'Hydrogen Peroxide (H₂O₂)', atoms: [{e:'O',x:-0.72,y:0,z:0},{e:'O',x:0.72,y:0,z:0},{e:'H',x:-1.05,y:0.88,z:0.2},{e:'H',x:1.05,y:-0.88,z:0.2}], bonds: [[0,1,1],[0,2,1],[1,3,1]] },
  formaldehyde: { name: 'Formaldehyde (CH₂O)', atoms: [{e:'C',x:0,y:0,z:0},{e:'O',x:0,y:1.2,z:0},{e:'H',x:-0.9,y:-0.6,z:0},{e:'H',x:0.9,y:-0.6,z:0}], bonds: [[0,1,2],[0,2,1],[0,3,1]] },
  caffeine: { name: 'Caffeine (C₈H₁₀N₄O₂ core)', atoms: [{e:'C',x:0,y:0,z:0},{e:'N',x:1.3,y:0.4,z:0},{e:'C',x:1.5,y:1.7,z:0},{e:'N',x:0.3,y:2.2,z:0},{e:'C',x:-0.8,y:1.2,z:0},{e:'C',x:-2.1,y:1.4,z:0},{e:'N',x:-2.8,y:0.2,z:0},{e:'C',x:-2.0,y:-1.0,z:0},{e:'N',x:-0.7,y:-1.1,z:0},{e:'O',x:-2.5,y:-2.1,z:0},{e:'O',x:0.2,y:-2.1,z:0}], bonds: [[0,1,1],[1,2,1],[2,3,2],[3,4,1],[4,0,2],[4,5,1],[5,6,1],[6,7,1],[7,8,1],[8,0,1],[7,9,2],[8,10,1]] },
  aspirin: { name: 'Aspirin (ring core)', atoms: [0,1,2,3,4,5].map((i)=>{const a=i*Math.PI/3;return {e:'C',x:Math.cos(a)*1.4,y:Math.sin(a)*1.4,z:0};}).concat([{e:'C',x:2.5,y:1.0,z:0.2},{e:'O',x:3.2,y:1.9,z:0.2},{e:'O',x:2.9,y:-0.2,z:0.2}]), bonds: [[0,1,2],[1,2,1],[2,3,2],[3,4,1],[4,5,2],[5,0,1],[0,6,1],[6,7,2],[6,8,1]] },
  glucose: { name: 'Glucose (pyranose core)', atoms: [{e:'C',x:-1.2,y:0,z:0.2},{e:'C',x:-0.5,y:1.2,z:-0.2},{e:'C',x:0.9,y:1.2,z:0.2},{e:'C',x:1.5,y:0,z:-0.2},{e:'C',x:0.8,y:-1.2,z:0.2},{e:'O',x:-0.6,y:-1.2,z:-0.2}], bonds: [[0,1,1],[1,2,1],[2,3,1],[3,4,1],[4,5,1],[5,0,1]] }
};
$('#molSelect').innerHTML = Object.entries(MOLECULES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');

let scene, camera, renderer, controls, molGroup, atomMeshes = [], viewerStyle = 'ballstick';
function initOrResize3D() {
  const stage = $('#viewerStage');
  if (!renderer && typeof THREE !== 'undefined') {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(45, stage.clientWidth / stage.clientHeight, 0.1, 100);
    camera.position.set(0, 0, 7);
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(stage.clientWidth, stage.clientHeight);
    stage.appendChild(renderer.domElement);
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const dl = new THREE.DirectionalLight(0xffffff, 0.9); dl.position.set(6, 8, 6); scene.add(dl);
    molGroup = new THREE.Group(); scene.add(molGroup);

    const raycaster = new THREE.Raycaster(), mouse = new THREE.Vector2();
    const tooltip = $('#molTooltip');
    renderer.domElement.addEventListener('pointermove', (e) => {
      const r = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(atomMeshes);
      if (hits.length) {
        const d = hits[0].object.userData;
        tooltip.classList.remove('hidden');
        tooltip.style.left = `${e.clientX - r.left + 12}px`;
        tooltip.style.top = `${e.clientY - r.top + 12}px`;
        tooltip.textContent = `${d.element} · Mass ${d.mass} · ${d.bonds} bond(s)`;
      } else tooltip.classList.add('hidden');
    });

    (function anim() { requestAnimationFrame(anim); controls.update(); renderer.render(scene, camera); })();
    loadMolecule(MOLECULES.water);
  } else if (renderer) {
    camera.aspect = stage.clientWidth / stage.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(stage.clientWidth, stage.clientHeight);
  }
}

function loadMolecule(mol) {
  if (!molGroup) return;
  while (molGroup.children.length) molGroup.remove(molGroup.children[0]);
  atomMeshes = [];
  const bondCounts = mol.atoms.map(() => 0);
  mol.bonds.forEach(([a, b, order]) => { bondCounts[a] += order; bondCounts[b] += order; });

  mol.atoms.forEach((at, i) => {
    const r = viewerStyle === 'spacefill' ? (CPK_RADIUS[at.e] || 0.5) * 1.9 : viewerStyle === 'wireframe' ? 0.14 : (CPK_RADIUS[at.e] || 0.45) * 0.72;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(r, 24, 24),
      new THREE.MeshStandardMaterial({ color: ATOM_COLORS[at.e] || 0x94a3b8, roughness: 0.25, metalness: 0.12, wireframe: viewerStyle === 'wireframe' })
    );
    mesh.position.set(at.x, at.y, at.z);
    mesh.userData = { element: at.e, mass: ATOM_MASS[at.e] || '?', bonds: bondCounts[i] };
    molGroup.add(mesh); atomMeshes.push(mesh);
  });
  if (viewerStyle !== 'spacefill') {
    mol.bonds.forEach(([i, j, order]) => {
      const p1 = new THREE.Vector3(mol.atoms[i].x, mol.atoms[i].y, mol.atoms[i].z);
      const p2 = new THREE.Vector3(mol.atoms[j].x, mol.atoms[j].y, mol.atoms[j].z);
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(order > 1 ? 0.1 : 0.075, order > 1 ? 0.1 : 0.075, dir.length(), 10),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, wireframe: viewerStyle === 'wireframe' })
      );
      cyl.position.copy(p1).add(p2).multiplyScalar(0.5);
      cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      molGroup.add(cyl);
    });
  }
  $('#molMeta').textContent = `${mol.name} — ${mol.atoms.length} atoms, ${mol.bonds.length} bonds`;
}

$('#molSelect').addEventListener('change', (e) => loadMolecule(MOLECULES[e.target.value]));
$$('[data-style]').forEach((b) => b.addEventListener('click', () => {
  $$('[data-style]').forEach((x) => x.classList.remove('active')); b.classList.add('active');
  viewerStyle = b.dataset.style;
  loadMolecule(MOLECULES[$('#molSelect').value]);
}));

// ── 2D COMPOUND BUILDER -> VIEW 3D ──
const VALENCE = { H: 1, O: 2, N: 3, C: 4 };
let bAtoms = [], bBonds = [], selAtom = -1;
const bCanvas = $('#builderCanvas'), bCtx = bCanvas.getContext('2d');

function drawBuilder() {
  bCtx.clearRect(0, 0, bCanvas.width, bCanvas.height);
  bCtx.strokeStyle = 'rgba(255,255,255,0.06)';
  for (let x = 0; x < bCanvas.width; x += 40) { bCtx.beginPath(); bCtx.moveTo(x, 0); bCtx.lineTo(x, bCanvas.height); bCtx.stroke(); }
  for (let y = 0; y < bCanvas.height; y += 40) { bCtx.beginPath(); bCtx.moveTo(0, y); bCtx.lineTo(bCanvas.width, y); bCtx.stroke(); }
  bCtx.strokeStyle = '#cbd5e1'; bCtx.lineWidth = 3;
  bBonds.forEach(([i, j, ord]) => {
    const a = bAtoms[i], b = bAtoms[j];
    for (let k = 0; k < ord; k++) {
      const off = (k - (ord - 1) / 2) * 6;
      bCtx.beginPath(); bCtx.moveTo(a.x, a.y + off); bCtx.lineTo(b.x, b.y + off); bCtx.stroke();
    }
  });
  bAtoms.forEach((a, i) => {
    bCtx.beginPath(); bCtx.arc(a.x, a.y, 18, 0, Math.PI * 2);
    bCtx.fillStyle = i === selAtom ? '#8b5cf6' : '#1e293b'; bCtx.fill();
    bCtx.strokeStyle = '#94a3b8'; bCtx.lineWidth = 2; bCtx.stroke();
    bCtx.fillStyle = '#fff'; bCtx.font = 'bold 14px Inter'; bCtx.textAlign = 'center'; bCtx.textBaseline = 'middle';
    bCtx.fillText(a.e, a.x, a.y);
  });
}
function usedValence(idx) {
  return bBonds.reduce((s, [a, b, ord]) => s + (a === idx || b === idx ? ord : 0), 0);
}
bCanvas.addEventListener('click', (e) => {
  const r = bCanvas.getBoundingClientRect();
  const x = Math.round(((e.clientX - r.left) * (bCanvas.width / r.width)) / 20) * 20;
  const y = Math.round(((e.clientY - r.top) * (bCanvas.height / r.height)) / 20) * 20;
  const hit = bAtoms.findIndex((a) => Math.hypot(a.x - x, a.y - y) < 24);
  if (hit >= 0) {
    if (selAtom < 0) { selAtom = hit; }
    else if (selAtom !== hit) {
      const ord = parseInt($('#builderBond').value, 10);
      if (usedValence(selAtom) + ord > VALENCE[bAtoms[selAtom].e] || usedValence(hit) + ord > VALENCE[bAtoms[hit].e]) {
        showToast('Valence shell limit exceeded!');
      } else { bBonds.push([selAtom, hit, ord]); }
      selAtom = -1;
    } else selAtom = -1;
  } else {
    bAtoms.push({ e: $('#builderAtom').value, x, y });
    selAtom = -1;
  }
  drawBuilder();
});
$('#clearBuilderBtn').addEventListener('click', () => { bAtoms = []; bBonds = []; selAtom = -1; drawBuilder(); });
$('#viewIn3dBtn').addEventListener('click', () => {
  if (!bAtoms.length) return showToast('Place atoms first');
  const cx = bAtoms.reduce((s, a) => s + a.x, 0) / bAtoms.length;
  const cy = bAtoms.reduce((s, a) => s + a.y, 0) / bAtoms.length;
  const lifted = {
    name: 'Custom Molecule (VSEPR 3D)',
    atoms: bAtoms.map((a, i) => ({ e: a.e, x: (a.x - cx) / 55, y: -(a.y - cy) / 55, z: (i % 2 === 0 ? 0.35 : -0.35) })),
    bonds: bBonds.slice()
  };
  switchTab('viewer');
  loadMolecule(lifted);
  showToast('Opened custom compound in 3D Viewer');
});

// ── 118-ELEMENT PERIODIC TABLE ──
function renderBohrSvg(z) {
  const shells = getBohrShells(z);
  const cx = 64, cy = 64;
  let inner = `<circle cx="${cx}" cy="${cy}" r="10" fill="#8b5cf6"/>`;
  shells.forEach((cnt, idx) => {
    const r = 18 + idx * 10;
    inner += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(148,163,184,0.45)" stroke-width="1"/>`;
    for (let k = 0; k < cnt; k++) {
      const ang = (k / cnt) * Math.PI * 2;
      inner += `<circle cx="${(cx + Math.cos(ang) * r).toFixed(1)}" cy="${(cy + Math.sin(ang) * r).toFixed(1)}" r="2.6" fill="#38bdf8"/>`;
    }
  });
  return `<svg width="128" height="128" viewBox="0 0 128 128">${inner}</svg>`;
}

function renderPeriodicTable() {
  $('#periodicGrid').innerHTML = ELEMENTS_118.map(([num, sym, name, mass, fam, row, col]) => `
    <div class="pt-cell fam-${fam}" style="grid-row:${row};grid-column:${col};" data-el="${num}">
      <span class="pt-num">${num}</span>
      <span class="pt-sym">${sym}</span>
      <span class="pt-name">${name}</span>
    </div>
  `).join('');
  $$('.pt-cell').forEach((cell) => cell.addEventListener('click', () => {
    const num = parseInt(cell.dataset.el, 10);
    const el = ELEMENTS_118.find((x) => x[0] === num);
    const shells = getBohrShells(num);
    const drawer = $('#elementDrawer');
    drawer.classList.remove('hidden');
    drawer.innerHTML = `
      <div style="display:flex;align-items:center;gap:1rem;">
        ${renderBohrSvg(num)}
        <div>
          <h3 style="font-size:1.25rem;">${el[0]} · ${el[2]} (${el[1]})</h3>
          <div class="mono" style="font-size:0.84rem;color:var(--text-muted);margin-top:0.25rem;">Atomic Mass: ${el[3]} u</div>
          <div class="mono" style="font-size:0.84rem;color:var(--text-muted);">Shells: [${shells.join(', ')}]</div>
        </div>
      </div>
      <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
        <button class="btn btn-primary btn-sm" id="addElBeaker">Add to Beaker</button>
        <button class="btn btn-sm" id="sendElMolar">Send to Molar Mass</button>
      </div>
    `;
    $('#addElBeaker').addEventListener('click', () => { addToBeaker(el[1]); switchTab('lab'); showToast(`Added ${el[1]} to beaker`); });
    $('#sendElMolar').addEventListener('click', () => { $('#molarInput').value = el[1]; runMolar(); switchTab('equations'); });
  }));
}

startBeakerLoop();
drawBuilder();
renderPeriodicTable();
runMolar();
refreshIcons();
window.addEventListener('load', refreshIcons);
