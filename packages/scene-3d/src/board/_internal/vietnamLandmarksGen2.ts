import * as THREE from 'three';
import {
  addCurvedRoof,
  addHalo,
  addPine,
  addPlinth,
  box,
  buildRibbonAlongCurve,
  type LandmarkAnimRig,
  type LandmarkMaterials,
  mountLandmarkOnTile,
} from './landmarkMaterialsGen2';

type M = LandmarkMaterials;
type A = LandmarkAnimRig;

function buildSapa(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.5, 1.9);
  for (let i = 0; i < 6; i++) {
    const r = 1.06 - i * 0.14;
    const t = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.88, r, 0.14, 14),
      i % 2 === 0 ? m.moss : m.pine,
    );
    t.scale.set(1.05, 1, 0.8);
    t.position.set(-0.08, y0 + 0.07 + i * 0.12, -0.05);
    g.add(t);
  }
  const rock = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.44, 7), m.weatheredStone);
  rock.position.set(-0.08, y0 + 0.94, -0.05);
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.46, 3), m.steel);
  marker.position.set(-0.08, y0 + 1.32, -0.05);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.56, 6), m.brass);
  pole.position.set(0.32, y0 + 1.08, 0.06);
  const flag = box(0.24, 0.15, 0.015, m.tokyoRed, [0.44, y0 + 1.28, 0.06]);
  const cabin = box(0.14, 0.11, 0.1, m.tokyoRed, [0.42, y0 + 0.82, 0.25]);
  g.add(rock, marker, pole, flag, cabin);
  addPine(g, m, [-0.82, y0 + 0.05, 0.48], 0.72);
  addPine(g, m, [0.82, y0 + 0.05, -0.48], 0.8);
  return g;
}

function buildDalat(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.7, 1.9);
  g.add(box(2.54, 0.05, 0.46, m.waterTeal, [0, y0 + 0.025, 0.66]));
  g.add(box(2.52, 0.08, 1.26, m.granite, [0, y0 + 0.04, -0.18]));
  addPine(g, m, [-1.04, y0 + 0.08, -0.62], 0.85);
  addPine(g, m, [1.04, y0 + 0.08, -0.6], 0.82);

  const sun = new THREE.Group();
  sun.position.set(-0.56, y0 + 0.56, -0.08);
  sun.rotation.set(0.42, 0.24, 0);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.25, 14), m.citadelStone);
  core.rotation.x = Math.PI / 2;
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.27, 14), m.warmGlow);
  glow.rotation.x = Math.PI / 2;
  sun.add(core, glow);

  const ps = new THREE.Shape();
  ps.moveTo(0, 0);
  ps.quadraticCurveTo(0.14, 0.25, 0, 0.56);
  ps.quadraticCurveTo(-0.14, 0.25, 0, 0);
  const pGeo = new THREE.ExtrudeGeometry(ps, {
    depth: 0.045,
    curveSegments: 4,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.01,
    bevelThickness: 0.01,
  });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const p = new THREE.Mesh(pGeo, m.sunflowerYellow);
    p.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, -0.02 + (i % 2) * 0.035);
    p.rotation.set(0.22, 0, a - Math.PI / 2);
    sun.add(p);
  }
  g.add(sun);

  const bud = new THREE.Group();
  bud.position.set(0.66, y0 + 0.08, -0.05);
  const bCore = new THREE.Mesh(new THREE.ConeGeometry(0.39, 1.04, 14), m.artichokeGreen);
  bCore.position.y = 0.52;
  bud.add(bCore);
  addHalo(bud, m, anim, [0, 1.04, 0], 0.4, 'gold');
  g.add(bud);
  return g;
}

