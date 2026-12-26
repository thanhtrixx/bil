import * as THREE from 'three';
import {
  addCurvedRoof,
  addHalo,
  addLatticeTowerLegs,
  addPlinth,
  box,
  type LandmarkAnimRig,
  type LandmarkMaterials,
  mountLandmarkOnTile,
} from './landmarkMaterialsGen2';

type M = LandmarkMaterials;
type A = LandmarkAnimRig;

function buildCairo(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.7, 2.0);
  g.add(box(2.54, 0.08, 1.84, m.sand, [0, y0 + 0.04, 0]));
  const pyrs: [number, number, number, number, boolean][] = [
    [-0.42, -0.28, 0.86, 1.22, false],
    [0.56, -0.14, 0.7, 1.04, true],
    [-0.62, 0.52, 0.44, 0.62, false],
  ];
  for (const [x, z, r, h, hasCap] of pyrs) {
    const p = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4), m.limestone);
    p.position.set(x, y0 + 0.08 + h / 2, z);
    p.rotation.y = Math.PI / 4;
    g.add(p);
    if (hasCap) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(r * 0.26, h * 0.26, 4), m.marble);
      c.position.set(x, y0 + 0.08 + h * 0.875, z);
      c.rotation.y = Math.PI / 4;
      g.add(c);
    }
  }
  const spx = new THREE.Group();
  spx.position.set(0.56, y0 + 0.08, 0.58);
  spx.rotation.y = -0.35;
  spx.add(box(0.46, 0.16, 0.18, m.limestone, [0, 0.08, 0]));
  const hd = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 4), m.limestone);
  hd.position.set(0.16, 0.24, 0);
  hd.rotation.y = Math.PI / 4;
  spx.add(hd);
  g.add(spx);
  return g;
}

function buildAthens(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.6, 1.9);
  for (let s = 0; s < 3; s++) {
    g.add(box(2.15 - s * 0.12, 0.06, 1.38 - s * 0.1, m.marble, [0, y0 + 0.03 + s * 0.06, 0]));
  }
  const by = y0 + 0.18;
  g.add(box(1.42, 0.62, 0.68, m.creamStucco, [0, by + 0.31, 0]));
  for (let i = 0; i < 8; i++) {
    const x = -0.88 + i * (1.76 / 7);
    for (const z of [-0.5, 0.5]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.72, 8), m.marble);
      c.position.set(x, by + 0.36, z);
      g.add(c);
    }
  }
  g.add(box(1.94, 0.12, 1.16, m.marble, [0, by + 0.78, 0]));
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-0.58, 0);
  pedShape.lineTo(0, 0.28);
  pedShape.lineTo(0.58, 0);
  pedShape.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 1.94 });
  pedGeo.center();
  const roof = new THREE.Mesh(pedGeo, m.marble);
  roof.rotation.y = Math.PI / 2;
  roof.position.y = by + 0.96;
  g.add(roof);
  return g;
}

function buildLisbon(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.4, 2.1);
  g.add(box(2.24, 0.06, 1.94, m.waterTeal, [0, y0 + 0.03, 0]));
  g.add(box(1.24, 0.44, 1.16, m.limestone, [0, y0 + 0.26, 0.16]));
  g.add(box(0.74, 1.24, 0.68, m.limestone, [0, y0 + 0.86, -0.18]));
  const turrets: [number, number, number][] = [
    [-0.62, 0.72, 0.48],
    [0.62, 0.72, 0.48],
    [-0.38, -0.52, 1.48],
    [0.38, -0.52, 1.48],
  ];
  for (const [tx, tz, ty] of turrets) {
    const tur = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.26, 8), m.limestone);
    tur.position.set(tx, y0 + ty, tz);
    const dm = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), m.creamStucco);
    dm.position.set(tx, y0 + ty + 0.13, tz);
    g.add(tur, dm);
  }
  return g;
}

function buildPrague(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.4, 1.9);
  g.add(box(1.45, 0.88, 0.94, m.creamStucco, [0, y0 + 0.44, 0]));
  const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 14), m.clockFace);
  clock.rotation.x = Math.PI / 2;
  clock.position.set(0, y0 + 0.54, 0.48);
  g.add(clock);
  for (const tx of [-0.46, 0.46]) {
    g.add(box(0.4, 1.15, 0.4, m.creamStucco, [tx, y0 + 0.95, 0]));
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.88, 4), m.slateRoof);
    sp.position.set(tx, y0 + 1.94, 0);
    sp.rotation.y = Math.PI / 4;
    g.add(sp);
  }
  return g;
}

