// Stack It: the whole climb in 3D, at true scale. Earth, the orbits of the Space
// Station, GPS and geostationary satellites, the stack of bills pointing at the Moon,
// and the Moon itself, 384,400 km away. Drag to turn, scroll or pinch to zoom, or pick
// a view. three.js loads only when the finale comes near the screen.
//
// Units: 1 = 1,000 km. Everything is to scale except the stack's width.

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const EARTH_R = 6.371;
const MOON_R = 1.737;
const MOON_D = 384.4;
const STACK_W = 1.0; // drawn 1,000 km wide so it's visible; a real stack is 15.6 cm wide
const ORBITS = [
  { r: EARTH_R + 0.4, label: 'Space Station', color: 0xffffff, opacity: 0.5 },
  { r: EARTH_R + 20.2, label: 'GPS', color: 0xffffff, opacity: 0.35 },
  { r: EARTH_R + 35.786, label: 'Geostationary', color: 0xe3b24c, opacity: 0.7 },
  { r: MOON_D, label: 'Moon’s orbit', color: 0xffffff, opacity: 0.2 },
];
const VIEWS = {
  near: { target: [24, 0, 0], dist: 105, theta: -1.05, phi: 1.12 },
  trip: { target: [190, 0, 0], dist: 560, theta: -1.35, phi: 0.95 },
  moon: { target: [MOON_D, 0, 0], dist: 14, theta: -2.2, phi: 1.25 },
};