function buildHoiAn(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.7, 1.85);
  g.add(box(2.54, 0.06, 1.68, m.waterTeal, [0, y0 + 0.03, 0]));
  g.add(box(0.52, 0.24, 1.66, m.citadelStone, [-1.02, y0 + 0.12, 0]));
  g.add(box(0.52, 0.24, 1.66, m.citadelStone, [1.02, y0 + 0.12, 0]));

  const as = new THREE.Shape();
  as.moveTo(-0.82, 0);
  as.lineTo(-0.82, 0.42);
  as.quadraticCurveTo(0, 0.62, 0.82, 0.42);
  as.lineTo(0.82, 0);
  as.lineTo(0.58, 0);
  as.quadraticCurveTo(0, 0.44, -0.58, 0);
  as.closePath();
  const aGeo = new THREE.ExtrudeGeometry(as, {
    depth: 0.72,
    curveSegments: 4,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.015,
    bevelThickness: 0.015,
  });
  aGeo.center();
  const arch = new THREE.Mesh(aGeo, m.granite);
  arch.position.set(0, y0 + 0.34, 0);
  g.add(arch, box(1.76, 0.4, 0.66, m.lacquerRed, [0, y0 + 0.72, 0]));
  g.add(box(0.68, 0.44, 0.42, m.lacquerRed, [0, y0 + 0.74, -0.45]));

  addCurvedRoof(g, 1.98, 0.94, 0.3, [0, y0 + 1.03, 0], Math.PI / 2, m.redRoof);
  addCurvedRoof(g, 0.84, 0.76, 0.24, [0, y0 + 1.24, 0], Math.PI / 2, m.redRoof);
  addCurvedRoof(g, 0.58, 0.76, 0.22, [0, y0 + 1.04, -0.46], 0, m.redRoof);

  for (const lx of [-0.66, -0.22, 0.22, 0.66]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), m.redGlow);
    l.scale.set(0.88, 1.25, 0.88);
    l.position.set(lx, y0 + 0.82, 0.38);
    g.add(l);
    addHalo(g, m, anim, [lx, y0 + 0.82, 0.4], 0.28, 'red');
  }
  return g;
}

function buildHue(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.8, 1.95);
  g.add(box(2.64, 0.04, 0.44, m.waterEmerald, [0, y0 + 0.02, 0.72]));
  g.add(box(0.46, 0.08, 0.52, m.granite, [0, y0 + 0.05, 0.72]));
  g.add(box(2.34, 0.5, 0.66, m.citadelStone, [0, y0 + 0.25, -0.25]));
  g.add(box(0.44, 0.5, 0.7, m.citadelStone, [-0.95, y0 + 0.25, 0.35]));
  g.add(box(0.44, 0.5, 0.7, m.citadelStone, [0.95, y0 + 0.25, 0.35]));

  for (const [gx, aw, ah] of [
    [-0.48, 0.16, 0.26],
    [0, 0.24, 0.34],
    [0.48, 0.16, 0.26],
  ] as const) {
    g.add(box(aw, ah, 0.7, m.darkWood, [gx, y0 + ah / 2, -0.25]));
  }
  const py = y0 + 0.5;
  g.add(box(1.16, 0.34, 0.48, m.lacquerRed, [0, py + 0.17, -0.25]));
  g.add(box(0.9, 0.16, 0.5, m.warmGlow, [0, py + 0.18, -0.25]));
  const r1 = new THREE.Mesh(new THREE.ConeGeometry(0.94, 0.26, 4), m.yellowRoof);
  r1.scale.set(1.05, 1, 0.56);
  r1.rotation.y = Math.PI / 4;
  r1.position.set(0, py + 0.46, -0.25);
  const r2 = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.24, 4), m.yellowRoof);
  r2.scale.set(1.1, 1, 0.6);
  r2.rotation.y = Math.PI / 4;
  r2.position.set(0, py + 0.82, -0.25);
  g.add(r1, box(0.66, 0.22, 0.34, m.lacquerRed, [0, py + 0.62, -0.25]), r2);

  for (const wx of [-0.95, 0.95]) {
    g.add(box(0.36, 0.28, 0.82, m.lacquerRed, [wx, py + 0.14, 0.16]));
    const gr = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.24, 4), m.greenRoof);
    gr.scale.set(0.62, 1, 1.25);
    gr.rotation.y = Math.PI / 4;
    gr.position.set(wx, py + 0.38, 0.16);
    g.add(gr);
  }
  addHalo(g, m, anim, [0, py + 0.96, -0.25], 0.48, 'gold');
  return g;
}

function addCableStay(
  g: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
  mat: THREE.Material,
): void {
  const cab = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.007, start.distanceTo(end), 4),
    mat,
  );
  cab.position.copy(start).add(end).multiplyScalar(0.5);
  cab.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
  g.add(cab);
}