function buildVienna(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.75, 1.95);
  g.add(box(2.58, 0.04, 0.78, m.moss, [0, y0 + 0.02, 0.5]));
  g.add(box(2.4, 0.62, 0.68, m.imperialYellow, [0, y0 + 0.31, -0.25]));
  g.add(box(0.92, 0.78, 0.78, m.imperialYellow, [0, y0 + 0.39, -0.22]));
  g.add(box(2.46, 0.16, 0.72, m.slateRoof, [0, y0 + 0.7, -0.25]));
  const cRoof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.32, 4), m.verdigris);
  cRoof.scale.set(1.1, 1, 0.72);
  cRoof.rotation.y = Math.PI / 4;
  cRoof.position.set(0, y0 + 0.94, -0.22);
  g.add(cRoof);
  return g;
}

function buildSeoul(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.2, 2.1);
  const hill = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.42, 10), m.moss);
  hill.position.y = y0 + 0.21;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.56, 12), m.marble);
  shaft.position.y = y0 + 1.24;
  const pod1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.16, 0.24, 14), m.blueGlass);
  pod1.position.y = y0 + 1.98;
  const pod2 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.18, 14), m.tokyoRed);
  pod2.position.y = y0 + 2.18;
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.06, 0.72, 8), m.steel);
  ant.position.y = y0 + 2.62;
  g.add(hill, shaft, pod1, pod2, ant);
  addHalo(g, m, anim, [0, y0 + 2.1, 0], 0.5, 'cyan');
  return g;
}

function addOperaCluster(
  g: THREE.Group,
  m: M,
  cx: number,
  y0: number,
  cz: number,
  sc: number,
  yaw: number,
): void {
  const cg = new THREE.Group();
  cg.position.set(cx, y0 + 0.24, cz);
  cg.rotation.y = yaw;
  cg.scale.setScalar(sc);
  const specs: [number, number, number, number][] = [
    [-0.34, 0.62, 0.42, 0.18],
    [-0.02, 0.92, 0.52, 0.1],
    [0.34, 0.72, 0.44, -0.12],
    [0.58, 0.46, 0.32, -0.24],
  ];
  for (const [x, h, r, tilt] of specs) {
    const sh = new THREE.Mesh(
      new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 0.92, 0, Math.PI * 0.58),
      m.operaSail,
    );
    sh.scale.set(0.76, h / r, 0.88);
    sh.position.set(x, 0.02, 0);
    sh.rotation.z = tilt;
    const mt = new THREE.Mesh(new THREE.CircleGeometry(r * 0.62, 10, 0, Math.PI), m.operaGlass);
    mt.position.set(x + 0.08, 0.02, 0);
    mt.rotation.y = Math.PI / 2;
    cg.add(sh, mt);
  }
  g.add(cg);
}

function buildSydney(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.85, 2.0);
  g.add(box(2.68, 0.06, 1.84, m.waterTeal, [0, y0 + 0.03, 0]));
  g.add(box(2.24, 0.2, 1.36, m.granite, [0.05, y0 + 0.14, 0]));
  addOperaCluster(g, m, 0.02, y0, -0.28, 1.06, 0.05);
  addOperaCluster(g, m, 0.18, y0, 0.34, 0.86, -0.08);
  addOperaCluster(g, m, -0.78, y0, 0.32, 0.54, 0.22);
  return g;
}

function buildToronto(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.2, 2.1);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.44, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    m.marble,
  );
  dome.position.set(-0.42, y0 + 0.04, 0.25);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 2.15, 6), m.granite);
  shaft.position.set(0.18, y0 + 1.08, -0.05);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.2, 16), m.marble);
  pod.position.set(0.18, y0 + 1.98, -0.05);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.07, 16), m.cyanGlow);
  glass.position.set(0.18, y0 + 1.99, -0.05);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.05, 0.88, 8), m.steel);
  spire.position.set(0.18, y0 + 2.66, -0.05);
  g.add(dome, shaft, pod, glass, spire);
  addHalo(g, m, anim, [0.18, y0 + 3.1, -0.05], 0.42, 'red');
  return g;
}

