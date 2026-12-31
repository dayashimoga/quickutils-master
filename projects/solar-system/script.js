(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  let scaleMode = 'solar';
  let timeSpeed = 1;
  let toastTimer = null;

  function showToast(msg) {
    const el = $('#quToast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  const PLANETS = [
    { name: 'Mercury', r: 10, size: 0.7, color: 0x9ca3af, speed: 1.6, tilt: 0.03, moons: 0, mass: '3.30×10²³ kg', grav: '3.7 m/s²', esc: '4.3 km/s', orb: '47.4 km/s', temp: '167°C', desc: 'Smallest rocky planet orbiting closest to the Sun.' },
    { name: 'Venus',   r: 15, size: 1.1, color: 0xf59e0b, speed: 1.15, tilt: 3.09, moons: 0, mass: '4.87×10²⁴ kg', grav: '8.87 m/s²', esc: '10.4 km/s', orb: '35.0 km/s', temp: '464°C', desc: 'Superheated greenhouse world with retrograde axial rotation.' },
    { name: 'Earth',   r: 21, size: 1.25, color: 0x2563eb, speed: 0.9, tilt: 0.41, moons: 1, mass: '5.97×10²⁴ kg', grav: '9.81 m/s²', esc: '11.2 km/s', orb: '29.8 km/s', temp: '15°C', desc: 'Oceanic terrestrial planet with active plate tectonics and magnetosphere.' },
    { name: 'Mars',    r: 28, size: 0.95, color: 0xef4444, speed: 0.72, tilt: 0.44, moons: 2, mass: '6.42×10²³ kg', grav: '3.71 m/s²', esc: '5.0 km/s', orb: '24.1 km/s', temp: '-65°C', desc: 'Home to Olympus Mons and Valles Marineris.' },
    { name: 'Jupiter', r: 44, size: 3.2, color: 0xd9a066, speed: 0.42, tilt: 0.05, moons: 95, mass: '1.90×10²⁷ kg', grav: '24.8 m/s²', esc: '59.5 km/s', orb: '13.1 km/s', temp: '-110°C', desc: 'Largest gas giant, sheltering the inner system via immense gravity.' },
    { name: 'Saturn',  r: 58, size: 2.7, color: 0xfde047, speed: 0.31, tilt: 0.47, moons: 146, rings: [3.6, 5.8, 0xfef08a], mass: '5.68×10²⁶ kg', grav: '10.4 m/s²', esc: '35.5 km/s', orb: '9.7 km/s', temp: '-140°C', desc: 'Ringed gas giant composed of ice and silicate ring particles.' },
    { name: 'Uranus',  r: 72, size: 1.9, color: 0x38bdf8, speed: 0.22, tilt: 1.71, moons: 28, rings: [2.5, 3.2, 0x7dd3fc], mass: '8.68×10²⁵ kg', grav: '8.7 m/s²', esc: '21.3 km/s', orb: '6.8 km/s', temp: '-195°C', desc: 'Ice giant tilted 98° onto its orbital side.' },
    { name: 'Neptune', r: 84, size: 1.85, color: 0x3b82f6, speed: 0.17, tilt: 0.49, moons: 16, mass: '1.02×10²⁶ kg', grav: '11.2 m/s²', esc: '23.5 km/s', orb: '5.4 km/s', temp: '-200°C', desc: 'Supersonic methane-wind ice giant at 30 AU.' }
  ];

  // --- Three.js Scene ---
  const canvas = $('#glCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 3000);
  const camTarget = new THREE.Vector3(0, 42, 85);
  camera.position.copy(camTarget);

  scene.add(new THREE.AmbientLight(0x334155, 1.0));
  scene.add(new THREE.PointLight(0xfff5d6, 2.5, 300));

  // === GROUP 1: SOLAR SYSTEM ===
  const solarGroup = new THREE.Group();
  scene.add(solarGroup);

  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(5.2, 40, 40),
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  solarGroup.add(sun);

  const orbitLines = new THREE.Group();
  solarGroup.add(orbitLines);
  const labelsLayer = $('#labelsLayer');

  const planetObjs = PLANETS.map((p, idx) => {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(p.size, 28, 28),
      new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.65, metalness: 0.1 })
    );
    mesh.rotation.z = p.tilt;
    if (p.rings) {
      const rMesh = new THREE.Mesh(
        new THREE.RingGeometry(p.rings[0], p.rings[1], 56),
        new THREE.MeshBasicMaterial({ color: p.rings[2], side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
      );
      rMesh.rotation.x = Math.PI / 2;
      mesh.add(rMesh);
    }
    solarGroup.add(mesh);

    const pts = [];
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * p.r, 0, Math.sin(a) * p.r));
    }
    orbitLines.add(new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.25 })
    ));

    // Proper pluralization: "1 moon" vs "2 moons"
    const moonStr = p.moons === 0 ? '' : `${p.moons} ${p.moons === 1 ? 'moon' : 'moons'}`;
    const tag = document.createElement('div');
    tag.className = 'body-label';
    tag.innerHTML = `${p.name}${moonStr ? `<small>${moonStr}</small>` : ''}`;
    tag.addEventListener('click', () => openInspector(p));
    labelsLayer.appendChild(tag);

    return { ...p, mesh, tag, angle: idx * 0.9 };
  });

  // 2,000-Rock InstancedMesh Asteroid Belt (between Mars r=28 and Jupiter r=44)
  const AST_COUNT = 2000;
  const astGeo = new THREE.DodecahedronGeometry(0.18, 0);
  const astMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const asteroidBelt = new THREE.InstancedMesh(astGeo, astMat, AST_COUNT);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < AST_COUNT; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 32 + Math.random() * 7.5;
    dummy.position.set(Math.cos(a) * rad, (Math.random() - 0.5) * 1.8, Math.sin(a) * rad);
    dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const sc = 0.5 + Math.random() * 1.4;
    dummy.scale.set(sc, sc * 0.8, sc);
    dummy.updateMatrix();
    asteroidBelt.setMatrixAt(i, dummy.matrix);
  }
  solarGroup.add(asteroidBelt);

  // Dynamic Comet with Sun-opposite tail
  const cometHead = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 12), new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
  const cometTail = new THREE.Mesh(
    new THREE.ConeGeometry(0.6, 7, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
  );
  cometTail.rotation.x = Math.PI / 2;
  cometTail.position.z = 3.5;
  const cometGroup = new THREE.Group();
  cometGroup.add(cometHead, cometTail);
  solarGroup.add(cometGroup);

  // === GROUP 2: SAGITTARIUS A* BLACK HOLE GLSL SHADER ===
  const bhGroup = new THREE.Group();
  bhGroup.visible = false;
  scene.add(bhGroup);
  const bhCore = new THREE.Mesh(new THREE.SphereGeometry(6, 40, 40), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  const bhUniforms = { uTime: { value: 0 } };
  const diskMat = new THREE.ShaderMaterial({
    uniforms: bhUniforms,
    transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r < 0.28 || r > 1.0) discard;
        float ang = atan(p.y, p.x);
        float swirl = sin(ang * 4.0 - uTime * 3.0 + r * 14.0) * 0.5 + 0.5;
        float doppler = 0.65 + 0.45 * cos(ang - 0.5);
        float fade = smoothstep(0.28, 0.38, r) * (1.0 - smoothstep(0.65, 1.0, r));
        vec3 col = mix(vec3(0.95, 0.32, 0.05), vec3(1.0, 0.88, 0.55), swirl * doppler);
        gl_FragColor = vec4(col * doppler, fade * (0.6 + 0.4 * swirl));
      }
    `
  });
  const bhDisk = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), diskMat);
  bhDisk.rotation.x = Math.PI / 2.4;
  const bhLens = new THREE.Mesh(
    new THREE.RingGeometry(6.05, 7.6, 64),
    new THREE.MeshBasicMaterial({ color: 0xfdba74, side: THREE.DoubleSide, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending })
  );
  bhGroup.add(bhCore, bhDisk, bhLens);

  // === GROUP 3: 100k-PARTICLE SPIRAL MILKY WAY ===
  const mwCount = 100000;
  const mwPos = new Float32Array(mwCount * 3);
  const mwCol = new Float32Array(mwCount * 3);
  for (let i = 0; i < mwCount; i++) {
    const r = Math.pow(Math.random(), 1.6) * 140;
    const arm = (i % 4) * (Math.PI / 2);
    const spin = r * 0.065;
    const scatter = (Math.random() - 0.5) * (4 + r * 0.14);
    mwPos[i*3] = Math.cos(arm + spin) * r + scatter;
    mwPos[i*3+1] = (Math.random() - 0.5) * (6 / (1 + r * 0.04));
    mwPos[i*3+2] = Math.sin(arm + spin) * r + (Math.random() - 0.5) * (4 + r * 0.14);
    const t = r / 140;
    mwCol[i*3] = 1.0 - t * 0.45;
    mwCol[i*3+1] = 0.85 - t * 0.25;
    mwCol[i*3+2] = 0.65 + t * 0.35;
  }
  const mwGeo = new THREE.BufferGeometry();
  mwGeo.setAttribute('position', new THREE.BufferAttribute(mwPos, 3));
  mwGeo.setAttribute('color', new THREE.BufferAttribute(mwCol, 3));
  const milkyWay = new THREE.Points(mwGeo, new THREE.PointsMaterial({ size: 0.55, vertexColors: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending }));
  milkyWay.visible = false;
  scene.add(milkyWay);

  // === GROUP 4: COSMIC WEB ===
  const webPts = [];
  for (let i = 0; i < 420; i++) {
    const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), r = 40 + Math.random() * 120;
    webPts.push(new THREE.Vector3(r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a)));
  }
  const webSegs = [];
  for (let i = 0; i < webPts.length; i++) {
    for (let j = i + 1; j < webPts.length; j++) {
      if (webPts[i].distanceTo(webPts[j]) < 28) webSegs.push(webPts[i], webPts[j]);
    }
  }
  const cosmicWeb = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(webSegs),
    new THREE.LineBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.38 })
  );
  cosmicWeb.visible = false;
  scene.add(cosmicWeb);

  // === N-BODY VELOCITY VERLET SANDBOX ===
  const rogueBodies = [];
  const GM_SUN = 260;
  function spawnRogue() {
    const ang = Math.random() * Math.PI * 2;
    const rad = 18 + Math.random() * 38;
    const vOrb = Math.sqrt(GM_SUN / rad) * (0.78 + Math.random() * 0.42);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 18, 18),
      new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x6d28d9, emissiveIntensity: 0.45 })
    );
    mesh.position.set(Math.cos(ang) * rad, (Math.random() - 0.5) * 4, Math.sin(ang) * rad);
    solarGroup.add(mesh);
    rogueBodies.push({
      mesh,
      vx: -Math.sin(ang) * vOrb,
      vy: (Math.random() - 0.5) * 0.8,
      vz: Math.cos(ang) * vOrb
    });
    $('#nbodyCount').textContent = `${rogueBodies.length} custom`;
    showToast('Slingshotted rogue planet into N-Body orbit!');
  }

  function stepNBody(dt) {
    const eps2 = 4.0;
    rogueBodies.forEach(b => {
      const p = b.mesh.position;
      const r2 = p.x*p.x + p.y*p.y + p.z*p.z + eps2;
      const invR3 = -GM_SUN / (r2 * Math.sqrt(r2));
      const ax = p.x * invR3, ay = p.y * invR3, az = p.z * invR3;
      b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
      p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt;
    });
  }

  function openInspector(p) {
    $('#inspTitle').textContent = p.name;
    $('#inspDesc').textContent = p.desc;
    $('#inspStats').innerHTML = `
      <div class="stat-box"><span>Mass</span><strong>${p.mass}</strong></div>
      <div class="stat-box"><span>Surface Gravity</span><strong>${p.grav}</strong></div>
      <div class="stat-box"><span>Escape Velocity</span><strong>${p.esc}</strong></div>
      <div class="stat-box"><span>Orbital Speed</span><strong>${p.orb}</strong></div>
      <div class="stat-box"><span>Mean Temp</span><strong>${p.temp}</strong></div>
      <div class="stat-box"><span>Satellites</span><strong>${p.moons} ${p.moons === 1 ? 'moon' : 'moons'}</strong></div>
    `;
    $('#inspector').classList.add('open');
  }

  function setScale(mode) {
    scaleMode = mode;
    solarGroup.visible = mode === 'solar';
    bhGroup.visible = mode === 'sgrA';
    milkyWay.visible = mode === 'milkyway';
    cosmicWeb.visible = mode === 'cosmic';
    labelsLayer.style.display = mode === 'solar' ? 'block' : 'none';
    const meta = {
      solar:    ['Solar System', 'Scale: ~30 AU', new THREE.Vector3(0, 42, 85)],
      sgrA:     ['Sagittarius A*', 'Scale: ~0.08 AU (Event Horizon)', new THREE.Vector3(0, 14, 42)],
      milkyway: ['Milky Way Galaxy', 'Scale: ~105,700 ly', new THREE.Vector3(0, 95, 165)],
      cosmic:   ['Cosmic Web Filaments', 'Scale: ~320 Mpc', new THREE.Vector3(0, 50, 195)]
    }[mode];
    $('#depthName').textContent = meta[0];
    $('#depthScale').textContent = meta[1];
    camTarget.copy(meta[2]);
    document.querySelectorAll('[data-scale]').forEach(b => b.classList.toggle('active', b.dataset.scale === mode));
  }

  // Orbit drag & wheel zoom
  let isDrag = false, lx = 0, ly = 0, theta = 0, phi = 0.55, camDist = 96;
  canvas.addEventListener('pointerdown', e => { isDrag = true; lx = e.clientX; ly = e.clientY; });
  window.addEventListener('pointermove', e => {
    if (!isDrag) return;
    theta -= (e.clientX - lx) * 0.006;
    phi = Math.max(0.12, Math.min(1.45, phi + (e.clientY - ly) * 0.006));
    lx = e.clientX; ly = e.clientY;
  });
  window.addEventListener('pointerup', () => { isDrag = false; });
  canvas.addEventListener('wheel', e => { camDist = Math.max(20, Math.min(260, camDist + e.deltaY * 0.08)); });

  let last = performance.now(), cometAng = 0;
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    bhUniforms.uTime.value += dt;

    if (scaleMode === 'solar') {
      planetObjs.forEach(p => {
        p.angle += p.speed * dt * timeSpeed * 0.28;
        p.mesh.position.set(Math.cos(p.angle) * p.r, 0, Math.sin(p.angle) * p.r);
        p.mesh.rotation.y += dt * 0.6;
        const proj = p.mesh.position.clone().project(camera);
        if (proj.z < 1) {
          p.tag.style.display = 'block';
          p.tag.style.left = `${(proj.x * 0.5 + 0.5) * window.innerWidth}px`;
          p.tag.style.top = `${(-proj.y * 0.5 + 0.5) * window.innerHeight}px`;
        } else p.tag.style.display = 'none';
      });
      asteroidBelt.rotation.y += dt * timeSpeed * 0.04;
      cometAng += dt * timeSpeed * 0.45;
      cometGroup.position.set(Math.cos(cometAng) * 34, 4 * Math.sin(cometAng), Math.sin(cometAng) * 20);
      cometGroup.lookAt(0, 0, 0);
      stepNBody(dt * timeSpeed * 0.8);
    } else if (scaleMode === 'milkyway') {
      milkyWay.rotation.y += dt * 0.06;
    } else if (scaleMode === 'cosmic') {
      cosmicWeb.rotation.y += dt * 0.03;
    } else if (scaleMode === 'sgrA') {
      bhLens.lookAt(camera.position);
    }

    const desired = new THREE.Vector3(
      Math.sin(theta) * Math.cos(phi) * camDist,
      Math.sin(phi) * camDist,
      Math.cos(theta) * Math.cos(phi) * camDist
    );
    camera.position.lerp(desired, 0.08);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  }

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // Wiring
  document.querySelectorAll('[data-scale]').forEach(b => b.addEventListener('click', () => {
    setScale(b.dataset.scale);
    camDist = { solar: 96, sgrA: 42, milkyway: 185, cosmic: 205 }[b.dataset.scale];
  }));
  $('#speedSlider').addEventListener('input', e => { timeSpeed = parseFloat(e.target.value); $('#speedLbl').textContent = `${timeSpeed.toFixed(1)}x`; });
  $('#chkAsteroids').addEventListener('change', e => { asteroidBelt.visible = e.target.checked; });
  $('#chkOrbits').addEventListener('change', e => { orbitLines.visible = e.target.checked; cometGroup.visible = e.target.checked; });
  $('#spawnPlanetBtn').addEventListener('click', spawnRogue);
  $('#clearNbodyBtn').addEventListener('click', () => {
    rogueBodies.forEach(b => solarGroup.remove(b.mesh));
    rogueBodies.length = 0;
    $('#nbodyCount').textContent = '0 custom';
    showToast('Cleared rogue bodies');
  });
  $('#catalogSearch').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const q = e.target.value.trim().toLowerCase();
      const hit = PLANETS.find(p => p.name.toLowerCase().includes(q));
      if (hit) { setScale('solar'); openInspector(hit); showToast(`Focused ${hit.name}`); }
    }
  });
  $('#closeInspBtn').addEventListener('click', () => $('#inspector').classList.remove('open'));
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  requestAnimationFrame(animate);
})();