function buildCanTho(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.8, 1.8);
  g.add(box(2.64, 0.06, 1.62, m.waterTeal, [0, y0 + 0.03, 0]));
  g.add(box(2.62, 0.06, 0.44, m.granite, [0, y0 + 0.46, -0.1]));
  for (const px of [-0.72, 0.72]) {
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 1.38, 8), m.marble);
    upper.position.set(px, y0 + 0.76, -0.1);
    g.add(upper, box(0.08, 0.06, 0.44, m.marble, [px, y0 + 0.96, -0.1]));
    for (let k = 1; k <= 4; k++) {
      const top = new THREE.Vector3(px, y0 + 1.0 + k * 0.1, -0.1);
      addCableStay(g, top, new THREE.Vector3(px + 0.14 + k * 0.12, y0 + 0.48, -0.1), m.brass);
      addCableStay(g, top, new THREE.Vector3(px - 0.14 - k * 0.12, y0 + 0.48, -0.1), m.brass);
    }
  }
  for (const [bx, bz, rot] of [
    [-0.55, 0.46, 0.18],
    [0.12, 0.52, -0.22],
    [0.75, 0.44, 0.3],
  ] as const) {
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.4, 8), m.darkWood);
    hull.rotation.set(0, rot, Math.PI / 2);
    hull.position.set(bx, y0 + 0.08, bz);
    g.add(hull);
  }
  return g;
}

function buildNhaTrang(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.4, 1.9);
  g.add(box(2.24, 0.05, 0.62, m.waterTeal, [0, y0 + 0.025, 0.56]));
  g.add(box(2.24, 0.06, 1.12, m.sand, [0, y0 + 0.03, -0.3]));
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.25, 14), m.goldBright);
  core.position.set(0, y0 + 0.85, -0.12);
  g.add(core);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pet = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.12, 6), m.pinkChurch);
    pet.scale.set(1, 1, 0.42);
    pet.position.set(Math.cos(a) * 0.28, y0 + 0.72, -0.12 + Math.sin(a) * 0.28);
    pet.rotation.set(-0.18, -a + Math.PI / 2, 0);
    g.add(pet);
  }
  addHalo(g, m, anim, [0, y0 + 1.65, -0.12], 0.45, 'gold');
  return g;
}

function addChamTower(g: THREE.Group, m: M, x: number, y0: number, sc: number): void {
  const tg = new THREE.Group();
  tg.position.set(x, y0 + 0.06, 0);
  tg.scale.setScalar(sc);
  tg.add(box(0.76, 0.18, 0.76, m.terracotta, [0, 0.09, 0]));
  tg.add(box(0.64, 0.72, 0.64, m.terracotta, [0, 0.54, 0]));
  tg.add(box(0.24, 0.44, 0.7, m.darkWood, [0, 0.42, 0]));
  for (let t = 0; t < 4; t++) {
    const w = 0.62 - t * 0.11;
    tg.add(box(w, 0.16, w, m.terracotta, [0, 0.94 + t * 0.18, 0]));
  }
  const lotus = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 8), m.weatheredStone);
  lotus.position.y = 1.66;
  tg.add(lotus);
  g.add(tg);
}

function buildQuyNhon(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.5, 1.9);
  g.add(box(2.34, 0.06, 1.74, m.moss, [0, y0 + 0.03, 0]));
  addChamTower(g, m, -0.46, y0, 1.04);
  addChamTower(g, m, 0.46, y0, 0.85);
  return g;
}

function buildPhuQuoc(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.8, 1.85);
  g.add(box(2.64, 0.06, 1.68, m.waterTeal, [0, y0 + 0.03, 0]));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), m.redGlow);
  sun.position.set(0, y0 + 0.72, -0.56);
  g.add(sun);
  addHalo(g, m, anim, [0, y0 + 0.72, -0.52], 0.82, 'red');
  for (const side of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 1.24, y0 + 0.18, 0.45),
      new THREE.Vector3(side * 0.72, y0 + 0.48, 0.18),
      new THREE.Vector3(side * 0.25, y0 + 0.76, -0.02),
      new THREE.Vector3(side * 0.06, y0 + 0.82, -0.05),
    ]);
    g.add(buildRibbonAlongCurve(c, 0.16, 0.055, 0, m.marble, 26));
    g.add(buildRibbonAlongCurve(c, 0.19, 0.02, -0.03, m.goldBright, 26));
  }
  return g;
}