function buildAmsterdam(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.7, 1.95);
  g.add(box(2.54, 0.06, 0.62, m.waterTeal, [0, y0 + 0.03, 0.55]));
  const mats = [m.terracotta, m.slateRoof, m.lacquerRed, m.imperialYellow];
  mats.forEach((mat, i) => {
    const x = -0.92 + i * 0.44;
    const h = 0.88 + (i % 2) * 0.16;
    g.add(box(0.4, h, 0.62, mat, [x, y0 + h / 2, -0.22]));
    g.add(box(0.24, h * 0.62, 0.64, m.warmGlow, [x, y0 + h * 0.52, -0.22]));
  });
  const mill = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 0.92, 10), m.terracotta);
  mill.position.set(0.84, y0 + 0.46, -0.18);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.24, 10), m.darkWood);
  cap.position.set(0.84, y0 + 1.04, -0.18);
  const blades = new THREE.Group();
  blades.position.set(0.84, y0 + 0.88, 0.02);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const bl = box(0.08, 0.56, 0.015, m.marble, [Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0]);
    bl.rotation.z = a + Math.PI / 2;
    blades.add(bl);
  }
  anim.spinners.push(blades);
  g.add(mill, cap, blades);
  return g;
}

function buildRome(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.6, 2.1);
  const arena = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.06, 20), m.sand);
  arena.scale.set(1.22, 1, 0.92);
  arena.position.y = y0 + 0.03;
  g.add(arena);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const tiers = a > 0.2 && a < Math.PI - 0.2 ? 2 : 3;
    for (let t = 0; t < tiers; t++) {
      const pier = box(0.12, 0.24, 0.14, m.limestone, [
        Math.cos(a) * 0.96,
        y0 + 0.12 + t * 0.26,
        Math.sin(a) * 0.74,
      ]);
      pier.rotation.y = -a;
      g.add(pier);
    }
  }
  return g;
}

function buildMadrid(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.65, 1.85);
  g.add(box(2.14, 0.96, 0.56, m.creamStucco, [0, y0 + 0.54, 0]));
  for (const gx of [-0.78, -0.38, 0, 0.38, 0.78]) {
    g.add(box(0.2, 0.52, 0.6, m.darkWood, [gx, y0 + 0.32, 0]));
  }
  const ped = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.32, 3), m.marble);
  ped.scale.set(1.2, 1, 0.3);
  ped.rotation.y = Math.PI / 2;
  ped.position.set(0, y0 + 1.18, 0);
  g.add(ped);
  return g;
}

function buildBerlin(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.7, 1.9);
  for (let i = 0; i < 6; i++) {
    const x = -0.95 + i * 0.38;
    for (const z of [-0.22, 0.22]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.96, 8), m.limestone);
      col.position.set(x, y0 + 0.54, z);
      g.add(col);
    }
  }
  g.add(box(2.26, 0.26, 0.72, m.limestone, [0, y0 + 1.15, 0]));
  g.add(box(1.12, 0.24, 0.62, m.limestone, [0, y0 + 1.4, 0]));
  g.add(box(0.36, 0.22, 0.26, m.goldBright, [0, y0 + 1.64, 0]));
  return g;
}

function buildSingapore(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.85, 1.9);
  g.add(box(2.68, 0.06, 0.62, m.waterTeal, [0, y0 + 0.03, 0.56]));
  for (const tx of [-0.76, 0, 0.76]) {
    const legA = box(0.36, 1.68, 0.2, m.blueGlass, [tx, y0 + 0.86, -0.26]);
    legA.rotation.x = 0.12;
    const legB = box(0.36, 1.68, 0.2, m.blueGlass, [tx, y0 + 0.86, -0.02]);
    legB.rotation.x = -0.12;
    g.add(legA, legB);
  }
  const boatShape = new THREE.Shape();
  boatShape.moveTo(-1.18, -0.22);
  boatShape.lineTo(1.12, -0.22);
  boatShape.quadraticCurveTo(1.52, 0, 1.12, 0.22);
  boatShape.lineTo(-1.18, 0.22);
  boatShape.quadraticCurveTo(-1.35, 0, -1.18, -0.22);
  const boatGeo = new THREE.ExtrudeGeometry(boatShape, {
    depth: 0.14,
    curveSegments: 4,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.02,
    bevelThickness: 0.02,
  });
  boatGeo.rotateX(Math.PI / 2);
  const deck = new THREE.Mesh(boatGeo, m.marble);
  deck.position.set(0.08, y0 + 1.82, -0.14);
  g.add(deck, box(1.65, 0.03, 0.18, m.cyanGlow, [0.05, y0 + 1.84, -0.14]));
  return g;
}

function buildZurich(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.4, 1.95);
  g.add(box(1.18, 0.78, 1.24, m.limestone, [0, y0 + 0.39, -0.15]));
  addCurvedRoof(g, 1.3, 1.26, 0.36, [0, y0 + 0.96, -0.15], 0, m.redRoof);
  for (const tx of [-0.42, 0.42]) {
    g.add(box(0.42, 1.48, 0.42, m.limestone, [tx, y0 + 0.74, 0.42]));
    const oct = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.34, 8), m.creamStucco);
    oct.position.set(tx, y0 + 1.64, 0.42);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      m.verdigris,
    );
    dome.position.set(tx, y0 + 1.8, 0.42);
    g.add(oct, dome);
  }
  return g;
}

