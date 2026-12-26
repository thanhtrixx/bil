import * as THREE from 'three';
import { getTileTransform, TILE_SURFACE_Y } from '../boardLayout';

export interface HaloInstanceData {
  pos: THREE.Vector3;
  baseScale: number;
  phase: number;
}

export interface LandmarkAnimRig {
  halos: THREE.Object3D[];
  haloMesh?: THREE.InstancedMesh;
  haloItems?: HaloInstanceData[];
  flames: THREE.Mesh[];
  spinners: THREE.Object3D[];
}

export interface LandmarkMaterials {
  brass: THREE.MeshStandardMaterial;
  goldBright: THREE.MeshStandardMaterial;
  weatheredStone: THREE.MeshStandardMaterial;
  citadelStone: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  limestone: THREE.MeshStandardMaterial;
  granite: THREE.MeshStandardMaterial;
  marble: THREE.MeshStandardMaterial;
  creamStucco: THREE.MeshStandardMaterial;
  imperialYellow: THREE.MeshStandardMaterial;
  pinkChurch: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  lacquerRed: THREE.MeshStandardMaterial;
  tokyoRed: THREE.MeshStandardMaterial;
  pearlPink: THREE.MeshStandardMaterial;
  redRoof: THREE.MeshStandardMaterial;
  yellowRoof: THREE.MeshStandardMaterial;
  greenRoof: THREE.MeshStandardMaterial;
  slateRoof: THREE.MeshStandardMaterial;
  waterTeal: THREE.MeshStandardMaterial;
  waterEmerald: THREE.MeshStandardMaterial;
  moss: THREE.MeshStandardMaterial;
  pine: THREE.MeshStandardMaterial;
  sand: THREE.MeshStandardMaterial;
  blueGlass: THREE.MeshStandardMaterial;
  silverGlass: THREE.MeshStandardMaterial;
  ironBronze: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  operaSail: THREE.MeshStandardMaterial;
  operaGlass: THREE.MeshStandardMaterial;
  verdigris: THREE.MeshStandardMaterial;
  sunflowerYellow: THREE.MeshStandardMaterial;
  artichokeGreen: THREE.MeshStandardMaterial;
  clockFace: THREE.MeshBasicMaterial;
  warmGlow: THREE.MeshBasicMaterial;
  redGlow: THREE.MeshBasicMaterial;
  cyanGlow: THREE.MeshBasicMaterial;
  batchBrick: THREE.MeshStandardMaterial;
  batchRoof: THREE.MeshStandardMaterial;
  batchGlass: THREE.MeshStandardMaterial;
  batchWeathered: THREE.MeshStandardMaterial;
  batchMatte: THREE.MeshStandardMaterial;
  batchMetal: THREE.MeshStandardMaterial;
  batchGlow: THREE.MeshBasicMaterial;
  batchSpinner: THREE.MeshStandardMaterial;
  batchHalo: THREE.MeshBasicMaterial;
  haloGeo: THREE.PlaneGeometry;
  textures: THREE.Texture[];
}

const LANDMARK_WORLD_SCALE = 0.245;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  return [c, g];
}

function toSrgbTex(c: HTMLCanvasElement, rx = 1, ry = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (rx > 1 || ry > 1) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
  }
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeWeatheredStoneTex(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(128, 128);
  g.fillStyle = '#7b7a72';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 450; i++) {
    const r = (i * 37) % 100;
    g.fillStyle =
      r < 28 ? 'rgba(42,74,20,0.28)' : r < 65 ? 'rgba(38,40,36,0.2)' : 'rgba(214,210,200,0.16)';
    g.fillRect((i * 73) % 128, (i * 139) % 128, 3, 3);
  }
  return toSrgbTex(c, 2, 2);
}

function makeGrayscaleRoofTileTex(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(128, 128);
  g.fillStyle = '#c8c8c8';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(25,18,12,0.45)';
  g.lineWidth = 1.5;
  for (let y = 0; y < 128; y += 12) {
    const ox = (y / 12) % 2 === 0 ? 0 : 8;
    for (let x = 0; x < 128; x += 16) {
      g.fillStyle = '#f5f5f5';
      g.beginPath();
      g.arc(x + ox, y + 7, 7, 0, Math.PI, false);
      g.fill();
      g.stroke();
    }
  }
  return toSrgbTex(c, 2, 2);
}