function buildHaiPhong(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.6, 1.9);
  g.add(box(2.2, 0.12, 1.4, m.granite, [0, y0 + 0.06, 0]));
  g.add(box(1.96, 0.68, 1.16, m.creamStucco, [0, y0 + 0.46, 0]));
  g.add(box(1.65, 0.22, 1.19, m.warmGlow, [0, y0 + 0.46, 0]));
  g.add(box(2.02, 0.24, 1.22, m.slateRoof, [0, y0 + 0.92, 0]));
  for (let i = -2.5; i <= 2.5; i += 1) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.62, 8), m.marble);
    col.position.set(i * 0.22, y0 + 0.44, 0.64);
    g.add(col);
  }
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    m.verdigris,
  );
  dome.position.set(0, y0 + 1.04, -0.05);
  g.add(dome);
  return g;
}

function buildVinh(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.5, 1.9);
  g.add(box(2.34, 0.05, 1.72, m.moss, [0, y0 + 0.025, 0]));
  g.add(box(2.1, 0.68, 0.68, m.terracotta, [0, y0 + 0.39, 0]));
  g.add(box(0.42, 0.42, 0.72, m.darkWood, [0, y0 + 0.26, 0]));
  g.add(box(0.92, 0.34, 0.52, m.creamStucco, [0, y0 + 0.9, 0]));
  addCurvedRoof(g, 1.12, 0.78, 0.28, [0, y0 + 1.18, 0], Math.PI / 2, m.redRoof);
  return g;
}

function buildBuonMaThuot(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.7, 1.9);
  g.add(box(2.54, 0.06, 1.74, m.moss, [0, y0 + 0.03, 0]));
  const specs: [number, number, number, number][] = [
    [-0.78, 0.15, 0.25, 0.82],
    [-0.22, -0.15, -0.15, 1.05],
    [0.38, 0.12, 0.18, 0.92],
    [0.85, -0.18, -0.28, 0.75],
  ];
  for (const [x, z, rot, sc] of specs) {
    const bg = new THREE.Group();
    bg.position.set(x, y0 + 0.06, z);
    bg.rotation.y = rot;
    bg.scale.setScalar(sc);
    bg.add(box(0.56, 0.36, 0.42, m.granite, [0, 0.18, 0]));
    bg.add(box(0.46, 0.24, 0.44, m.warmGlow, [0, 0.18, 0]));
    addCurvedRoof(bg, 0.76, 0.76, 0.46, [0, 0.56, 0], Math.PI / 2, m.slateRoof);
    g.add(bg);
  }
  return g;
}

function buildDaNang(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.5, 1.9);
  g.add(box(2.34, 0.05, 0.52, m.waterTeal, [0, y0 + 0.025, 0.62]));
  for (let i = 0; i < 10; i++) {
    const r = 0.22 + Math.sin((i / 10) * Math.PI) * 0.14;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r, 0.17, 14), m.blueGlass);
    ring.position.set(-0.48, y0 + 0.16 + i * 0.16, -0.15);
    g.add(ring);
  }
  const wheel = new THREE.Group();
  wheel.position.set(0.58, y0 + 0.96, -0.15);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.028, 8, 24), m.tokyoRed));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.24, 4), m.steel);
    sp.rotation.z = a;
    wheel.add(sp);
  }
  anim.spinners.push(wheel);
  g.add(wheel);
  return g;
}

function buildDragonBridge(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.9, 1.65);
  g.add(box(2.74, 0.06, 1.48, m.waterTeal, [0, y0 + 0.03, 0]));
  g.add(box(2.72, 0.07, 0.56, m.citadelStone, [0, y0 + 0.42, 0]));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    pts.push(
      new THREE.Vector3(
        -1.2 + t * 2.35,
        y0 + 0.44 + Math.abs(Math.sin(t * Math.PI * 3)) * 0.56 + 0.05,
        Math.sin(t * Math.PI * 3) * 0.08,
      ),
    );
  }
  g.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 26, 0.074, 6, false),
      m.goldBright,
    ),
  );
  const head = new THREE.Group();
  head.position.set(1.16, y0 + 0.72, 0);
  head.add(box(0.28, 0.16, 0.18, m.goldBright, [0.06, 0.06, 0]));
  head.add(box(0.22, 0.09, 0.13, m.brass, [0.24, 0.08, 0]));
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 8), m.redGlow);
  flame.rotation.z = -Math.PI / 2;
  flame.position.set(0.5, 0.04, 0);
  head.add(flame);
  anim.flames.push(flame);
  addHalo(head, m, anim, [0.46, 0.04, 0], 0.44, 'red');
  g.add(head);
  return g;
}