function buildParis(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.3, 2.2);
  g.add(box(2.14, 0.04, 2.04, m.moss, [0, y0 + 0.02, 0]));
  addLatticeTowerLegs(g, y0 + 0.12, 0.68, 2.52, 0.038, m.ironBronze);
  g.add(box(0.94, 0.1, 0.94, m.ironBronze, [0, y0 + 0.78, 0]));
  g.add(box(0.54, 0.09, 0.54, m.ironBronze, [0, y0 + 1.48, 0]));
  g.add(box(0.22, 0.12, 0.22, m.ironBronze, [0, y0 + 2.64, 0]));
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.026, 0.48, 8), m.brass);
  sp.position.y = y0 + 2.94;
  g.add(sp);
  addHalo(g, m, anim, [0, y0 + 3.18, 0], 0.5, 'gold');
  return g;
}

function buildLondon(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.3, 2.0);
  g.add(box(1.75, 0.64, 0.78, m.limestone, [-0.22, y0 + 0.32, -0.15]));
  g.add(box(0.56, 1.72, 0.56, m.limestone, [0.42, y0 + 0.86, 0.08]));
  g.add(box(0.64, 0.54, 0.64, m.creamStucco, [0.42, y0 + 1.98, 0.08]));
  const dialFront = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 14), m.clockFace);
  dialFront.rotation.x = Math.PI / 2;
  dialFront.position.set(0.42, y0 + 1.98, 0.41);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.84, 4), m.slateRoof);
  spire.position.set(0.42, y0 + 2.66, 0.08);
  spire.rotation.y = Math.PI / 4;
  g.add(dialFront, spire);
  addHalo(g, m, anim, [0.42, y0 + 3.12, 0.08], 0.42, 'gold');
  return g;
}

function buildMilan(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.5, 2.1);
  g.add(box(1.42, 0.74, 1.6, m.marble, [0, y0 + 0.37, 0]));
  for (let i = 0; i < 5; i++) {
    const colH = 0.82 + (2 - Math.abs(i - 2)) * 0.22;
    g.add(box(0.26, colH, 0.14, m.marble, [(i - 2) * 0.27, y0 + colH / 2, 0.8]));
    const pin = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.32, 4), m.marble);
    pin.position.set((i - 2) * 0.27, y0 + colH + 0.16, 0.8);
    g.add(pin);
  }
  const mainSpire = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.92, 8), m.marble);
  mainSpire.position.set(0, y0 + 1.2, 0.05);
  const madonnina = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), m.goldBright);
  madonnina.position.set(0, y0 + 1.68, 0.05);
  g.add(mainSpire, madonnina);
  addHalo(g, m, anim, [0, y0 + 1.68, 0.05], 0.4, 'gold');
  return g;
}

function buildDubai(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.3, 2.2);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 2.55, 6), m.silverGlass);
  core.position.y = y0 + 1.28;
  g.add(core);
  for (let w = 0; w < 3; w++) {
    const ang = (w / 3) * Math.PI * 2;
    for (let tier = 0; tier < 4; tier++) {
      const h = 2.1 - tier * 0.4 - w * 0.12;
      const dist = 0.14 + tier * 0.1;
      const lobe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, h, 8), m.silverGlass);
      lobe.position.set(Math.cos(ang) * dist, y0 + h / 2, Math.sin(ang) * dist);
      g.add(lobe);
    }
  }
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.05, 0.85, 8), m.steel);
  sp.position.y = y0 + 2.94;
  g.add(sp);
  addHalo(g, m, anim, [0, y0 + 3.36, 0], 0.48, 'cyan');
  return g;
}

function buildHongKong(m: M): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.2, 2.1);
  const quads: [number, number, number][] = [
    [-0.22, -0.22, 2.35],
    [0.22, -0.22, 1.78],
    [-0.22, 0.22, 1.32],
    [0.22, 0.22, 0.86],
  ];
  for (const [qx, qz, qh] of quads) {
    g.add(box(0.42, qh, 0.42, m.silverGlass, [qx, y0 + qh / 2, qz]));
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.38, 4), m.blueGlass);
    cap.position.set(qx, y0 + qh + 0.18, qz);
    cap.rotation.y = Math.PI / 4;
    g.add(cap);
  }
  for (const mx of [-0.08, 0.08]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.62, 6), m.marble);
    mast.position.set(-0.22 + mx, y0 + 2.72, -0.22);
    g.add(mast);
  }
  return g;
}

