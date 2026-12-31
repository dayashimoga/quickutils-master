(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const NUM_Q = 3;
  const COLS = 8;
  const DIM = 1 << NUM_Q; // 8

  let grid = Array.from({ length: COLS }, () => Array(NUM_Q).fill(null));
  let selectedGate = 'H';
  let theta = Math.PI / 2;
  let inspectQ = 0;
  let maxStep = COLS;
  let codeMode = 'qasm';
  let lastProbs = new Float64Array(DIM);
  let toastTimer = null;

  function showToast(msg, type = 'info') {
    const el = $('#quToast');
    el.textContent = msg;
    el.className = `qu-toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  // --- Interleaved Float64Array Statevector [re0, im0, re1, im1, ...] ---
  function applySingle(sv, q, m00r, m00i, m01r, m01i, m10r, m10i, m11r, m11i) {
    const bit = 1 << (NUM_Q - 1 - q);
    for (let i = 0; i < DIM; i++) {
      if ((i & bit) === 0) {
        const j = i | bit;
        const aR = sv[i * 2], aI = sv[i * 2 + 1];
        const bR = sv[j * 2], bI = sv[j * 2 + 1];
        sv[i * 2]     = (m00r * aR - m00i * aI) + (m01r * bR - m01i * bI);
        sv[i * 2 + 1] = (m00r * aI + m00i * aR) + (m01r * bI + m01i * bR);
        sv[j * 2]     = (m10r * aR - m10i * aI) + (m11r * bR - m11i * bI);
        sv[j * 2 + 1] = (m10r * aI + m10i * aR) + (m11r * bI + m11i * bR);
      }
    }
  }

  function applyCNOT(sv, ctrl, targ) {
    const cBit = 1 << (NUM_Q - 1 - ctrl);
    const tBit = 1 << (NUM_Q - 1 - targ);
    for (let i = 0; i < DIM; i++) {
      if ((i & cBit) !== 0 && (i & tBit) === 0) {
        const j = i | tBit;
        const r = sv[i * 2], im = sv[i * 2 + 1];
        sv[i * 2] = sv[j * 2]; sv[i * 2 + 1] = sv[j * 2 + 1];
        sv[j * 2] = r; sv[j * 2 + 1] = im;
      }
    }
  }

  function applySWAP(sv, a, b) {
    const bA = 1 << (NUM_Q - 1 - a);
    const bB = 1 << (NUM_Q - 1 - b);
    for (let i = 0; i < DIM; i++) {
      const hasA = (i & bA) !== 0;
      const hasB = (i & bB) !== 0;
      if (hasA && !hasB) {
        const j = (i ^ bA) | bB;
        const r = sv[i * 2], im = sv[i * 2 + 1];
        sv[i * 2] = sv[j * 2]; sv[i * 2 + 1] = sv[j * 2 + 1];
        sv[j * 2] = r; sv[j * 2 + 1] = im;
      }
    }
  }

  function applyCCX(sv, c1, c2, targ) {
    const b1 = 1 << (NUM_Q - 1 - c1);
    const b2 = 1 << (NUM_Q - 1 - c2);
    const bt = 1 << (NUM_Q - 1 - targ);
    for (let i = 0; i < DIM; i++) {
      if ((i & b1) && (i & b2) && !(i & bt)) {
        const j = i | bt;
        const r = sv[i * 2], im = sv[i * 2 + 1];
        sv[i * 2] = sv[j * 2]; sv[i * 2 + 1] = sv[j * 2 + 1];
        sv[j * 2] = r; sv[j * 2 + 1] = im;
      }
    }
  }

  function simulate() {
    const sv = new Float64Array(DIM * 2);
    sv[0] = 1; // |000>
    const s2 = Math.SQRT1_2;

    for (let col = 0; col < maxStep; col++) {
      for (let q = 0; q < NUM_Q; q++) {
        const cell = grid[col][q];
        if (!cell) continue;
        const { type, angle } = cell;
        const a = angle != null ? angle : Math.PI / 2;
        if (type === 'H') applySingle(sv, q, s2, 0, s2, 0, s2, 0, -s2, 0);
        else if (type === 'X') applySingle(sv, q, 0, 0, 1, 0, 1, 0, 0, 0);
        else if (type === 'Y') applySingle(sv, q, 0, 0, 0, -1, 0, 1, 0, 0);
        else if (type === 'Z') applySingle(sv, q, 1, 0, 0, 0, 0, 0, -1, 0);
        else if (type === 'S') applySingle(sv, q, 1, 0, 0, 0, 0, 0, 0, 1);
        else if (type === 'T') applySingle(sv, q, 1, 0, 0, 0, 0, 0, Math.cos(Math.PI/4), Math.sin(Math.PI/4));
        else if (type === 'RX') {
          const c = Math.cos(a/2), s = Math.sin(a/2);
          applySingle(sv, q, c, 0, 0, -s, 0, -s, c, 0);
        } else if (type === 'RY') {
          const c = Math.cos(a/2), s = Math.sin(a/2);
          applySingle(sv, q, c, 0, -s, 0, s, 0, c, 0);
        } else if (type === 'RZ') {
          applySingle(sv, q, Math.cos(-a/2), Math.sin(-a/2), 0, 0, 0, 0, Math.cos(a/2), Math.sin(a/2));
        } else if (type === 'CX') applyCNOT(sv, q, (q + 1) % NUM_Q);
        else if (type === 'SWAP') applySWAP(sv, q, (q + 1) % NUM_Q);
        else if (type === 'CCX') applyCCX(sv, 0, 1, 2);
      }
    }
    renderVisuals(sv);
    renderCode();
  }

  // Single-qubit reduced density matrix Bloch vector
  function computeBloch(sv, q) {
    const bit = 1 << (NUM_Q - 1 - q);
    let rho00 = 0, rho11 = 0, rho01R = 0, rho01I = 0;
    for (let i = 0; i < DIM; i++) {
      if ((i & bit) === 0) {
        const j = i | bit;
        const aR = sv[i*2], aI = sv[i*2+1];
        const bR = sv[j*2], bI = sv[j*2+1];
        rho00 += aR*aR + aI*aI;
        rho11 += bR*bR + bI*bI;
        rho01R += aR*bR + aI*bI;
        rho01I += aI*bR - aR*bI;
      }
    }
    return { x: 2 * rho01R, y: -2 * rho01I, z: rho00 - rho11 };
  }

  function renderVisuals(sv) {
    const probList = $('#probList');
    const phaseGrid = $('#phaseGrid');
    let pHtml = '';
    let phHtml = '';
    for (let i = 0; i < DIM; i++) {
      const re = sv[i*2], im = sv[i*2+1];
      const prob = re*re + im*im;
      lastProbs[i] = prob;
      const mag = Math.sqrt(prob);
      const phase = Math.atan2(im, re); // -PI..PI
      const hue = ((phase * 180 / Math.PI) + 360) % 360;
      const bin = i.toString(2).padStart(NUM_Q, '0');
      pHtml += `
        <div class="prob-row">
          <span>|${bin}&#10217;</span>
          <div class="prob-track"><div class="prob-fill" style="width:${(prob*100).toFixed(1)}%"></div></div>
          <span style="text-align:right">${(prob*100).toFixed(0)}%</span>
        </div>
      `;
      const x2 = 22 + Math.cos(phase) * (mag * 16);
      const y2 = 22 - Math.sin(phase) * (mag * 16);
      phHtml += `
        <div class="phase-cell">
          <svg viewBox="0 0 44 44" width="40" height="40">
            <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="1"/>
            <line x1="22" y1="22" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="hsl(${hue.toFixed(0)},85%,62%)" stroke-width="2.5" stroke-linecap="round"/>
            <circle cx="22" cy="22" r="2" fill="#fff"/>
          </svg>
          <div>|${bin}&#10217;</div>
        </div>
      `;
    }
    probList.innerHTML = pHtml;
    phaseGrid.innerHTML = phHtml;

    const b = computeBloch(sv, inspectQ);
    $('#blochQLabel').textContent = `Q${inspectQ}`;
    $('#blochStats').textContent = `x: ${b.x.toFixed(2)}  y: ${b.y.toFixed(2)}  z: ${b.z.toFixed(2)}`;
    updateBloch3D(b.x, b.y, b.z);
  }

  // --- Clamped Three.js Bloch Sphere (NO external overflow cloud!) ---
  let blochScene, blochCamera, blochRenderer, blochArrow, blochTip;
  function initBloch() {
    const container = $('#blochContainer');
    if (!container || typeof THREE === 'undefined') return;
    blochScene = new THREE.Scene();
    blochCamera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    blochCamera.position.set(2.3, 1.7, 2.5);
    blochCamera.lookAt(0, 0, 0);

    blochRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    blochRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(blochRenderer.domElement);

    // Strictly unit sphere (radius <= 1.0)
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.98, 24, 20),
      new THREE.MeshBasicMaterial({ color: 0x6366f1, wireframe: true, transparent: true, opacity: 0.16 })
    );
    blochScene.add(sphere);

    const eq = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 0.985, 64),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    eq.rotation.x = Math.PI / 2;
    blochScene.add(eq);

    // Axes clamped inside unit sphere
    const mkLine = (p1, p2, col) => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...p1), new THREE.Vector3(...p2)]);
      return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.55 }));
    };
    blochScene.add(mkLine([-1,0,0],[1,0,0], 0xf59e0b)); // Y
    blochScene.add(mkLine([0,-1,0],[0,1,0], 0x10b981)); // Z (up)
    blochScene.add(mkLine([0,0,-1],[0,0,1], 0xef4444)); // X

    blochArrow = new THREE.ArrowHelper(new THREE.Vector3(0,1,0), new THREE.Vector3(0,0,0), 0.95, 0x38bdf8, 0.18, 0.12);
    blochScene.add(blochArrow);
    blochTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
    );
    blochTip.position.set(0, 0.95, 0);
    blochScene.add(blochTip);

    const resize = () => {
      const w = container.clientWidth || 220;
      const h = container.clientHeight || 220;
      blochRenderer.setSize(w, h, false);
      blochCamera.aspect = w / h;
      blochCamera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(container);
    resize();

    let ang = 0.7;
    const animate = () => {
      requestAnimationFrame(animate);
      ang += 0.004;
      blochCamera.position.x = Math.cos(ang) * 3.1;
      blochCamera.position.z = Math.sin(ang) * 3.1;
      blochCamera.lookAt(0, 0, 0);
      blochRenderer.render(blochScene, blochCamera);
    };
    animate();
  }

  function updateBloch3D(x, y, z) {
    if (!blochArrow || !blochTip) return;
    // Clamp magnitude strictly <= 0.95
    const v = new THREE.Vector3(y, z, x);
    const len = Math.min(0.95, v.length());
    if (len < 0.02) {
      blochArrow.visible = false;
      blochTip.position.set(0, 0, 0);
    } else {
      blochArrow.visible = true;
      blochArrow.setDirection(v.clone().normalize());
      blochArrow.setLength(len, 0.16, 0.1);
      blochTip.position.copy(v.normalize().multiplyScalar(len));
    }
  }

  // --- Circuit Rendering ---
  function renderCircuit() {
    const rows = $('#circuitRows');
    let html = `<div class="step-header"><div></div>`;
    for (let c = 0; c < COLS; c++) {
      html += `<div class="step-col-lbl ${c === maxStep - 1 ? 'active' : ''}" data-col="${c}">C${c+1}</div>`;
    }
    html += `</div>`;

    for (let q = 0; q < NUM_Q; q++) {
      html += `<div class="qubit-row"><div class="qubit-label ${q === inspectQ ? 'active' : ''}" data-q="${q}">Q${q}</div>`;
      for (let c = 0; c < COLS; c++) {
        const cell = grid[c][q];
        const cls = `slot ${cell ? 'filled g-' + cell.type.toLowerCase() : ''} ${c >= maxStep ? 'beyond' : ''} ${c === maxStep - 1 ? 'step-active' : ''}`;
        const label = cell ? (cell.type === 'SWAP' ? 'SWP' : cell.type) : '';
        html += `<div class="${cls}" data-q="${q}" data-c="${c}" title="${cell ? cell.type + (cell.angle != null ? '('+cell.angle.toFixed(2)+')' : '') + ' — click to remove' : 'Click to place ' + selectedGate}">${label}</div>`;
      }
      html += `</div>`;
    }
    rows.innerHTML = html;

    rows.querySelectorAll('.qubit-label').forEach(el => {
      el.addEventListener('click', () => { inspectQ = +el.dataset.q; renderCircuit(); simulate(); });
    });
    rows.querySelectorAll('.step-col-lbl').forEach(el => {
      el.addEventListener('click', () => { maxStep = +el.dataset.col + 1; $('#stepReadout').textContent = `Col ${maxStep}/${COLS}`; renderCircuit(); simulate(); });
    });
    rows.querySelectorAll('.slot').forEach(el => {
      el.addEventListener('click', () => {
        const q = +el.dataset.q, c = +el.dataset.c;
        if (grid[c][q]) grid[c][q] = null;
        else grid[c][q] = { type: selectedGate, angle: ['RX','RY','RZ'].includes(selectedGate) ? theta : undefined };
        renderCircuit();
        simulate();
      });
    });
  }

  // --- OpenQASM 3.0 / Qiskit Exporter ---
  function renderCode() {
    let lines = codeMode === 'qasm'
      ? ['OPENQASM 3.0;', 'include "stdgates.inc";', `qubit[${NUM_Q}] q;`, `bit[${NUM_Q}] c;`, '']
      : ['from qiskit import QuantumCircuit', '', `qc = QuantumCircuit(${NUM_Q}, ${NUM_Q})`, ''];
    for (let c = 0; c < COLS; c++) {
      for (let q = 0; q < NUM_Q; q++) {
        const cell = grid[c][q];
        if (!cell) continue;
        const t = cell.type.toLowerCase();
        const nxt = (q + 1) % NUM_Q;
        const ang = (cell.angle != null ? cell.angle : Math.PI/2).toFixed(3);
        if (codeMode === 'qasm') {
          if (['rx','ry','rz'].includes(t)) lines.push(`${t}(${ang}) q[${q}];`);
          else if (t === 'cx') lines.push(`cx q[${q}], q[${nxt}];`);
          else if (t === 'swap') lines.push(`swap q[${q}], q[${nxt}];`);
          else if (t === 'ccx') lines.push(`ccx q[0], q[1], q[2];`);
          else lines.push(`${t} q[${q}];`);
        } else {
          if (['rx','ry','rz'].includes(t)) lines.push(`qc.${t}(${ang}, ${q})`);
          else if (t === 'cx') lines.push(`qc.cx(${q}, ${nxt})`);
          else if (t === 'swap') lines.push(`qc.swap(${q}, ${nxt})`);
          else if (t === 'ccx') lines.push(`qc.ccx(0, 1, 2)`);
          else lines.push(`qc.${t}(${q})`);
        }
      }
    }
    if (codeMode === 'qasm') lines.push('', 'c = measure q;');
    else lines.push('', 'qc.measure_all()');
    $('#codeOutput').textContent = lines.join('\n');
  }

  // --- 1024-Shot Inverse-CDF Sampler ---
  function runShots() {
    const counts = new Array(DIM).fill(0);
    const totalShots = 1024;
    for (let s = 0; s < totalShots; s++) {
      const r = Math.random();
      let acc = 0;
      let picked = DIM - 1;
      for (let i = 0; i < DIM; i++) {
        acc += lastProbs[i];
        if (r <= acc) { picked = i; break; }
      }
      counts[picked]++;
    }
    const maxC = Math.max(1, ...counts);
    $('#shotsWrap').style.display = 'block';
    $('#shotList').innerHTML = counts.map((cnt, i) => `
      <div class="shot-row">
        <span>|${i.toString(2).padStart(NUM_Q, '0')}&#10217;</span>
        <div class="prob-track"><div class="shot-fill" style="width:${(cnt/maxC*100).toFixed(1)}%"></div></div>
        <span style="text-align:right">${cnt}</span>
      </div>
    `).join('');
    showToast('Sampled 1024 measurement shots', 'success');
  }

  // --- Wiring ---
  document.querySelectorAll('#gatesGrid .gate-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedGate = btn.dataset.gate;
      $('#activeGateLbl').textContent = selectedGate;
      document.querySelectorAll('#gatesGrid .gate-btn').forEach(b => b.classList.toggle('selected', b === btn));
    });
  });

  $('#angleSlider').addEventListener('input', e => {
    theta = parseFloat(e.target.value);
    $('#angleVal').textContent = `${theta.toFixed(2)} rad (${(theta / Math.PI).toFixed(2)}π)`;
  });

  $('#stepPrevBtn').addEventListener('click', () => { maxStep = Math.max(0, maxStep - 1); $('#stepReadout').textContent = `Col ${maxStep}/${COLS}`; renderCircuit(); simulate(); });
  $('#stepNextBtn').addEventListener('click', () => { maxStep = Math.min(COLS, maxStep + 1); $('#stepReadout').textContent = `Col ${maxStep}/${COLS}`; renderCircuit(); simulate(); });

  $('#resetBtn').addEventListener('click', () => {
    grid = Array.from({ length: COLS }, () => Array(NUM_Q).fill(null));
    maxStep = COLS;
    $('#stepReadout').textContent = `Col ${maxStep}/${COLS}`;
    $('#shotsWrap').style.display = 'none';
    renderCircuit(); simulate();
    showToast('Circuit reset', 'info');
  });

  $('#demoBell').addEventListener('click', () => {
    grid = Array.from({ length: COLS }, () => Array(NUM_Q).fill(null));
    grid[0][0] = { type: 'H' };
    grid[1][0] = { type: 'CX' };
    maxStep = COLS; renderCircuit(); simulate();
    showToast('Loaded Bell State (|000⟩ + |110⟩)/√2', 'success');
  });
  $('#demoInterf').addEventListener('click', () => {
    grid = Array.from({ length: COLS }, () => Array(NUM_Q).fill(null));
    grid[0][0] = { type: 'H' };
    grid[1][0] = { type: 'Z' };
    grid[2][0] = { type: 'H' };
    maxStep = COLS; renderCircuit(); simulate();
    showToast('Loaded Interference demo (Q0 → |1⟩)', 'success');
  });
  $('#demoGHZ').addEventListener('click', () => {
    grid = Array.from({ length: COLS }, () => Array(NUM_Q).fill(null));
    grid[0][0] = { type: 'H' };
    grid[1][0] = { type: 'CX' };
    grid[2][1] = { type: 'CX' };
    maxStep = COLS; renderCircuit(); simulate();
    showToast('Loaded 3-Qubit GHZ State', 'success');
  });

  $('#runShotsBtn').addEventListener('click', runShots);
  $('#tabQasm').addEventListener('click', () => { codeMode = 'qasm'; $('#tabQasm').classList.add('active'); $('#tabQiskit').classList.remove('active'); renderCode(); });
  $('#tabQiskit').addEventListener('click', () => { codeMode = 'qiskit'; $('#tabQiskit').classList.add('active'); $('#tabQasm').classList.remove('active'); renderCode(); });
  $('#copyCodeBtn').addEventListener('click', () => {
    navigator.clipboard.writeText($('#codeOutput').textContent).then(() => showToast('Code copied!', 'success'));
  });

  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  initBloch();
  renderCircuit();
  simulate();
})();