function makeCradlingHand(m: M, side: number): THREE.Group {
  const hg = new THREE.Group();
  const arm = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.12, 0.12, -0.58),
        new THREE.Vector3(side * 0.05, 0.38, -0.26),
        new THREE.Vector3(0, 0.6, 0.02),
      ]),
      12,
      0.145,
      8,
      false,
    ),
    m.weatheredStone,
  );
  arm.scale.set(1.15, 0.88, 1);
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), m.weatheredStone);
  palm.scale.set(1.18, 0.62, 1.05);
  palm.position.set(0, 0.62, 0.1);
  palm.rotation.x = 0.18;
  hg.add(arm, palm);

  const fingers: [number, number, number, number][] = [
    [-0.16, 0.34, 0.044, 0.22],
    [-0.055, 0.4, 0.048, 0.26],
    [0.055, 0.39, 0.046, 0.25],
    [0.16, 0.32, 0.04, 0.2],
  ];
  for (const [fx, fl, fr, lift] of fingers) {
    const pts = [
      new THREE.Vector3(fx, 0.58, 0.14),
      new THREE.Vector3(fx * 1.04, 0.6, 0.28 + fl * 0.35),
      new THREE.Vector3(fx * 1.02, 0.65 + lift * 0.55, 0.3 + fl * 0.55),
      new THREE.Vector3(fx * 0.98, 0.72 + lift, 0.26 + fl * 0.42),
    ];
    hg.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, fr, 6, false),
        m.weatheredStone,
      ),
    );
  }
  return hg;
}

function buildBaNa(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.8, 1.9);
  g.add(box(2.62, 0.12, 1.72, m.moss, [0, y0 + 0.06, 0]));
  for (const [mx, mz, r, h] of [
    [-0.95, -0.46, 0.56, 0.52],
    [0.95, -0.44, 0.58, 0.55],
    [0, -0.58, 0.76, 0.64],
  ] as const) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), m.moss);
    hill.position.set(mx, y0 + 0.1 + h / 2, mz);
    g.add(hill);
  }
  const lh = makeCradlingHand(m, -1);
  lh.position.set(-0.46, y0 + 0.06, 0.05);
  lh.rotation.y = -0.22;
  const rh = makeCradlingHand(m, 1);
  rh.position.set(0.46, y0 + 0.06, 0.05);
  rh.rotation.y = 0.22;
  g.add(lh, rh);

  const bc = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.24, y0 + 0.76, -0.36),
    new THREE.Vector3(-0.62, y0 + 0.8, 0.14),
    new THREE.Vector3(0, y0 + 0.82, 0.3),
    new THREE.Vector3(0.62, y0 + 0.8, 0.14),
    new THREE.Vector3(1.24, y0 + 0.76, -0.36),
  ]);
  g.add(buildRibbonAlongCurve(bc, 0.24, 0.055, 0, m.goldBright, 42));
  g.add(buildRibbonAlongCurve(bc, 0.18, 0.014, 0.032, m.darkWood, 42));
  addPine(g, m, [-1.08, y0 + 0.12, -0.52], 0.85);
  addPine(g, m, [1.08, y0 + 0.12, -0.42], 0.78);
  return g;
}

function buildCauGiay(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.5, 1.9);
  g.add(box(2.1, 0.22, 1.4, m.granite, [0, y0 + 0.11, 0]));
  g.add(box(0.76, 2.32, 0.64, m.blueGlass, [-0.35, y0 + 1.38, -0.05]));
  g.add(box(0.68, 0.22, 0.56, m.silverGlass, [-0.35, y0 + 2.65, -0.05]));
  g.add(box(0.42, 1.56, 0.42, m.silverGlass, [0.46, y0 + 1.0, -0.34]));
  g.add(box(0.42, 1.56, 0.42, m.silverGlass, [0.46, y0 + 1.0, 0.34]));
  addHalo(g, m, anim, [-0.35, y0 + 2.8, -0.05], 0.42, 'cyan');
  return g;
}