function buildShanghai(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.2, 2.1);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.56, 8), m.marble);
    col.position.set(Math.cos(a) * 0.16, y0 + 1.24, Math.sin(a) * 0.16);
    g.add(col);
  }
  const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), m.pearlPink);
  s1.position.y = y0 + 0.78;
  const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), m.pearlPink);
  s2.position.y = y0 + 1.98;
  const s3 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), m.pearlPink);
  s3.position.y = y0 + 2.52;
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.035, 0.65, 8), m.marble);
  sp.position.y = y0 + 2.86;
  g.add(s1, s2, s3, sp);
  addHalo(g, m, anim, [0, y0 + 1.98, 0], 0.56, 'red');
  return g;
}

function buildTokyo(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.3, 2.2);
  addLatticeTowerLegs(g, y0 + 0.08, 0.62, 2.48, 0.034, m.tokyoRed);
  g.add(box(0.68, 0.14, 0.68, m.marble, [0, y0 + 0.92, 0]));
  g.add(box(0.36, 0.14, 0.36, m.tokyoRed, [0, y0 + 1.48, 0]));
  g.add(box(0.28, 0.14, 0.28, m.marble, [0, y0 + 1.95, 0]));
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.036, 0.64, 8), m.marble);
  ant.position.y = y0 + 2.84;
  g.add(ant, box(0.64, 0.055, 0.07, m.tokyoRed, [0, y0 + 0.42, 0.78]));
  addHalo(g, m, anim, [0, y0 + 3.16, 0], 0.44, 'red');
  return g;
}

function buildNewYork(m: M, anim: A): THREE.Group {
  const g = new THREE.Group();
  const y0 = addPlinth(g, m, 2.3, 2.2);
  g.add(box(2.14, 0.05, 2.04, m.waterTeal, [0, y0 + 0.025, 0]));
  const ss = new THREE.Shape();
  for (let i = 0; i < 22; i++) {
    const r = i % 2 === 0 ? 0.78 : 0.56;
    const a = (i / 22) * Math.PI * 2;
    if (i === 0) ss.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ss.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ss.closePath();
  const sGeo = new THREE.ExtrudeGeometry(ss, {
    depth: 0.2,
    curveSegments: 4,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.015,
    bevelThickness: 0.015,
  });
  sGeo.rotateX(-Math.PI / 2);
  const fort = new THREE.Mesh(sGeo, m.citadelStone);
  fort.position.y = y0 + 0.05;
  g.add(
    fort,
    box(0.74, 0.26, 0.74, m.granite, [0, y0 + 0.38, 0]),
    box(0.58, 0.56, 0.58, m.granite, [0, y0 + 0.78, 0]),
  );

  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 1.02, 12), m.verdigris);
  robe.position.y = y0 + 1.59;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), m.verdigris);
  head.position.y = y0 + 2.2;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.54, 8), m.verdigris);
  arm.position.set(0.18, y0 + 2.32, 0.02);
  arm.rotation.z = -0.16;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.15, 8), m.warmGlow);
  flame.position.set(0.22, y0 + 2.74, 0.02);
  anim.flames.push(flame);
  g.add(robe, head, arm, flame);
  addHalo(g, m, anim, [0.22, y0 + 2.74, 0.02], 0.48, 'gold');
  return g;
}

export function buildWorldLandmarksGen2(mats: M, anim: A): THREE.Group {
  const root = new THREE.Group();
  const entries: [number, THREE.Group][] = [
    [1, buildCairo(mats)],
    [3, buildAthens(mats)],
    [6, buildLisbon(mats)],
    [8, buildPrague(mats)],
    [9, buildVienna(mats)],
    [11, buildSeoul(mats, anim)],
    [13, buildSydney(mats)],
    [14, buildToronto(mats, anim)],
    [16, buildAmsterdam(mats, anim)],
    [18, buildRome(mats)],
    [19, buildMadrid(mats)],
    [21, buildBerlin(mats)],
    [23, buildSingapore(mats)],
    [24, buildZurich(mats)],
    [26, buildParis(mats, anim)],
    [27, buildLondon(mats, anim)],
    [29, buildMilan(mats, anim)],
    [31, buildDubai(mats, anim)],
    [32, buildHongKong(mats)],
    [34, buildShanghai(mats, anim)],
    [37, buildTokyo(mats, anim)],
    [39, buildNewYork(mats, anim)],
  ];
  for (const [tileIndex, model] of entries) {
    mountLandmarkOnTile(root, tileIndex, model);
  }
  return root;
}