function makeGlassFacadeTex(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(128, 256);
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#f1f5f9');
  grad.addColorStop(0.55, '#94a3b8');
  grad.addColorStop(1, '#334155');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 256);
  for (let row = 0; row < 32; row++) {
    for (let col = 0; col < 8; col++) {
      const lit = (row * 11 + col * 7) % 6 === 0 || row < 3;
      g.fillStyle = lit ? 'rgba(254,240,138,0.92)' : 'rgba(224,242,254,0.28)';
      g.fillRect(col * 16 + 2, row * 8 + 1.5, 11, 5);
    }
  }
  return toSrgbTex(c, 1, 1);
}

function makeGrayscaleBrickTex(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(128, 128);
  g.fillStyle = '#e8e8e8';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(30,26,22,0.42)';
  g.lineWidth = 1.5;
  for (let y = 0; y < 128; y += 16) {
    const ox = (y / 16) % 2 === 0 ? 0 : 16;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(128, y);
    g.stroke();
    for (let x = ox; x < 128; x += 32) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y + 16);
      g.stroke();
    }
  }
  return toSrgbTex(c, 2, 2);
}

function makeClockFaceTex(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(64, 64);
  g.fillStyle = '#fef3c7';
  g.beginPath();
  g.arc(32, 32, 30, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#92400e';
  g.lineWidth = 3;
  g.stroke();
  g.strokeStyle = '#1c1917';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(32, 32);
  g.lineTo(32, 12);
  g.moveTo(32, 32);
  g.lineTo(47, 32);
  g.stroke();
  return toSrgbTex(c, 1, 1);
}

function makeWhiteRadialTex(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,0.78)');
  grad.addColorStop(0.42, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createLandmarkMaterials(): LandmarkMaterials {
  const weatheredTex = makeWeatheredStoneTex();
  const roofTex = makeGrayscaleRoofTileTex();
  const glassTex = makeGlassFacadeTex();
  const brickTex = makeGrayscaleBrickTex();
  const clockFaceTex = makeClockFaceTex();
  const whiteRadialTex = makeWhiteRadialTex();

  return {
    brass: new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.22, metalness: 0.88 }),
    goldBright: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.24,
      metalness: 0.82,
    }),
    weatheredStone: new THREE.MeshStandardMaterial({
      map: weatheredTex,
      roughness: 0.88,
      metalness: 0.04,
    }),
    citadelStone: new THREE.MeshStandardMaterial({
      map: brickTex,
      color: 0x625d58,
      roughness: 0.85,
      metalness: 0.05,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      map: brickTex,
      color: 0xb45332,
      roughness: 0.8,
      metalness: 0.04,
    }),
    limestone: new THREE.MeshStandardMaterial({
      map: brickTex,
      color: 0xdec28d,
      roughness: 0.82,
      metalness: 0.04,
    }),
    granite: new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.68, metalness: 0.05 }),
    marble: new THREE.MeshStandardMaterial({ color: 0xf5f2eb, roughness: 0.34, metalness: 0.08 }),
    creamStucco: new THREE.MeshStandardMaterial({
      color: 0xe6d6b0,
      roughness: 0.72,
      metalness: 0.04,
    }),
    imperialYellow: new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.56,
      metalness: 0.08,
    }),
    pinkChurch: new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      roughness: 0.55,
      metalness: 0.04,
    }),
    darkWood: new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.65, metalness: 0.05 }),
    lacquerRed: new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      roughness: 0.42,
      metalness: 0.08,
    }),
    tokyoRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.22 }),
    pearlPink: new THREE.MeshStandardMaterial({
      color: 0xec4899,
      roughness: 0.22,
      metalness: 0.48,
    }),
    redRoof: new THREE.MeshStandardMaterial({
      map: roofTex,
      color: 0xc22828,
      roughness: 0.52,
      metalness: 0.06,
    }),
    yellowRoof: new THREE.MeshStandardMaterial({
      map: roofTex,
      color: 0xeab308,
      roughness: 0.38,
      metalness: 0.14,
    }),
    greenRoof: new THREE.MeshStandardMaterial({
      map: roofTex,
      color: 0x16803c,
      roughness: 0.44,
      metalness: 0.1,
    }),
    slateRoof: new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.58,
      metalness: 0.12,
    }),
    waterTeal: new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      roughness: 0.14,
      metalness: 0.28,
    }),
    waterEmerald: new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.16,
      metalness: 0.24,
    }),
    moss: new THREE.MeshStandardMaterial({ color: 0x264314, roughness: 0.92, metalness: 0.02 }),
    pine: new THREE.MeshStandardMaterial({ color: 0x0f3f21, roughness: 0.86, metalness: 0.02 }),
    sand: new THREE.MeshStandardMaterial({ color: 0xd9b37c, roughness: 0.92 }),
    blueGlass: new THREE.MeshStandardMaterial({
      map: glassTex,
      color: 0x4ba8f0,
      emissive: new THREE.Color(0x38bdf8),
      emissiveMap: glassTex,
      emissiveIntensity: 0.28,
      roughness: 0.12,
      metalness: 0.38,
    }),
    silverGlass: new THREE.MeshStandardMaterial({
      map: glassTex,
      color: 0xb8cde0,
      emissive: new THREE.Color(0x93c5fd),
      emissiveMap: glassTex,
      emissiveIntensity: 0.24,
      roughness: 0.14,
      metalness: 0.52,
    }),
    ironBronze: new THREE.MeshStandardMaterial({
      color: 0x6d5640,
      roughness: 0.36,
      metalness: 0.78,
    }),
    steel: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.78 }),
    operaSail: new THREE.MeshStandardMaterial({
      color: 0xf8f5ee,
      roughness: 0.26,
      metalness: 0.12,
      side: THREE.DoubleSide,
    }),
    operaGlass: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.12,
      metalness: 0.65,
    }),
    verdigris: new THREE.MeshStandardMaterial({
      color: 0x5ca493,
      roughness: 0.48,
      metalness: 0.36,
    }),
    sunflowerYellow: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.3,
      metalness: 0.18,
    }),
    artichokeGreen: new THREE.MeshStandardMaterial({
      color: 0x10b981,
      roughness: 0.22,
      metalness: 0.32,
    }),
    clockFace: new THREE.MeshBasicMaterial({ map: clockFaceTex }),
    warmGlow: new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    redGlow: new THREE.MeshBasicMaterial({ color: 0xff6b4a }),
    cyanGlow: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    batchBrick: new THREE.MeshStandardMaterial({
      map: brickTex,
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.04,
    }),
    batchRoof: new THREE.MeshStandardMaterial({
      map: roofTex,
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.1,
    }),
    batchGlass: new THREE.MeshStandardMaterial({
      map: glassTex,
      emissive: new THREE.Color(0x1d4ed8),
      emissiveIntensity: 0.24,
      vertexColors: true,
      roughness: 0.13,
      metalness: 0.45,
    }),
    batchWeathered: new THREE.MeshStandardMaterial({
      map: weatheredTex,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
    }),
    batchMatte: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.64,
      metalness: 0.07,
    }),
    batchMetal: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.25,
      metalness: 0.68,
    }),
    batchGlow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    batchSpinner: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.45,
    }),
    batchHalo: new THREE.MeshBasicMaterial({
      map: whiteRadialTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    haloGeo: new THREE.PlaneGeometry(1, 1),
    textures: [weatheredTex, roofTex, glassTex, brickTex, clockFaceTex, whiteRadialTex],
  };
}

