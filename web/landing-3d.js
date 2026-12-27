/* The landing page's opening scene: a floodlit pitch at dusk, drawn with three.js.
   Scrolling through the scene flies the camera from above the ground to behind the bowler, rides with a pink ball
   down the pitch, and the ball hits middle stump. Then it turns and flies down the ground into the scoreboard, which
   becomes the page's own scoreboard: the 3D board is fitted to the HTML board's exact rectangle. The closing figure (batters bowled this season) comes from the
   season data that landing.js loads. The delivery is drawn for illustration: Cricsheet has no ball tracking.
   No WebGL, or reduced motion: the scene is one still frame and nothing pins. */
import * as THREE from "three";

const $ = (id) => document.getElementById(id);
const root = document.documentElement,
  still = matchMedia("(prefers-reduced-motion: reduce)");
const section = $("scene"),
  canvas = $("gl");
const css = (v) => getComputedStyle(root).getPropertyValue(v).trim();

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
} catch (e) {
  renderer = null;
}
if (renderer) start();

function start() {
  const phone = innerWidth <= 820;
  renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 2));
  renderer.shadowMap.enabled = !phone;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  root.classList.toggle("gl", !still.matches);

  const C = {
    ball: css("--gl-ball"),
    gold: css("--gl-gold"),
    cream: css("--bc-cream"),
    sand: css("--color-sand") || "#c9a978",
    frame: css("--color-frame"),
    face: css("--color-board"),
    edge: css("--color-frame-edge"),
  };
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(38, 1, 0.05, 600);

  /* dusk sky: violet overhead, rose at the horizon */
  const sky = document.createElement("canvas");
  sky.width = 4;
  sky.height = 256;
  {
    const g = sky.getContext("2d"),
      gr = g.createLinearGradient(0, 0, 0, 256);
    [
      [0, "#1a1030"],
      [0.55, "#3d1f45"],
      [0.8, "#8a3d5c"],
      [1, "#d98a6a"],
    ].forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 256);
  }
  const skyT = new THREE.CanvasTexture(sky);
  skyT.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyT;
  scene.fog = new THREE.Fog(0x2a1530, 60, 220);

  /* outfield in dusk shadow, mown in stripes */
  {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d");
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? "#47294a" : "#523253";
      g.fillRect(0, i * 32, 512, 32);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 6);
    const f = new THREE.Mesh(
      new THREE.CircleGeometry(70.3, 128),
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }),
    );
    f.rotation.x = -Math.PI / 2;
    f.receiveShadow = true;
    scene.add(f);
  }

  /* the pitch: 22 yards of clay with chalk creases */
  const HALF = 20.12 / 2;
  {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 1024;
    const g = c.getContext("2d");
    g.fillStyle = C.sand;
    g.fillRect(0, 0, 128, 1024);
    for (let i = 0; i < 2400; i++) {
      g.fillStyle = `rgba(${90 + Math.random() * 60},${70 + Math.random() * 40},40,${Math.random() * 0.12})`;
      g.fillRect(Math.random() * 128, Math.random() * 1024, 2, 2);
    }
    g.fillStyle = C.cream;
    [1.22 / 22, 1 - 1.22 / 22, 1 / 22, 1 - 1 / 22].forEach((f) => g.fillRect(0, 1024 * f, 128, 3));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(3.05, 22),
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }),
    );
    p.rotation.x = -Math.PI / 2;
    p.position.y = 0.01;
    p.receiveShadow = true;
    scene.add(p);
  }

  /* stumps and bails */
  const wood = new THREE.MeshStandardMaterial({ color: 0xf1e4cc, roughness: 0.5 });
  const gold = new THREE.MeshStandardMaterial({
    color: new THREE.Color(C.gold),
    roughness: 0.35,
    metalness: 0.3,
  });
  function wicket(z) {
    const g = new THREE.Group(),
      stumps = [],
      bails = [];
    [-0.114, 0, 0.114].forEach((x) => {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.71, 16), wood);
      s.geometry.translate(0, 0.355, 0);
      s.position.set(x, 0, 0);
      s.castShadow = true;
      g.add(s);
      stumps.push(s);
    });
    [-0.057, 0.057].forEach((x) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 8), gold);
      b.rotation.z = Math.PI / 2;
      b.position.set(x, 0.72, 0);
      b.castShadow = true;
      g.add(b);
      bails.push(b);
    });
    g.position.z = z;
    scene.add(g);
    return { stumps, bails };
  }
  wicket(-HALF);
  const near = wicket(HALF);

  /* the pink ball */
  const ball = new THREE.Group();
  {
    const s = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 32, 24),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(C.ball), roughness: 0.35 }),
    );
    const seam = new THREE.Mesh(
      new THREE.TorusGeometry(0.0362, 0.003, 6, 48),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(C.cream) }),
    );
    s.castShadow = true;
    ball.add(s, seam);
    scene.add(ball);
  }
  const mark = new THREE.Mesh(
    new THREE.CircleGeometry(0.06, 24),
    new THREE.MeshBasicMaterial({ color: 0x5a3a2a, transparent: true, opacity: 0 }),
  );
  mark.rotation.x = -Math.PI / 2;
  mark.position.y = 0.015;
  scene.add(mark);
  const TN = 60,
    trailPos = new Float32Array(TN * 3);
  const trail = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      color: new THREE.Color(C.gold),
      transparent: true,
      opacity: 0.55,
    }),
  );
  trail.geometry.setAttribute("position", new THREE.BufferAttribute(trailPos, 3));
  scene.add(trail);

  /* light: a dusk fill and four floodlight towers, each lamp bank haloed in the evening haze */
  const glow = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d"),
      r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,240,220,.9)");
    r.addColorStop(0.25, "rgba(255,210,170,.35)");
    r.addColorStop(1, "rgba(255,180,140,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  scene.add(new THREE.HemisphereLight(0x9a7ab0, 0x2a1530, 0.6));
  const sun = new THREE.DirectionalLight(0xffb48a, 0.7);
  sun.position.set(-40, 20, -60);
  scene.add(sun);
  [
    [-45, -45],
    [45, -45],
    [-45, 45],
    [45, 45],
  ].forEach(([x, z], i) => {
    const l = new THREE.SpotLight(0xfff0dc, 260, 0, 0.45, 0.6, 1.4);
    l.position.set(x, 38, z);
    l.target.position.set(0, 0, 0);
    if (i === 1 && !phone) {
      l.castShadow = true;
      l.shadow.mapSize.set(2048, 2048);
      l.shadow.bias = -0.0004;
    }
    scene.add(l, l.target);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.8, 38, 8),
      new THREE.MeshStandardMaterial({ color: 0x1c1224 }),
    );
    pole.position.set(x * 1.32, 19, z * 1.32);
    scene.add(pole);
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(6, 3, 0.6),
      new THREE.MeshBasicMaterial({ color: 0xfff4e0 }),
    );
    lamp.position.set(x * 1.32, 38.5, z * 1.32);
    lamp.lookAt(0, 0, 0);
    scene.add(lamp);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glow,
        color: 0xffe6c4,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    halo.scale.set(26, 26, 1);
    halo.position.copy(lamp.position);
    scene.add(halo);
  });

  /* the ground around the square: the 30-yard circle, the boundary rope, the stands and their crowd */
  {
    const chalk = new THREE.MeshBasicMaterial({
      color: new THREE.Color(C.cream),
      transparent: true,
      opacity: 0.55,
    });
    const ring30 = 27.43,
      dash = new THREE.PlaneGeometry(0.22, 1.6);
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2,
        d = new THREE.Mesh(dash, chalk);
      d.rotation.x = -Math.PI / 2;
      d.rotation.z = -a;
      d.position.set(Math.cos(a) * ring30, 0.02, Math.sin(a) * ring30);
      scene.add(d);
    }
    const rope = new THREE.Mesh(
      new THREE.TorusGeometry(70, 0.22, 8, 160),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(C.cream), roughness: 0.6 }),
    );
    rope.rotation.x = -Math.PI / 2;
    rope.position.y = 0.2;
    scene.add(rope);
    const apron = new THREE.Mesh(
      new THREE.RingGeometry(70.3, 86, 128),
      new THREE.MeshStandardMaterial({ color: 0x2a1a2e, roughness: 1 }),
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = 0.005;
    scene.add(apron);
    /* tiers of seats, the crowd as specks of light: phone torches and lit faces under the floodlights */
    const c = document.createElement("canvas");
    c.width = 2048;
    c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#1c1224";
    g.fillRect(0, 0, 2048, 256);
    for (let r = 0; r < 12; r++) {
      g.fillStyle = r % 2 ? "#24182c" : "#201527";
      g.fillRect(0, r * 21, 2048, 21);
    }
    const tints = ["#f5ece0", "#f0c25a", "#e86ca0", "#c9a978"];
    for (let i = 0; i < 5200; i++) {
      const y = Math.random() * 250;
      g.globalAlpha = 0.25 + Math.random() * 0.6 * (1 - y / 300);
      g.fillStyle = tints[Math.random() < 0.7 ? 0 : 1 + ((Math.random() * 3) | 0)];
      g.fillRect(Math.random() * 2048, y, 2, 2);
    }
    g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(3, 1);
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(118, 88, 22, 128, 1, true),
      new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: true }),
    );
    stand.position.y = 11;
    scene.add(stand);
    const roof = new THREE.Mesh(
      new THREE.RingGeometry(104, 124, 128),
      new THREE.MeshBasicMaterial({ color: 0x140c1a, side: THREE.DoubleSide }),
    );
    roof.rotation.x = -Math.PI / 2;
    roof.position.y = 23;
    scene.add(roof);
  }

  /* the scoreboard, beyond the far boundary over the bowler's end. Flat colours, no fog and no tone mapping, so its
     face is exactly the colour of the page's board when one replaces the other */
  const flat = (c) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(c), fog: false, toneMapped: false });
  const SB = new THREE.Vector3(0, 13, -HALF - 58),
    SBH = 9;
  const sb = new THREE.Group(),
    sbFrame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat(C.frame)),
    sbFace = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat(C.face));
  const sbBack = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x2a1d18, roughness: 0.9 }),
  );
  /* from the ground, the board shows rows of lit number plates; it turns flat as the page's board takes over */
  const plates = (() => {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 160;
    const g = c.getContext("2d");
    g.fillStyle = C.face;
    g.fillRect(0, 0, 512, 160);
    [
      [18, 46, 4, C.gold],
      [72, 30, 8, C.cream],
      [112, 30, 8, C.cream],
    ].forEach(([y, h, n, col], r) => {
      g.fillStyle = col;
      g.globalAlpha = r ? 0.5 : 0.8;
      g.fillRect(24, y + 4, r ? 120 : 200, r ? 8 : 14);
      for (let i = 0; i < n; i++) g.fillRect(512 - 24 - (n - i) * (r ? 30 : 46), y, r ? 24 : 38, h);
    });
    g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  sbFace.material.map = plates;
  sbFace.material.color.set(0xffffff);
  sbFace.material.needsUpdate = true;
  let flatFace = false;
  const faceFlat = (on) => {
    if (on === flatFace) return;
    flatFace = on;
    sbFace.material.map = on ? null : plates;
    sbFace.material.color.set(on ? new THREE.Color(C.face) : 0xffffff);
    sbFace.material.needsUpdate = true;
  };
  sbFace.position.z = 0.02;
  sbBack.position.z = -0.35;
  sb.add(sbBack, sbFrame, sbFace);
  sb.position.copy(SB);
  scene.add(sb);
  const legs = [-1, 1].map((s) => {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.45, 1, 10),
      new THREE.MeshStandardMaterial({ color: 0x1c1224 }),
    );
    scene.add(m);
    return [m, s];
  });
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 5),
    new THREE.MeshStandardMaterial({ color: 0xe9dccb, roughness: 1 }),
  );
  screen.position.set(0, 2.5, -HALF - 52);
  scene.add(screen);
  const sbEl = $("board"),
    sbWrap = $("sc-board"),
    veil = section.querySelector(".veil"),
    shade = section.querySelector(".shade");
  const fin = { pos: [0, SB.y, SB.z + 20], look: [0, SB.y, SB.z] };
  function fit() {
    // size the 3D board like the page's board, and find the camera pose that frames it on that rectangle
    const c = canvas.getBoundingClientRect(),
      r = sbEl.getBoundingClientRect();
    if (!r.width || !c.height) return;
    const bw = parseFloat(getComputedStyle(sbEl).borderTopWidth) || 0,
      W = (SBH * r.width) / r.height;
    sbFrame.scale.set(W, SBH, 1);
    sbFace.scale.set(W * (1 - (2 * bw) / r.width), SBH * (1 - (2 * bw) / r.height), 1);
    sbBack.scale.set(W, SBH, 0.6);
    legs.forEach(([m, s]) => {
      const h = SB.y - SBH / 2;
      m.scale.y = h;
      m.position.set(s * W * 0.32, h / 2, SB.z - 0.4);
    });
    const tan = Math.tan((cam.fov * Math.PI) / 360),
      d = (SBH * c.height) / (r.height * 2 * tan),
      k = (2 * d * tan) / c.height;
    const dx = r.left + r.width / 2 - (c.left + c.width / 2),
      dy = r.top + r.height / 2 - (c.top + c.height / 2);
    fin.pos = [SB.x - dx * k, SB.y + dy * k, SB.z + 0.02 + d];
    fin.look = [fin.pos[0], fin.pos[1], SB.z];
    K[K.length - 2].pos = K[K.length - 1].pos = fin.pos;
    K[K.length - 2].look = K[K.length - 1].look = fin.look;
  }

  /* the delivery: release, bounce on a good length, hit middle stump */
  const REL = new THREE.Vector3(0.25, 2.15, -HALF + 1.5),
    BOUNCE = new THREE.Vector3(0.08, 0.036, HALF - 5.2),
    HIT = new THREE.Vector3(0, 0.32, HALF);
  const bez = (a, b, c, t) =>
    a
      .clone()
      .multiplyScalar((1 - t) ** 2)
      .add(b.clone().multiplyScalar(2 * (1 - t) * t))
      .add(c.clone().multiplyScalar(t * t));
  const C1 = new THREE.Vector3((REL.x + BOUNCE.x) / 2, 1.9, (REL.z + BOUNCE.z) / 2),
    C2 = new THREE.Vector3((BOUNCE.x + HIT.x) / 2, 0.55, (BOUNCE.z + HIT.z) / 2);
  const ballAt = (t) =>
    t < 0.7 ? bez(REL, C1, BOUNCE, t / 0.7) : bez(BOUNCE, C2, HIT, (t - 0.7) / 0.3);
  const band = (p, a, b) => Math.max(0, Math.min(1, (p - a) / (b - a)));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const out = (t) => 1 - Math.pow(1 - t, 3);
  const V = (a) => new THREE.Vector3(...a);

  /* camera path: above the ground, behind the bowler, with the ball, close on the stumps, pulled away */
  const K = [
    { p: 0, pos: [20, 12, 40], look: [-14, 8, -14] },
    { p: 0.18, pos: [6, 9, -HALF - 14], look: [0, 0.6, HALF] },
    { p: 0.3, pos: [0.9, 2.2, -HALF - 3.5], look: [0, 0.8, HALF - 4] },
    { p: 0.56, pos: [3.2, 1.1, HALF - 3.8], look: [0, 0.35, HALF] },
    { p: 0.7, pos: [1.6, 0.6, HALF - 1.6], look: [0, 0.4, HALF] },
    { p: 0.8, pos: [-5, 2.6, HALF + 6], look: [0, 0.4, HALF] },
    { p: 0.87, pos: [-1.5, 4, HALF + 12], look: [SB.x, SB.y, SB.z] },
    { p: 0.97, pos: fin.pos, look: fin.look },
    { p: 1, pos: fin.pos, look: fin.look },
  ];
  const look = new THREE.Vector3();
  function camAt(p) {
    let i = 0;
    while (i < K.length - 2 && p > K[i + 1].p) i++;
    const a = K[i],
      b = K[i + 1],
      t = ease(band(p, a.p, b.p));
    cam.position.copy(V(a.pos).lerp(V(b.pos), t));
    look.copy(V(a.look).lerp(V(b.look), t));
  }
  function wreck(s) {
    const [off, mid, leg] = near.stumps,
      [b1, b2] = near.bails;
    mid.rotation.x = Math.min(1.15, s * 3.2) * (1 - Math.exp(-s * 6));
    mid.position.z = Math.min(0.25, s * 0.7);
    off.rotation.x = Math.min(0.5, s * 1.6) * (1 - Math.exp(-s * 5));
    off.rotation.z = -Math.min(0.18, s * 0.6);
    leg.rotation.x = Math.min(0.35, s * 1.2) * (1 - Math.exp(-s * 5));
    leg.rotation.z = Math.min(0.12, s * 0.4);
    [
      [b1, -1.6, 4.2, 2.1],
      [b2, 1.2, 3.6, 2.8],
    ].forEach(([b, vx, vy, vz], i) => {
      const t = Math.min(s, 1.2),
        y = Math.max(0.01, 0.72 + vy * t - 4.9 * t * t);
      b.position.set((i ? 0.057 : -0.057) + vx * t, y, vz * t);
      b.rotation.set(t * 14 * (i ? 1 : -1), t * 9, Math.PI / 2 + t * 6);
    });
  }

  /* the copy over the scene: the opening lines leave, the season's figure arrives and counts up */
  const open = $("sc-open"),
    end = $("sc-end"),
    big = $("sc-big");
  function copy(p) {
    open.style.setProperty("--o1", (1 - band(p, 0.2, 0.27)).toFixed(3));
    open.style.visibility = p > 0.27 ? "hidden" : "";
    end.style.setProperty("--o2", (band(p, 0.72, 0.76) * (1 - band(p, 0.84, 0.87))).toFixed(3));
    big.textContent = Math.round((+big.dataset.n || 0) * out(band(p, 0.72, 0.84))).toLocaleString(
      "en-US",
    );
    const ob = band(p, 0.945, 0.97); // the page's board takes over from the 3D one, then the ground settles into the page
    sbWrap.style.setProperty("--ob", ob.toFixed(3));
    sbWrap.style.visibility = ob > 0.01 ? "" : "hidden";
    veil.style.setProperty("--ov", band(p, 0.955, 0.995).toFixed(3));
    shade.style.setProperty("--os", (1 - band(p, 0.86, 0.94)).toFixed(3));
    if (p > 0.96 && !lit) {
      lit = true;
      dispatchEvent(new CustomEvent("cil:board"));
    }
  }

  let lit = false;
  function draw(p) {
    if (p > 0.85) fit();
    faceFlat(p > 0.9);
    camAt(p);
    const flight = band(p, 0.32, 0.64),
      bp = ballAt(flight);
    const w = ease(band(p, 0.28, 0.36)) * (1 - ease(band(p, 0.6, 0.66))); // ride behind the ball during the delivery
    if (w > 0) {
      cam.position.lerp(bp.clone().add(new THREE.Vector3(0.7, 0.55 + (1 - flight) * 0.5, -2.6)), w);
      look.lerp(bp.clone().lerp(HIT, 0.6), w);
    }
    if (p > 0.64 && p < 0.7 && !still.matches) {
      const k = (1 - band(p, 0.64, 0.7)) * 0.03;
      cam.position.x += (Math.random() - 0.5) * k;
      cam.position.y += (Math.random() - 0.5) * k;
    }
    cam.lookAt(look);
    ball.position.copy(bp);
    ball.rotation.x = flight * 40;
    ball.visible = flight > 0 && p < 0.86;
    mark.material.opacity = flight >= 0.7 ? 0.55 : 0;
    mark.position.set(BOUNCE.x, 0.015, BOUNCE.z);
    for (let i = 0; i < TN; i++) {
      const q = ballAt((flight * i) / (TN - 1));
      trailPos.set([q.x, q.y, q.z], i * 3);
    }
    trail.geometry.attributes.position.needsUpdate = true;
    trail.geometry.setDrawRange(0, Math.max(2, Math.floor(TN * flight)));
    trail.visible = flight > 0.02 && p < 0.86;
    trail.material.opacity = 0.55 * (1 - band(p, 0.7, 0.84));
    wreck(Math.max(0, (p - 0.64) * 4.5));
    copy(p);
    renderer.render(scene, cam);
  }

  /* scroll drives the scene, eased so wheel steps glide; nothing renders while the scene is off screen */
  let target = 0,
    cur = 0,
    seen = true,
    raf = 0,
    dirty = true;
  const read = () => {
    if (still.matches) {
      target = 1;
      return;
    }
    const r = section.getBoundingClientRect();
    target = Math.max(0, Math.min(1, -r.top / Math.max(1, r.height - innerHeight)));
  };
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.fov = w < 700 ? 52 : 38;
    cam.updateProjectionMatrix();
    fit();
    dirty = true;
    kick();
  }
  function loop() {
    raf = 0;
    const d = target - cur;
    cur = Math.abs(d) < 0.0005 ? target : cur + d * 0.08;
    if (still.matches) {
      draw(0.72);
      open.style.setProperty("--o1", 1);
      open.style.visibility = "";
      end.style.setProperty("--o2", 0);
      sbWrap.style.removeProperty("--ob");
      sbWrap.style.visibility = "";
      veil.style.setProperty("--ov", 0);
      shade.style.setProperty("--os", 1);
    } else draw(cur);
    dirty = false;
    if (cur !== target && seen) kick();
  }
  function kick() {
    if (!raf && seen) raf = requestAnimationFrame(loop);
  }
  new IntersectionObserver((es) => {
    seen = es[0].isIntersecting;
    if (seen) kick();
  }).observe(section);
  addEventListener(
    "scroll",
    () => {
      read();
      kick();
    },
    { passive: true },
  );
  addEventListener("resize", resize);
  addEventListener("cil:season", () => {
    dirty = true;
    read();
    cur = still.matches ? 1 : cur;
    kick();
  });
  still.addEventListener?.("change", () => {
    root.classList.toggle("gl", !still.matches);
    read();
    cur = target;
    resize();
  });
  /* "See the season" plays the scene through to the board instead of jumping past it */
  document.querySelectorAll('a[href="#board"]').forEach((a) =>
    a.addEventListener("click", (e) => {
      if (still.matches || !root.classList.contains("gl")) return;
      e.preventDefault();
      scrollTo({
        top: scrollY + section.getBoundingClientRect().top + section.offsetHeight - innerHeight,
        behavior: "smooth",
      });
    }),
  );
  read();
  if (still.matches) cur = target;
  resize();
}