function buildHoanKiem(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.4, 2.2);
  g.add(box(2.24, 0.06, 2.04, m.waterEmerald, [0, y0 + 0.03, 0]));
  const isle = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.82, 0.22, 16), m.moss);
  isle.position.y = y0 + 0.14;
  g.add(isle);
  const bt = y0 + 0.25;
  g.add(box(0.86, 0.44, 0.66, m.creamStucco, [0, bt + 0.22, 0]));
  g.add(box(0.68, 0.36, 0.52, m.creamStucco, [0, bt + 0.63, 0]));
  g.add(box(0.46, 0.3, 0.36, m.creamStucco, [0, bt + 0.97, 0]));
  g.add(box(0.54, 0.28, 0.69, m.warmGlow, [0, bt + 0.22, 0]));
  const rf = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.26, 4), m.citadelStone);
  rf.position.y = bt + 1.25;
  rf.rotation.y = Math.PI / 4;
  g.add(rf);
  addHalo(g, m, anim, [0, bt + 0.65, 0], 0.55, 'gold');
  return g;
}

function buildHoTay(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.4, 2.1);
  g.add(box(2.24, 0.06, 1.94, m.waterTeal, [0, y0 + 0.03, 0]));
  const isle = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.82, 0.14, 14), m.citadelStone);
  isle.position.y = y0 + 0.11;
  g.add(isle);
  for (let i = 0; i < 11; i++) {
    const r = 0.24 - i * 0.014;
    const y = y0 + 0.24 + i * 0.16;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, 0.13, 6), m.terracotta);
    seg.position.y = y;
    const eave = new THREE.Mesh(new THREE.ConeGeometry(r * 1.28, 0.06, 6), m.redRoof);
    eave.position.y = y + 0.075;
    g.add(seg, eave);
  }
  const sp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 8), m.goldBright);
  sp.position.y = y0 + 2.12;
  g.add(sp);
  addHalo(g, m, anim, [0, y0 + 2.26, 0], 0.4, 'gold');
  return g;
}

function buildQuan3(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.4, 2.1);
  g.add(box(0.96, 0.76, 1.44, m.pinkChurch, [0, y0 + 0.38, -0.15]));
  addCurvedRoof(g, 1.5, 1.04, 0.34, [0, y0 + 0.92, -0.15], 0, m.redRoof);
  g.add(box(0.42, 1.38, 0.42, m.pinkChurch, [0, y0 + 0.69, 0.54]));
  const mainSpire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.86, 8), m.pinkChurch);
  mainSpire.position.set(0, y0 + 1.8, 0.54);
  g.add(mainSpire);
  for (const tx of [-0.44, 0.44]) {
    g.add(box(0.26, 0.96, 0.28, m.pinkChurch, [tx, y0 + 0.48, 0.5]));
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 6), m.marble);
    sp.position.set(tx, y0 + 1.16, 0.5);
    g.add(sp);
  }
  return g;
}

function buildThuDuc(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.8, 1.75);
  g.add(box(2.64, 0.06, 1.58, m.waterTeal, [0, y0 + 0.03, 0]));
  g.add(box(2.62, 0.06, 0.48, m.granite, [0, y0 + 0.42, 0]));
  const pylonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.35, y0 + 0.06, 0),
    new THREE.Vector3(-0.22, y0 + 0.82, 0),
    new THREE.Vector3(0.16, y0 + 1.56, 0),
    new THREE.Vector3(0.42, y0 + 1.98, 0),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(pylonCurve, 20, 0.075, 8, false), m.marble));
  for (let i = 0; i < 7; i++) {
    addCableStay(
      g,
      pylonCurve.getPoint(0.4 + i * 0.09),
      new THREE.Vector3(0.12 + i * 0.17, y0 + 0.44, 0),
      m.goldBright,
    );
  }
  return g;
}