export function disposeLandmarkGeometries(
  root: THREE.Group,
  sharedHaloGeo: THREE.BufferGeometry,
): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry && obj.geometry !== sharedHaloGeo) {
      obj.geometry.dispose();
    }
  });
}

export function disposeLandmarkMaterials(mats: LandmarkMaterials): void {
  for (const val of Object.values(mats)) {
    if (val instanceof THREE.Material) val.dispose();
  }
  mats.haloGeo.dispose();
  for (const tex of mats.textures) tex.dispose();
}

export function addHalo(
  parent: THREE.Object3D,
  _mats: LandmarkMaterials,
  anim: LandmarkAnimRig,
  pos: [number, number, number],
  size: number,
  kind: 'gold' | 'red' | 'cyan' = 'gold',
): void {
  const anchor = new THREE.Object3D();
  anchor.position.set(pos[0], pos[1], pos[2]);
  anchor.scale.set(size, size, 1);
  anchor.userData.haloKind = kind;
  anchor.userData.baseScale = size;
  parent.add(anchor);
  anim.halos.push(anchor);
}

export function box(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  pos: [number, number, number],
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.castShadow = true;
  return m;
}

export function addPlinth(parent: THREE.Group, mats: LandmarkMaterials, w = 2.5, d = 1.9): number {
  const h = 0.14;
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.citadelStone);
  base.position.y = h / 2;
  base.castShadow = true;
  base.receiveShadow = true;
  parent.add(base);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.032, d + 0.04), mats.brass);
  trim.position.y = h + 0.015;
  parent.add(trim);

  const top = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.035, d - 0.08), mats.granite);
  top.position.y = h + 0.038;
  top.receiveShadow = true;
  parent.add(top);
  return h + 0.055;
}