export function createOrbit3D(root, { stackTop, reducedMotion }) {
  const wrap = root.querySelector('.orbit3d__view');
  const labelLayer = root.querySelector('.orbit3d__labels');
  const status = root.querySelector('.orbit3d__status');
  let api = null;
  let pendingTop = stackTop;

  const io = new IntersectionObserver((entries) => {
    const near = entries.some((e) => e.isIntersecting);
    if (near && !api) start();
    api?.setVisible(near);
  }, { rootMargin: '400px 0px' });
  io.observe(wrap);

  async function start() {
    api = { setVisible() {}, setStackTop(m) { pendingTop = m; } }; // placeholder while loading
    let THREE;
    try {
      THREE = await import(THREE_URL);
    } catch (err) {
      console.warn('[stack-it] 3D view unavailable.', err);
      status.textContent = 'The 3D view couldn’t load. The ruler above shows the same distances.';
      return;
    }
    try {
      api = build(THREE);
      api.setStackTop(pendingTop);
      status.hidden = true;
    } catch (err) {
      console.warn('[stack-it] 3D view failed (WebGL may be off).', err);
      status.textContent = 'This browser can’t show the 3D view. The ruler above shows the same distances.';
    }
  }

  function build(THREE) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    wrap.prepend(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 6000);

    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.6);
    sun.position.set(-1, 0.35, 0.6);
    scene.add(sun);

    // Stars
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(1800 * 3);
    for (let i = 0; i < 1800; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = 2500;
      starPos.set([Math.sqrt(1 - u * u) * Math.cos(a) * r, u * r, Math.sqrt(1 - u * u) * Math.sin(a) * r], i * 3);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false })));

    // Earth: an engraved globe, ocean blue with latitude and longitude lines
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_R, 64, 48),
      new THREE.MeshStandardMaterial({ map: globeTexture(THREE, '#2c6ba3', '#173f68', 'rgba(255,255,255,0.22)'), roughness: 0.85 }),
    );
    scene.add(earth);
    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_R * 1.04, 48, 32),
      new THREE.MeshBasicMaterial({ color: 0x8cc0ff, transparent: true, opacity: 0.16, side: THREE.BackSide }),
    );
    scene.add(atmosphere);

    // The Moon
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(MOON_R, 48, 32),
      new THREE.MeshStandardMaterial({ map: globeTexture(THREE, '#cfcabb', '#9d988b', 'rgba(60,58,52,0.25)'), roughness: 1 }),
    );
    moon.position.set(MOON_D, 0, 0);
    scene.add(moon);

    // Orbits, in the plane the stack and the Moon share
    for (const o of ORBITS) {
      const pts = [];
      for (let i = 0; i <= 256; i++) {
        const a = (i / 256) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * o.r, 0, Math.sin(a) * o.r));
      }
      scene.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: o.color, transparent: true, opacity: o.opacity }),
      ));
    }

    // The stack: a box of bills from Earth's surface toward the Moon
    const stackTex = billTexture(THREE);
    const stack = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ map: stackTex, roughness: 0.7 }),
    );
    scene.add(stack);

    function setStackTop(meters) {
      const len = meters / 1e6; // meters -> thousands of km
      stack.scale.set(len, STACK_W, STACK_W);
      stack.position.set(EARTH_R + len / 2, 0, 0);
      stackTex.repeat.set(Math.max(1, len / 1.2), 1);
      labels.top.pos.set(EARTH_R + len, STACK_W * 1.2, 0);
      labels.top.text = `Top of the stack · ${Math.round(meters / 1000).toLocaleString('en-US')} km`;
      labels.top.el.textContent = labels.top.text;
      dirty = true;
    }

    // HTML labels pinned to 3D points
    const label = (text, pos, cls = '') => {
      const el = document.createElement('span');
      el.className = `orbit3d__label ${cls}`;
      el.textContent = text;
      labelLayer.append(el);
      return { el, pos: new THREE.Vector3(...pos), text };
    };
    const labels = {
      earth: label('Earth', [0, EARTH_R * 1.35, 0]),
      top: label('Top of the stack', [50, 1, 0], 'orbit3d__label--top'),
      geo: label('Geostationary orbit', [0, 0, -(EARTH_R + 35.786)]),
      moon: label('The Moon · 384,400 km', [MOON_D, MOON_R * 1.6, 0]),
    };

    // Camera on a sphere around a target; smooth moves between views
    const cam = { ...structuredClone(VIEWS.near), target: new THREE.Vector3(...VIEWS.near.target) };
    let tween = null;
    let dirty = true;
    let visible = true;
    let lastInteraction = 0;

    function placeCamera() {
      const { target, dist, theta, phi } = cam;
      camera.position.set(
        target.x + dist * Math.sin(phi) * Math.cos(theta),
        target.y + dist * Math.cos(phi),
        target.z + dist * Math.sin(phi) * Math.sin(theta),
      );
      camera.lookAt(target);
    }

    function goTo(name) {
      const v = VIEWS[name];
      const from = { target: cam.target.clone(), dist: cam.dist, theta: cam.theta, phi: cam.phi };
      const to = { target: new THREE.Vector3(...v.target), dist: v.dist, theta: v.theta, phi: v.phi };
      if (reducedMotion()) {
        Object.assign(cam, to);
        dirty = true;
        return;
      }
      tween = { from, to, start: performance.now(), duration: 1400 };
    }

    function resize() {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      dirty = true;
    }
    new ResizeObserver(resize).observe(wrap);
    resize();

    // Drag to turn, wheel or pinch to zoom, arrows and +/- from the keyboard
    const pointers = new Map();
    let pinchStart = 0;
    const canvas = renderer.domElement;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) pinchStart = pinchDistance();
      tween = null;
    });
    canvas.addEventListener('pointermove', (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      if (pointers.size === 1) {
        cam.theta += (e.clientX - prev.x) * 0.006;
        cam.phi = Math.min(Math.PI - 0.05, Math.max(0.05, cam.phi - (e.clientY - prev.y) * 0.006));
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const d = pinchDistance();
        zoom(pinchStart / d);
        pinchStart = d;
      }
      touched();
    });
    const release = (e) => pointers.delete(e.pointerId);
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      zoom(Math.exp(e.deltaY * 0.0012));
      touched();
    }, { passive: false });
    wrap.addEventListener('keydown', (e) => {
      const turn = { ArrowLeft: [-0.08, 0], ArrowRight: [0.08, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[e.key];
      if (turn) {
        cam.theta += turn[0];
        cam.phi = Math.min(Math.PI - 0.05, Math.max(0.05, cam.phi + turn[1]));
      } else if (e.key === '+' || e.key === '=') zoom(0.85);
      else if (e.key === '-' || e.key === '_') zoom(1.18);
      else return;
      e.preventDefault();
      touched();
    });
    function pinchDistance() {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y) || 1;
    }
    function zoom(factor) {
      cam.dist = Math.min(1400, Math.max(EARTH_R * 1.6, cam.dist * factor));
    }
    function touched() {
      lastInteraction = performance.now();
      dirty = true;
    }

    root.querySelectorAll('[data-view3d]').forEach((b) => b.addEventListener('click', () => {
      root.querySelectorAll('[data-view3d]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      goTo(b.dataset.view3d);
      touched();
    }));

    const projected = new THREE.Vector3();
    function drawLabels() {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      for (const l of Object.values(labels)) {
        projected.copy(l.pos).project(camera);
        const onScreen = projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05;
        l.el.style.visibility = onScreen ? 'visible' : 'hidden';
        if (onScreen) l.el.style.transform = `translate(${((projected.x + 1) / 2) * w}px, ${((1 - projected.y) / 2) * h}px)`;
      }
    }

    function frame(now) {
      requestAnimationFrame(frame);
      if (!visible) return;
      if (tween) {
        const t = Math.min(1, (now - tween.start) / tween.duration);
        const k = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
        cam.target.lerpVectors(tween.from.target, tween.to.target, k);
        // zoom in log space so big distance changes feel even
        cam.dist = Math.exp(Math.log(tween.from.dist) + (Math.log(tween.to.dist) - Math.log(tween.from.dist)) * k);
        cam.theta = tween.from.theta + (tween.to.theta - tween.from.theta) * k;
        cam.phi = tween.from.phi + (tween.to.phi - tween.from.phi) * k;
        if (t === 1) tween = null;
        dirty = true;
      } else if (!reducedMotion() && now - lastInteraction > 4000) {
        cam.theta += 0.0009; // a slow drift when nobody's touching it
        dirty = true;
      }
      earth.rotation.y += 0.0006;
      if (!dirty) return;
      placeCamera();
      renderer.render(scene, camera);
      drawLabels();
      dirty = false;
    }
    requestAnimationFrame(frame);

    return {
      setStackTop,
      setVisible(v) {
        visible = v;
        dirty = true;
      },
    };
  }

  return {
    setStackTop(m) {
      pendingTop = m;
      api?.setStackTop(m);
    },
  };
}

/** An engraved-looking globe: a color gradient with latitude and longitude lines. */
function globeTexture(THREE, mid, edge, line) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, edge);
  grad.addColorStop(0.5, mid);
  grad.addColorStop(1, edge);
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);
  g.strokeStyle = line;
  g.lineWidth = 1.5;
  for (let lat = 1; lat < 12; lat++) {
    g.beginPath();
    g.moveTo(0, (lat / 12) * 512);
    g.lineTo(1024, (lat / 12) * 512);
    g.stroke();
  }
  for (let lon = 0; lon < 24; lon++) {
    g.beginPath();
    g.moveTo((lon / 24) * 1024, 0);
    g.lineTo((lon / 24) * 1024, 512);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Bills seen edge-on: green paper, dark edges every few pixels, a mustard strap band. */
function billTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#85bb65';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = 'rgba(47,82,34,0.7)';
  for (let x = 0; x < 256; x += 8) g.fillRect(x, 0, 1.5, 64);
  g.fillStyle = 'rgba(201,162,39,0.95)';
  g.fillRect(0, 26, 256, 12);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}