function buildPhuMyHung(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.7, 1.85);
  g.add(box(2.54, 0.06, 1.68, m.waterTeal, [0, y0 + 0.03, 0]));
  const c = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.16, y0 + 0.2, 0.34),
    new THREE.Vector3(-0.5, y0 + 0.5, -0.05),
    new THREE.Vector3(0, y0 + 0.58, -0.15),
    new THREE.Vector3(0.5, y0 + 0.5, -0.05),
    new THREE.Vector3(1.16, y0 + 0.2, 0.34),
  ]);
  g.add(buildRibbonAlongCurve(c, 0.28, 0.05, 0, m.marble, 36));
  addHalo(g, m, anim, [0, y0 + 0.45, 0.02], 0.62, 'cyan');
  return g;
}

function buildThuThiem(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.2, 2.1);
  const totalH = 2.4;
  for (let i = 0; i < 14; i++) {
    const t = i / 14;
    const t2 = (i + 1) / 14;
    const rB = 0.46 * (1 - 0.48 * t ** 1.35) + Math.sin(t * Math.PI) * 0.04;
    const rT = 0.46 * (1 - 0.48 * t2 ** 1.35) + Math.sin(t2 * Math.PI) * 0.04;
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(rT, rB, totalH / 14 + 0.008, 18),
      m.blueGlass,
    );
    ring.scale.set(1.18, 1, 0.72);
    ring.position.y = y0 + 0.14 + (i + 0.5) * (totalH / 14);
    g.add(ring);
  }
  const hy = y0 + 0.14 + totalH * 0.74;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.06, 18), m.granite);
  pad.position.set(0.68, hy, 0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.015, 6, 18), m.cyanGlow);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0.68, hy + 0.032, 0);
  g.add(pad, rim);
  addHalo(g, m, anim, [0.68, hy + 0.08, 0], 0.42, 'cyan');
  return g;
}

function buildNguyenHue(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.2, 2.1);
  g.add(box(1.62, 0.22, 1.52, m.granite, [0, y0 + 0.11, 0]));
  const hm = [
    [0.52, 0.78, 1.12, 0.88, 0.48],
    [0.86, 1.42, 1.88, 1.52, 0.94],
    [1.22, 1.98, 2.65, 2.12, 1.32],
    [0.92, 1.58, 2.08, 1.66, 0.84],
    [0.46, 0.82, 1.18, 0.76, 0.42],
  ];
  const cell = 0.22;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const h = hm[r]![c]!;
      const x = (c - 2) * cell;
      const z = (r - 2) * cell;
      g.add(box(cell - 0.012, h, cell - 0.012, m.blueGlass, [x, y0 + 0.22 + h / 2, z]));
      g.add(box(cell, 0.022, cell, m.brass, [x, y0 + 0.22 + h + 0.01, z]));
    }
  }
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.042, 0.72, 8), m.brass);
  sp.position.y = y0 + 3.22;
  g.add(sp);
  addHalo(g, m, anim, [0, y0 + 3.58, 0], 0.48, 'gold');
  return g;
}

export function buildVietnamLandmarksGen2(mats: M, anim: A): THREE.Group {
  const root = new THREE.Group();
  const entries: [number, THREE.Group][] = [
    [1, buildSapa(mats)],
    [3, buildDalat(mats, anim)],
    [6, buildHoiAn(mats, anim)],
    [8, buildHue(mats, anim)],
    [9, buildCanTho(mats)],
    [11, buildNhaTrang(mats, anim)],
    [13, buildQuyNhon(mats)],
    [14, buildPhuQuoc(mats, anim)],
    [16, buildHaiPhong(mats)],
    [18, buildVinh(mats)],
    [19, buildBuonMaThuot(mats)],
    [21, buildDaNang(mats, anim)],
    [23, buildDragonBridge(mats, anim)],
    [24, buildBaNa(mats)],
    [26, buildCauGiay(mats, anim)],
    [27, buildHoanKiem(mats, anim)],
    [29, buildHoTay(mats, anim)],
    [31, buildQuan3(mats)],
    [32, buildThuDuc(mats)],
    [34, buildPhuMyHung(mats, anim)],
    [37, buildThuThiem(mats, anim)],
    [39, buildNguyenHue(mats, anim)],
  ];
  for (const [tileIndex, model] of entries) {
    mountLandmarkOnTile(root, tileIndex, model);
  }
  return root;
}