export function addPine(
  parent: THREE.Object3D,
  mats: LandmarkMaterials,
  pos: [number, number, number],
  sc = 1,
): void {
  const tg = new THREE.Group();
  tg.position.set(pos[0], pos[1], pos[2]);
  tg.scale.setScalar(sc);
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.14, 6), mats.darkWood);
  tr.position.y = 0.07;
  tg.add(tr);
  [0.16, 0.25, 0.33].forEach((cy, idx) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.1 - idx * 0.022, 0.15, 7), mats.pine);
    c.position.y = cy;
    c.castShadow = true;
    tg.add(c);
  });
  parent.add(tg);
}

export function addCurvedRoof(
  parent: THREE.Object3D,
  length: number,
  span: number,
  height: number,
  pos: [number, number, number],
  rotY: number,
  mat: THREE.Material,
): void {
  const rs = new THREE.Shape();
  rs.moveTo(-span / 2, 0);
  rs.quadraticCurveTo(-span * 0.15, height * 0.42, 0, height);
  rs.quadraticCurveTo(span * 0.15, height * 0.42, span / 2, 0);
  rs.lineTo(span / 2 - 0.05, -0.045);
  rs.quadraticCurveTo(0, height * 0.68, -span / 2 + 0.05, -0.045);
  rs.closePath();
  const geo = new THREE.ExtrudeGeometry(rs, {
    depth: length,
    curveSegments: 4,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.014,
    bevelThickness: 0.014,
  });
  geo.center();
  const m = new THREE.Mesh(geo, mat);
  m.rotation.y = rotY;
  m.position.set(pos[0], pos[1], pos[2]);
  m.castShadow = true;
  parent.add(m);
}

export function buildRibbonAlongCurve(
  curve: THREE.CatmullRomCurve3,
  width: number,
  thickness: number,
  yOffset: number,
  mat: THREE.Material,
  segs = 24,
): THREE.Mesh {
  const pos: number[] = [];
  const idx: number[] = [];
  const hw = width / 2;
  const hh = thickness / 2;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const nl = Math.hypot(tan.z, -tan.x) || 1;
    const rx = (tan.z / nl) * hw;
    const rz = (-tan.x / nl) * hw;
    const cy = p.y + yOffset;
    pos.push(
      p.x - rx,
      cy + hh,
      p.z - rz,
      p.x + rx,
      cy + hh,
      p.z + rz,
      p.x + rx,
      cy - hh,
      p.z + rz,
      p.x - rx,
      cy - hh,
      p.z - rz,
    );
    if (i < segs) {
      const a = i * 4;
      const b = (i + 1) * 4;
      idx.push(
        a,
        b,
        b + 1,
        a,
        b + 1,
        a + 1,
        a + 1,
        b + 1,
        b + 2,
        a + 1,
        b + 2,
        a + 2,
        a + 2,
        b + 2,
        b + 3,
        a + 2,
        b + 3,
        a + 3,
        a + 3,
        b + 3,
        b,
        a + 3,
        b,
        a,
      );
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function addLatticeTowerLegs(
  parent: THREE.Group,
  y0: number,
  baseSpread: number,
  height: number,
  radius: number,
  mat: THREE.Material,
): void {
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of corners) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const sp = baseSpread * (1 - t) ** 1.82 + 0.05;
      pts.push(new THREE.Vector3(sx * sp, y0 + t * height, sz * sp));
    }
    const leg = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, radius, 5, false),
      mat,
    );
    leg.castShadow = true;
    parent.add(leg);
  }
}

export function mountLandmarkOnTile(
  root: THREE.Group,
  tileIndex: number,
  model: THREE.Group,
  scale = LANDMARK_WORLD_SCALE,
): void {
  const t = getTileTransform(tileIndex);
  const cos = Math.cos(t.rotationY);
  const sin = Math.sin(t.rotationY);
  const lz = 0.96;
  const wx = t.position[0] + lz * sin;
  const wz = t.position[2] + lz * cos;
  model.position.set(wx, TILE_SURFACE_Y - 0.02, wz);
  model.rotation.y = t.rotationY;
  model.scale.setScalar(scale);
  root.add(model);
}
