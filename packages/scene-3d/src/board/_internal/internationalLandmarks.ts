import { addLandmark, addPortShipLandmark, BRASS, type LandmarkBuckets } from './landmarkHelpers';

function buildIntlLowerHalf(b: LandmarkBuckets): void {
  // 1: Cairo — Twin Giza Pyramids + gilded capstone
  addLandmark(
    1,
    [
      {
        kind: 'cone',
        args: [0.22, 0.3, 4],
        pos: [-0.09, 0.17, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#d97706',
      },
      {
        kind: 'cone',
        args: [0.14, 0.2, 4],
        pos: [0.17, 0.12, 0.02],
        rot: [0, Math.PI / 4, 0],
        color: '#f59e0b',
      },
    ],
    [
      {
        kind: 'cone',
        args: [0.055, 0.075, 4],
        pos: [-0.09, 0.3, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#fde047',
      },
    ],
    b,
  );

  // 3: Athens — 6-column Parthenon Temple
  addLandmark(
    3,
    [
      { kind: 'box', args: [0.54, 0.045, 0.26], pos: [0, 0.04, 0], color: '#e2e8f0' },
      { kind: 'cylinder', args: [0.026, 0.03, 0.2, 8], pos: [-0.2, 0.16, 0.08], color: '#f8fafc' },
      { kind: 'cylinder', args: [0.026, 0.03, 0.2, 8], pos: [-0.07, 0.16, 0.08], color: '#f8fafc' },
      { kind: 'cylinder', args: [0.026, 0.03, 0.2, 8], pos: [0.07, 0.16, 0.08], color: '#f8fafc' },
      { kind: 'cylinder', args: [0.026, 0.03, 0.2, 8], pos: [0.2, 0.16, 0.08], color: '#f8fafc' },
      { kind: 'cylinder', args: [0.026, 0.03, 0.2, 8], pos: [-0.2, 0.16, -0.08], color: '#f8fafc' },
      { kind: 'cylinder', args: [0.026, 0.03, 0.2, 8], pos: [0.2, 0.16, -0.08], color: '#f8fafc' },
      { kind: 'box', args: [0.54, 0.045, 0.24], pos: [0, 0.28, 0], color: '#f1f5f9' },
      {
        kind: 'cone',
        args: [0.3, 0.11, 4],
        pos: [0, 0.35, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#e2e8f0',
      },
    ],
    [{ kind: 'box', args: [0.56, 0.018, 0.26], pos: [0, 0.258, 0], color: BRASS }],
    b,
  );

  // 6: Lisbon — Belem Limestone Tower + Classic Yellow Tram 28
  addLandmark(
    6,
    [
      { kind: 'box', args: [0.22, 0.28, 0.2], pos: [-0.14, 0.16, 0], color: '#f5efe0' },
      { kind: 'box', args: [0.24, 0.04, 0.22], pos: [-0.14, 0.31, 0], color: '#d6d3d1' },
      { kind: 'box', args: [0.24, 0.14, 0.13], pos: [0.16, 0.1, 0.02], color: '#facc15' },
      { kind: 'box', args: [0.22, 0.04, 0.12], pos: [0.16, 0.18, 0.02], color: '#f8fafc' },
    ],
    [{ kind: 'sphere', args: [0.032, 8, 6], pos: [-0.14, 0.35, 0], color: BRASS }],
    b,
  );

  // 8: Prague — Astronomical Clock Tower with steep Gothic spire & glowing dial
  addLandmark(
    8,
    [
      { kind: 'box', args: [0.22, 0.32, 0.2], pos: [0, 0.18, 0], color: '#d6d3d1' },
      {
        kind: 'cone',
        args: [0.16, 0.26, 4],
        pos: [0, 0.46, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#1e293b',
      },
      { kind: 'cone', args: [0.04, 0.1, 4], pos: [-0.1, 0.38, 0.08], color: '#334155' },
      { kind: 'cone', args: [0.04, 0.1, 4], pos: [0.1, 0.38, 0.08], color: '#334155' },
    ],
    [{ kind: 'torus', args: [0.055, 0.012, 6, 12], pos: [0, 0.24, 0.105], color: BRASS }],
    b,
    [
      {
        kind: 'cylinder',
        args: [0.045, 0.045, 0.015, 12],
        pos: [0, 0.24, 0.105],
        rot: [Math.PI / 2, 0, 0],
        color: '#fde047',
      },
    ],
  );

  // 9: Vienna — Baroque Opera House with verdigris-copper dome
  addLandmark(
    9,
    [
      { kind: 'box', args: [0.54, 0.19, 0.24], pos: [0, 0.115, 0], color: '#f5efe0' },
      { kind: 'box', args: [0.28, 0.1, 0.2], pos: [0, 0.25, 0], color: '#e7e5e4' },
      { kind: 'sphere', args: [0.14, 12, 10], pos: [0, 0.32, 0], color: '#0d9488' },
    ],
    [{ kind: 'cone', args: [0.04, 0.1, 8], pos: [0, 0.48, 0], color: BRASS }],
    b,
    [{ kind: 'box', args: [0.42, 0.035, 0.25], pos: [0, 0.11, 0], color: '#fde68a' }],
  );

  // 11: Seoul — N Seoul Tower with glowing observation ring
  addLandmark(
    11,
    [
      { kind: 'cylinder', args: [0.18, 0.24, 0.07, 10], pos: [0, 0.05, 0], color: '#15803d' },
      { kind: 'cylinder', args: [0.036, 0.052, 0.44, 10], pos: [0, 0.29, 0], color: '#e2e8f0' },
      { kind: 'cylinder', args: [0.12, 0.095, 0.11, 12], pos: [0, 0.46, 0], color: '#f8fafc' },
      { kind: 'cylinder', args: [0.012, 0.022, 0.22, 8], pos: [0, 0.62, 0], color: '#dc2626' },
    ],
    [
      {
        kind: 'torus',
        args: [0.115, 0.014, 6, 14],
        pos: [0, 0.42, 0],
        rot: [Math.PI / 2, 0, 0],
        color: BRASS,
      },
    ],
    b,
    [{ kind: 'cylinder', args: [0.124, 0.124, 0.032, 12], pos: [0, 0.46, 0], color: '#38bdf8' }],
  );

  // 13: Sydney — 3-sail Sydney Opera House
  addLandmark(
    13,
    [
      { kind: 'box', args: [0.6, 0.05, 0.26], pos: [0, 0.045, 0], color: '#cbd5e1' },
      {
        kind: 'cone',
        args: [0.14, 0.34, 6],
        pos: [-0.16, 0.22, 0],
        rot: [0, 0, -0.34],
        color: '#f8fafc',
      },
      {
        kind: 'cone',
        args: [0.16, 0.39, 6],
        pos: [0.02, 0.25, 0],
        rot: [0, 0, -0.28],
        color: '#ffffff',
      },
      {
        kind: 'cone',
        args: [0.12, 0.28, 6],
        pos: [0.18, 0.19, 0],
        rot: [0, 0, -0.3],
        color: '#f1f5f9',
      },
    ],
    [{ kind: 'box', args: [0.62, 0.015, 0.27], pos: [0, 0.072, 0], color: BRASS }],
    b,
  );

  // 14: Toronto — CN Tower with SkyPod & glowing beacon
  addLandmark(
    14,
    [
      { kind: 'cylinder', args: [0.038, 0.088, 0.56, 10], pos: [0, 0.3, 0], color: '#cbd5e1' },
      { kind: 'cylinder', args: [0.125, 0.115, 0.085, 14], pos: [0, 0.46, 0], color: '#f8fafc' },
      { kind: 'cylinder', args: [0.01, 0.02, 0.24, 8], pos: [0, 0.68, 0], color: '#f1f5f9' },
    ],
    [
      {
        kind: 'torus',
        args: [0.12, 0.014, 6, 14],
        pos: [0, 0.44, 0],
        rot: [Math.PI / 2, 0, 0],
        color: BRASS,
      },
    ],
    b,
    [{ kind: 'sphere', args: [0.024, 8, 6], pos: [0, 0.8, 0], color: '#fb7185' }],
  );

  // 16: Amsterdam — Dutch Windmill + Canal Gable House
  addLandmark(
    16,
    [
      { kind: 'cylinder', args: [0.08, 0.14, 0.34, 10], pos: [-0.1, 0.19, 0], color: '#b45309' },
      { kind: 'cone', args: [0.095, 0.1, 10], pos: [-0.1, 0.4, 0], color: '#451a03' },
      {
        kind: 'box',
        args: [0.36, 0.028, 0.016],
        pos: [-0.1, 0.34, 0.1],
        rot: [0, 0, 0.4],
        color: '#f8fafc',
      },
      {
        kind: 'box',
        args: [0.028, 0.36, 0.016],
        pos: [-0.1, 0.34, 0.1],
        rot: [0, 0, 0.4],
        color: '#f8fafc',
      },
      { kind: 'box', args: [0.16, 0.22, 0.16], pos: [0.17, 0.13, 0], color: '#991b1b' },
      {
        kind: 'cone',
        args: [0.11, 0.09, 4],
        pos: [0.17, 0.28, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#1e293b',
      },
    ],
    [{ kind: 'sphere', args: [0.028, 8, 6], pos: [-0.1, 0.34, 0.11], color: BRASS }],
    b,
  );

  // 18: Rome — Tiered Travertine Colosseum
  addLandmark(
    18,
    [
      { kind: 'cylinder', args: [0.24, 0.26, 0.16, 16], pos: [0, 0.1, 0], color: '#e5d3b3' },
      { kind: 'cylinder', args: [0.21, 0.23, 0.12, 16], pos: [0, 0.24, 0], color: '#d4b886' },
      { kind: 'cylinder', args: [0.16, 0.16, 0.31, 14], pos: [0, 0.16, 0], color: '#78716c' },
    ],
    [
      {
        kind: 'torus',
        args: [0.225, 0.012, 6, 18],
        pos: [0, 0.19, 0],
        rot: [Math.PI / 2, 0, 0],
        color: BRASS,
      },
    ],
    b,
    [
      {
        kind: 'torus',
        args: [0.19, 0.018, 6, 14],
        pos: [0, 0.11, 0],
        rot: [Math.PI / 2, 0, 0],
        color: '#fde68a',
      },
    ],
  );

  // 19: Madrid — Puerta de Alcala Granite Triumphal Arch
  addLandmark(
    19,
    [
      { kind: 'box', args: [0.58, 0.26, 0.16], pos: [0, 0.15, 0], color: '#e7e5e4' },
      { kind: 'box', args: [0.1, 0.17, 0.18], pos: [0, 0.1, 0], color: '#292524' },
      { kind: 'box', args: [0.075, 0.14, 0.18], pos: [-0.17, 0.09, 0], color: '#292524' },
      { kind: 'box', args: [0.075, 0.14, 0.18], pos: [0.17, 0.09, 0], color: '#292524' },
      {
        kind: 'cone',
        args: [0.18, 0.11, 4],
        pos: [0, 0.33, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#d6d3d1',
      },
    ],
    [{ kind: 'box', args: [0.6, 0.024, 0.18], pos: [0, 0.28, 0], color: BRASS }],
    b,
  );
}

function buildIntlUpperHalf(b: LandmarkBuckets): void {
  // 21: Berlin — Brandenburg Gate with 6 columns & golden Quadriga
  addLandmark(
    21,
    [
      { kind: 'box', args: [0.56, 0.04, 0.22], pos: [0, 0.04, 0], color: '#d6d3d1' },
      { kind: 'cylinder', args: [0.025, 0.028, 0.26, 8], pos: [-0.22, 0.19, 0], color: '#f5efe0' },
      { kind: 'cylinder', args: [0.025, 0.028, 0.26, 8], pos: [-0.11, 0.19, 0], color: '#f5efe0' },
      { kind: 'cylinder', args: [0.025, 0.028, 0.26, 8], pos: [0, 0.19, 0], color: '#f5efe0' },
      { kind: 'cylinder', args: [0.025, 0.028, 0.26, 8], pos: [0.11, 0.19, 0], color: '#f5efe0' },
      { kind: 'cylinder', args: [0.025, 0.028, 0.26, 8], pos: [0.22, 0.19, 0], color: '#f5efe0' },
      { kind: 'box', args: [0.56, 0.09, 0.2], pos: [0, 0.36, 0], color: '#e7e5e4' },
    ],
    [{ kind: 'box', args: [0.18, 0.1, 0.1], pos: [0, 0.45, 0], color: BRASS }],
    b,
  );

  // 23: Singapore — Marina Bay Sands 3 towers + curved SkyPark boat
  addLandmark(
    23,
    [
      { kind: 'box', args: [0.1, 0.4, 0.14], pos: [-0.19, 0.22, 0], color: '#cbd5e1' },
      { kind: 'box', args: [0.1, 0.4, 0.14], pos: [0, 0.22, 0], color: '#cbd5e1' },
      { kind: 'box', args: [0.1, 0.4, 0.14], pos: [0.19, 0.22, 0], color: '#cbd5e1' },
    ],
    [{ kind: 'box', args: [0.64, 0.055, 0.17], pos: [0, 0.45, 0], color: BRASS }],
    b,
    [{ kind: 'box', args: [0.58, 0.022, 0.18], pos: [0, 0.485, 0], color: '#38bdf8' }],
  );

  // 24: Zurich — Grossmunster Twin Towers + Snow-Capped Alps Peak
  addLandmark(
    24,
    [
      { kind: 'cone', args: [0.2, 0.38, 6], pos: [-0.14, 0.21, -0.04], color: '#64748b' },
      { kind: 'cone', args: [0.08, 0.15, 6], pos: [-0.14, 0.33, -0.04], color: '#f8fafc' },
      { kind: 'box', args: [0.11, 0.32, 0.11], pos: [0.08, 0.18, 0.03], color: '#e7e5e4' },
      { kind: 'box', args: [0.11, 0.32, 0.11], pos: [0.22, 0.18, 0.03], color: '#e7e5e4' },
      { kind: 'sphere', args: [0.06, 8, 6], pos: [0.08, 0.36, 0.03], color: '#b91c1c' },
      { kind: 'sphere', args: [0.06, 8, 6], pos: [0.22, 0.36, 0.03], color: '#b91c1c' },
    ],
    [{ kind: 'box', args: [0.26, 0.14, 0.12], pos: [0.15, 0.09, 0.03], color: '#d6d3d1' }],
    b,
  );

  // 26: Paris — 4-legged Eiffel Tower + glowing golden beacon
  addLandmark(
    26,
    [
      {
        kind: 'box',
        args: [0.055, 0.26, 0.055],
        pos: [-0.1, 0.13, 0.08],
        rot: [0.18, 0, -0.22],
        color: '#78716c',
      },
      {
        kind: 'box',
        args: [0.055, 0.26, 0.055],
        pos: [0.1, 0.13, 0.08],
        rot: [0.18, 0, 0.22],
        color: '#78716c',
      },
      {
        kind: 'box',
        args: [0.055, 0.26, 0.055],
        pos: [-0.1, 0.13, -0.08],
        rot: [-0.18, 0, -0.22],
        color: '#78716c',
      },
      {
        kind: 'box',
        args: [0.055, 0.26, 0.055],
        pos: [0.1, 0.13, -0.08],
        rot: [-0.18, 0, 0.22],
        color: '#78716c',
      },
      { kind: 'box', args: [0.24, 0.032, 0.2], pos: [0, 0.23, 0], color: '#57534e' },
      {
        kind: 'cylinder',
        args: [0.032, 0.085, 0.38, 4],
        pos: [0, 0.43, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#78716c',
      },
      { kind: 'box', args: [0.14, 0.028, 0.14], pos: [0, 0.43, 0], color: '#57534e' },
    ],
    [{ kind: 'cylinder', args: [0.008, 0.018, 0.22, 8], pos: [0, 0.72, 0], color: BRASS }],
    b,
    [{ kind: 'sphere', args: [0.026, 8, 6], pos: [0, 0.84, 0], color: '#fef08a' }],
  );

  // 27: London — Big Ben Elizabeth Tower + glowing clock dial
  addLandmark(
    27,
    [
      { kind: 'box', args: [0.2, 0.48, 0.2], pos: [0, 0.26, 0], color: '#d4b886' },
      {
        kind: 'cone',
        args: [0.15, 0.22, 4],
        pos: [0, 0.61, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#334155',
      },
    ],
    [{ kind: 'box', args: [0.23, 0.026, 0.23], pos: [0, 0.5, 0], color: BRASS }],
    b,
    [{ kind: 'box', args: [0.12, 0.12, 0.215], pos: [0, 0.42, 0], color: '#fef08a' }],
  );

  // 29: Milan — Duomo di Milano White Marble Gothic Cathedral with 5 spires
  addLandmark(
    29,
    [
      { kind: 'box', args: [0.54, 0.22, 0.22], pos: [0, 0.13, 0], color: '#f8fafc' },
      {
        kind: 'cone',
        args: [0.2, 0.16, 4],
        pos: [0, 0.31, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#f1f5f9',
      },
      { kind: 'cone', args: [0.036, 0.24, 6], pos: [0, 0.48, 0], color: '#ffffff' },
      { kind: 'cone', args: [0.028, 0.18, 6], pos: [-0.14, 0.34, 0.04], color: '#f8fafc' },
      { kind: 'cone', args: [0.028, 0.18, 6], pos: [0.14, 0.34, 0.04], color: '#f8fafc' },
      { kind: 'cone', args: [0.024, 0.14, 6], pos: [-0.24, 0.3, 0.04], color: '#e2e8f0' },
      { kind: 'cone', args: [0.024, 0.14, 6], pos: [0.24, 0.3, 0.04], color: '#e2e8f0' },
    ],
    [{ kind: 'sphere', args: [0.022, 8, 6], pos: [0, 0.61, 0], color: BRASS }],
    b,
    [{ kind: 'box', args: [0.28, 0.045, 0.23], pos: [0, 0.11, 0], color: '#fde68a' }],
  );

  // 31: Dubai — Burj Khalifa Multi-Tier Supertall
  addLandmark(
    31,
    [{ kind: 'cylinder', args: [0.17, 0.2, 0.05, 10], pos: [0, 0.04, 0], color: '#cbd5e1' }],
    [
      { kind: 'cylinder', args: [0.12, 0.15, 0.24, 6], pos: [0, 0.18, 0], color: '#94a3b8' },
      { kind: 'cylinder', args: [0.082, 0.11, 0.24, 6], pos: [0, 0.42, 0], color: '#cbd5e1' },
      { kind: 'cylinder', args: [0.042, 0.072, 0.22, 6], pos: [0, 0.64, 0], color: '#e2e8f0' },
      { kind: 'cylinder', args: [0.008, 0.018, 0.22, 8], pos: [0, 0.85, 0], color: BRASS },
    ],
    b,
    [{ kind: 'sphere', args: [0.024, 8, 6], pos: [0, 0.96, 0], color: '#fef08a' }],
  );

  // 32: Hong Kong — Bank of China Tower (diagonal glass prisms + twin spires)
  addLandmark(
    32,
    [{ kind: 'box', args: [0.3, 0.05, 0.22], pos: [0, 0.04, 0], color: '#334155' }],
    [
      { kind: 'box', args: [0.13, 0.62, 0.13], pos: [-0.05, 0.36, 0], color: '#1e3a8a' },
      { kind: 'box', args: [0.13, 0.46, 0.13], pos: [0.07, 0.28, 0], color: '#2563eb' },
      {
        kind: 'cone',
        args: [0.11, 0.16, 4],
        pos: [-0.05, 0.72, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#60a5fa',
      },
      { kind: 'cylinder', args: [0.008, 0.012, 0.2, 6], pos: [-0.08, 0.84, 0], color: '#e2e8f0' },
      { kind: 'cylinder', args: [0.008, 0.012, 0.2, 6], pos: [-0.02, 0.84, 0], color: '#e2e8f0' },
    ],
    b,
    [{ kind: 'box', args: [0.14, 0.02, 0.14], pos: [-0.05, 0.52, 0], color: '#bae6fd' }],
  );

  // 34: Shanghai — Oriental Pearl Tower (tripod legs + twin glowing pink spheres!)
  addLandmark(
    34,
    [
      {
        kind: 'cylinder',
        args: [0.022, 0.032, 0.28, 6],
        pos: [-0.1, 0.14, 0.06],
        rot: [0.18, 0, -0.35],
        color: '#cbd5e1',
      },
      {
        kind: 'cylinder',
        args: [0.022, 0.032, 0.28, 6],
        pos: [0.1, 0.14, 0.06],
        rot: [0.18, 0, 0.35],
        color: '#cbd5e1',
      },
      {
        kind: 'cylinder',
        args: [0.022, 0.032, 0.28, 6],
        pos: [0, 0.14, -0.11],
        rot: [-0.35, 0, 0],
        color: '#cbd5e1',
      },
      { kind: 'cylinder', args: [0.035, 0.042, 0.52, 10], pos: [0, 0.34, 0], color: '#e2e8f0' },
      { kind: 'cylinder', args: [0.008, 0.018, 0.24, 8], pos: [0, 0.72, 0], color: '#f8fafc' },
    ],
    [],
    b,
    [
      { kind: 'sphere', args: [0.105, 12, 10], pos: [0, 0.25, 0], color: '#ec4899' },
      { kind: 'sphere', args: [0.075, 12, 10], pos: [0, 0.54, 0], color: '#f472b6' },
      { kind: 'sphere', args: [0.026, 8, 6], pos: [0, 0.84, 0], color: '#fef08a' },
    ],
  );

  // 37: Tokyo — Crimson Shinto Torii Gate + Glowing Stone Lanterns
  addLandmark(
    37,
    [
      { kind: 'cylinder', args: [0.036, 0.044, 0.44, 10], pos: [-0.18, 0.24, 0], color: '#dc2626' },
      { kind: 'cylinder', args: [0.036, 0.044, 0.44, 10], pos: [0.18, 0.24, 0], color: '#dc2626' },
      { kind: 'box', args: [0.54, 0.055, 0.09], pos: [0, 0.48, 0], color: '#1e293b' },
      { kind: 'box', args: [0.46, 0.042, 0.075], pos: [0, 0.43, 0], color: '#dc2626' },
      { kind: 'box', args: [0.42, 0.032, 0.06], pos: [0, 0.33, 0], color: '#dc2626' },
    ],
    [{ kind: 'box', args: [0.065, 0.075, 0.05], pos: [0, 0.38, 0], color: BRASS }],
    b,
    [
      { kind: 'sphere', args: [0.028, 8, 6], pos: [-0.26, 0.14, 0.06], color: '#fef08a' },
      { kind: 'sphere', args: [0.028, 8, 6], pos: [0.26, 0.14, 0.06], color: '#fef08a' },
    ],
  );

  // 39: New York — Art-Deco Empire State Building + glowing observation deck
  addLandmark(
    39,
    [
      { kind: 'box', args: [0.34, 0.14, 0.24], pos: [0, 0.09, 0], color: '#94a3b8' },
      { kind: 'box', args: [0.22, 0.38, 0.18], pos: [0, 0.35, 0], color: '#cbd5e1' },
      { kind: 'box', args: [0.14, 0.16, 0.13], pos: [0, 0.62, 0], color: '#e2e8f0' },
    ],
    [{ kind: 'cylinder', args: [0.008, 0.024, 0.24, 8], pos: [0, 0.81, 0], color: BRASS }],
    b,
    [
      { kind: 'box', args: [0.15, 0.035, 0.14], pos: [0, 0.66, 0], color: '#fef08a' },
      { kind: 'sphere', args: [0.024, 8, 6], pos: [0, 0.93, 0], color: '#fef08a' },
    ],
  );
}

/** Populate all 22 unique International street landmarks, 4 distinct transit hubs, and 2 utilities. */
export function buildInternationalLandmarks(b: LandmarkBuckets): void {
  buildIntlLowerHalf(b);
  buildIntlUpperHalf(b);

  // 5: Grand Central — Beaux-Arts arched terminal hall + glowing clock
  addLandmark(
    5,
    [
      { kind: 'box', args: [0.58, 0.22, 0.22], pos: [0, 0.13, 0], color: '#e7e5e4' },
      { kind: 'box', args: [0.54, 0.06, 0.2], pos: [0, 0.27, 0], color: '#0f766e' },
    ],
    [{ kind: 'torus', args: [0.048, 0.012, 6, 12], pos: [0, 0.22, 0.115], color: BRASS }],
    b,
    [{ kind: 'sphere', args: [0.032, 8, 6], pos: [0, 0.22, 0.115], color: '#fef08a' }],
  );

  // 15: Changi Airport — Miniature Jetliner + Air Traffic Control Tower
  addLandmark(
    15,
    [
      {
        kind: 'cylinder',
        args: [0.035, 0.05, 0.34, 10],
        pos: [-0.18, 0.19, -0.02],
        color: '#e2e8f0',
      },
      {
        kind: 'cylinder',
        args: [0.09, 0.065, 0.08, 12],
        pos: [-0.18, 0.38, -0.02],
        color: '#f8fafc',
      },
      {
        kind: 'cylinder',
        args: [0.032, 0.032, 0.32, 10],
        pos: [0.1, 0.11, 0.03],
        rot: [0, 0, Math.PI / 2],
        color: '#ffffff',
      },
      { kind: 'box', args: [0.08, 0.012, 0.26], pos: [0.09, 0.11, 0.03], color: '#cbd5e1' },
      { kind: 'box', args: [0.05, 0.075, 0.014], pos: [0.23, 0.15, 0.03], color: '#0284c7' },
    ],
    [
      {
        kind: 'torus',
        args: [0.088, 0.012, 6, 12],
        pos: [-0.18, 0.38, -0.02],
        rot: [Math.PI / 2, 0, 0],
        color: '#38bdf8',
      },
    ],
    b,
    [{ kind: 'sphere', args: [0.024, 8, 6], pos: [-0.18, 0.44, -0.02], color: '#fef08a' }],
  );

  // 25: Eurostar — Sleek High-Speed Bullet Train
  addLandmark(
    25,
    [
      { kind: 'box', args: [0.5, 0.12, 0.15], pos: [0.03, 0.1, 0], color: '#1d4ed8' },
      {
        kind: 'cone',
        args: [0.085, 0.16, 8],
        pos: [-0.24, 0.095, 0],
        rot: [0, 0, Math.PI / 2],
        color: '#facc15',
      },
      { kind: 'box', args: [0.52, 0.03, 0.16], pos: [0.02, 0.16, 0], color: '#f8fafc' },
    ],
    [{ kind: 'box', args: [0.46, 0.022, 0.16], pos: [0.03, 0.11, 0], color: '#facc15' }],
    b,
    [{ kind: 'sphere', args: [0.024, 8, 6], pos: [-0.31, 0.095, 0], color: '#fef08a' }],
  );

  // 35: Port Rotterdam — Container Ship
  addPortShipLandmark(35, '#0f172a', b);

  // Utilities: 12 Solar Grid, 28 Hydro Water Dam
  addLandmark(
    12,
    [{ kind: 'cylinder', args: [0.025, 0.04, 0.14, 8], pos: [0, 0.09, 0], color: '#64748b' }],
    [
      {
        kind: 'box',
        args: [0.46, 0.024, 0.24],
        pos: [0, 0.18, 0],
        rot: [0.35, 0, 0],
        color: '#1d4ed8',
      },
    ],
    b,
    [{ kind: 'sphere', args: [0.048, 10, 8], pos: [0.22, 0.34, -0.04], color: '#fde047' }],
  );
  addLandmark(
    28,
    [
      { kind: 'box', args: [0.56, 0.24, 0.14], pos: [0, 0.14, -0.02], color: '#94a3b8' },
      { kind: 'box', args: [0.38, 0.05, 0.14], pos: [0, 0.04, 0.08], color: '#0284c7' },
    ],
    [{ kind: 'box', args: [0.58, 0.025, 0.16], pos: [0, 0.26, -0.02], color: BRASS }],
    b,
    [{ kind: 'box', args: [0.3, 0.16, 0.04], pos: [0, 0.12, 0.06], color: '#7dd3fc' }],
  );
}
