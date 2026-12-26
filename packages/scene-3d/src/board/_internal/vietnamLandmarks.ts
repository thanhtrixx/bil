import {
  addLandmark,
  addPortShipLandmark,
  addTrainLandmark,
  BRASS,
  type LandmarkBuckets,
} from './landmarkHelpers';

function buildVietnamLowerHalf(b: LandmarkBuckets): void {
  // 1: Sa Pa — Fansipan mountain ridge + terraced green slopes + pine
  addLandmark(
    1,
    [
      { kind: 'box', args: [0.58, 0.04, 0.26], pos: [0, 0.03, 0], color: '#4d7c0f' },
      { kind: 'box', args: [0.46, 0.04, 0.21], pos: [-0.04, 0.07, 0], color: '#65a30d' },
      { kind: 'cone', args: [0.18, 0.38, 6], pos: [-0.08, 0.27, -0.02], color: '#57534e' },
      { kind: 'cone', args: [0.11, 0.24, 6], pos: [0.13, 0.2, 0.03], color: '#78716c' },
      { kind: 'cone', args: [0.06, 0.12, 6], pos: [-0.08, 0.42, -0.02], color: '#f1f5f9' },
      { kind: 'cone', args: [0.07, 0.15, 7], pos: [0.23, 0.14, 0.04], color: '#15803d' },
    ],
    [{ kind: 'octahedron', args: [0.026, 0], pos: [-0.08, 0.49, -0.02], color: BRASS }],
    b,
  );

  // 3: Da Lat — Lam Vien Square iconic green glass Artichoke Bud + golden sunflower accent
  addLandmark(
    3,
    [
      { kind: 'cylinder', args: [0.18, 0.21, 0.04, 10], pos: [-0.04, 0.04, 0], color: '#e2e8f0' },
      { kind: 'cone', args: [0.12, 0.18, 6], pos: [0.22, 0.14, 0.02], color: '#eab308' },
      { kind: 'cylinder', args: [0.022, 0.03, 0.08, 6], pos: [0.22, 0.05, 0.02], color: '#78350f' },
    ],
    [
      { kind: 'sphere', args: [0.15, 8, 8], pos: [-0.04, 0.17, 0], color: '#10b981' },
      { kind: 'cone', args: [0.12, 0.22, 8], pos: [-0.04, 0.31, 0], color: '#34d399' },
      {
        kind: 'torus',
        args: [0.14, 0.014, 6, 12],
        pos: [-0.04, 0.18, 0],
        rot: [Math.PI / 2, 0, 0],
        color: BRASS,
      },
    ],
    b,
    [{ kind: 'sphere', args: [0.045, 8, 6], pos: [-0.04, 0.24, 0], color: '#fef08a' }],
  );

  // 6: Hoi An — Chua Cau Japanese Covered Bridge with glowing red lanterns
  addLandmark(
    6,
    [
      { kind: 'box', args: [0.6, 0.02, 0.24], pos: [0, 0.02, 0], color: '#0284c7' },
      { kind: 'box', args: [0.14, 0.15, 0.2], pos: [-0.21, 0.1, 0], color: '#d6d3d1' },
      { kind: 'box', args: [0.14, 0.15, 0.2], pos: [0.21, 0.1, 0], color: '#d6d3d1' },
      { kind: 'box', args: [0.54, 0.06, 0.18], pos: [0, 0.18, 0], color: '#7c2d12' },
      { kind: 'box', args: [0.46, 0.12, 0.15], pos: [0, 0.26, 0], color: '#f5efe0' },
      { kind: 'box', args: [0.56, 0.06, 0.22], pos: [0, 0.34, 0], color: '#b91c1c' },
      { kind: 'box', args: [0.32, 0.07, 0.17], pos: [0, 0.4, 0], color: '#991b1b' },
    ],
    [{ kind: 'box', args: [0.36, 0.02, 0.04], pos: [0, 0.44, 0], color: BRASS }],
    b,
    [
      { kind: 'sphere', args: [0.026, 8, 6], pos: [-0.18, 0.28, 0.095], color: '#ff6b4a' },
      { kind: 'sphere', args: [0.026, 8, 6], pos: [0, 0.28, 0.095], color: '#fbbf24' },
      { kind: 'sphere', args: [0.026, 8, 6], pos: [0.18, 0.28, 0.095], color: '#ff6b4a' },
    ],
  );

  // 8: Co Do Hue — Ngo Mon Imperial Gate (3-arch stone wall + golden Ngu Phung Pavilion)
  addLandmark(
    8,
    [
      { kind: 'box', args: [0.6, 0.16, 0.22], pos: [0, 0.1, 0], color: '#78716c' },
      { kind: 'box', args: [0.09, 0.11, 0.24], pos: [0, 0.07, 0], color: '#292524' },
      { kind: 'box', args: [0.07, 0.09, 0.24], pos: [-0.18, 0.06, 0], color: '#292524' },
      { kind: 'box', args: [0.07, 0.09, 0.24], pos: [0.18, 0.06, 0], color: '#292524' },
      { kind: 'box', args: [0.46, 0.11, 0.16], pos: [0, 0.23, 0], color: '#991b1b' },
      { kind: 'box', args: [0.54, 0.05, 0.22], pos: [0, 0.3, 0], color: '#d97706' },
      { kind: 'box', args: [0.32, 0.09, 0.14], pos: [0, 0.36, 0], color: '#b91c1c' },
      {
        kind: 'cone',
        args: [0.22, 0.1, 4],
        pos: [0, 0.44, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#eab308',
      },
    ],
    [{ kind: 'sphere', args: [0.026, 8, 6], pos: [0, 0.5, 0], color: BRASS }],
    b,
    [{ kind: 'box', args: [0.24, 0.035, 0.17], pos: [0, 0.23, 0], color: '#fde68a' }],
  );

  // 9: Can Tho — Cai Rang Floating Market (wooden sampan boat + cay beo produce pole)
  addLandmark(
    9,
    [
      { kind: 'box', args: [0.6, 0.024, 0.26], pos: [0, 0.024, 0], color: '#0ea5e9' },
      { kind: 'box', args: [0.36, 0.065, 0.13], pos: [-0.04, 0.065, 0.02], color: '#92400e' },
      {
        kind: 'cone',
        args: [0.08, 0.12, 4],
        pos: [-0.24, 0.075, 0.02],
        rot: [0, 0, Math.PI / 2],
        color: '#78350f',
      },
      {
        kind: 'cone',
        args: [0.08, 0.12, 4],
        pos: [0.16, 0.075, 0.02],
        rot: [0, 0, -Math.PI / 2],
        color: '#78350f',
      },
      { kind: 'box', args: [0.18, 0.08, 0.11], pos: [-0.08, 0.13, 0.02], color: '#d97706' },
      {
        kind: 'cylinder',
        args: [0.01, 0.014, 0.34, 6],
        pos: [0.08, 0.22, 0.02],
        rot: [0, 0, -0.15],
        color: '#a16207',
      },
      { kind: 'sphere', args: [0.035, 8, 6], pos: [0.11, 0.35, 0.02], color: '#16a34a' },
      { kind: 'sphere', args: [0.028, 8, 6], pos: [0.05, 0.31, 0.03], color: '#f97316' },
    ],
    [{ kind: 'cone', args: [0.045, 0.035, 10], pos: [-0.01, 0.18, 0.02], color: '#fde68a' }],
    b,
  );

  // 11: Nha Trang — Tram Huong Lotus Tower
  addLandmark(
    11,
    [
      { kind: 'cylinder', args: [0.16, 0.2, 0.06, 10], pos: [0, 0.05, 0], color: '#f1f5f9' },
      { kind: 'cylinder', args: [0.09, 0.12, 0.24, 10], pos: [0, 0.2, 0], color: '#fb7185' },
      {
        kind: 'cone',
        args: [0.17, 0.16, 6],
        pos: [0, 0.34, 0],
        rot: [Math.PI, 0, 0],
        color: '#f43f5e',
      },
      { kind: 'cone', args: [0.11, 0.15, 6], pos: [0, 0.42, 0], color: '#fda4af' },
    ],
    [
      {
        kind: 'torus',
        args: [0.13, 0.016, 6, 14],
        pos: [0, 0.32, 0],
        rot: [Math.PI / 2, 0, 0],
        color: BRASS,
      },
    ],
    b,
    [{ kind: 'sphere', args: [0.052, 10, 8], pos: [0, 0.48, 0], color: '#fef08a' }],
  );

  // 13: Quy Nhon — Thap Doi (Twin Cham Terracotta Brick Towers)
  addLandmark(
    13,
    [
      { kind: 'box', args: [0.18, 0.22, 0.18], pos: [-0.13, 0.13, 0], color: '#b45309' },
      { kind: 'box', args: [0.14, 0.12, 0.14], pos: [-0.13, 0.3, 0], color: '#c2410c' },
      {
        kind: 'cone',
        args: [0.1, 0.13, 4],
        pos: [-0.13, 0.42, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#9a3412',
      },
      { kind: 'box', args: [0.15, 0.18, 0.15], pos: [0.13, 0.11, 0.01], color: '#b45309' },
      { kind: 'box', args: [0.11, 0.1, 0.11], pos: [0.13, 0.25, 0.01], color: '#c2410c' },
      {
        kind: 'cone',
        args: [0.08, 0.11, 4],
        pos: [0.13, 0.35, 0.01],
        rot: [0, Math.PI / 4, 0],
        color: '#9a3412',
      },
    ],
    [
      { kind: 'sphere', args: [0.024, 8, 6], pos: [-0.13, 0.49, 0], color: BRASS },
      { kind: 'sphere', args: [0.02, 8, 6], pos: [0.13, 0.41, 0.01], color: BRASS },
    ],
    b,
  );

  // 14: Phu Quoc — Dinh Cau Lighthouse + Coastal Palm & Glowing Beacon
  addLandmark(
    14,
    [
      { kind: 'cylinder', args: [0.14, 0.18, 0.08, 8], pos: [-0.08, 0.06, 0], color: '#78716c' },
      { kind: 'cylinder', args: [0.072, 0.095, 0.16, 10], pos: [-0.08, 0.18, 0], color: '#f8fafc' },
      { kind: 'cylinder', args: [0.062, 0.072, 0.14, 10], pos: [-0.08, 0.33, 0], color: '#dc2626' },
      { kind: 'cone', args: [0.085, 0.09, 10], pos: [-0.08, 0.49, 0], color: '#991b1b' },
      {
        kind: 'cylinder',
        args: [0.02, 0.03, 0.22, 6],
        pos: [0.17, 0.13, 0.02],
        rot: [0, 0, -0.22],
        color: '#92400e',
      },
      { kind: 'cone', args: [0.11, 0.06, 6], pos: [0.2, 0.25, 0.02], color: '#16a34a' },
    ],
    [
      {
        kind: 'torus',
        args: [0.075, 0.012, 6, 12],
        pos: [-0.08, 0.4, 0],
        rot: [Math.PI / 2, 0, 0],
        color: BRASS,
      },
    ],
    b,
    [
      {
        kind: 'cylinder',
        args: [0.052, 0.052, 0.065, 10],
        pos: [-0.08, 0.43, 0],
        color: '#fef08a',
      },
    ],
  );

  // 16: Hai Phong — Port Gantry Crane + Flamboyant Flame Tree (Hoa Phuong Do)
  addLandmark(
    16,
    [
      { kind: 'box', args: [0.04, 0.34, 0.04], pos: [-0.14, 0.19, -0.04], color: '#dc2626' },
      { kind: 'box', args: [0.04, 0.34, 0.04], pos: [-0.14, 0.19, 0.04], color: '#dc2626' },
      { kind: 'box', args: [0.42, 0.04, 0.08], pos: [-0.04, 0.36, 0], color: '#ef4444' },
      { kind: 'box', args: [0.14, 0.09, 0.11], pos: [0.04, 0.07, 0], color: '#0284c7' },
      { kind: 'cylinder', args: [0.022, 0.032, 0.18, 6], pos: [0.2, 0.11, 0.02], color: '#78350f' },
      { kind: 'sphere', args: [0.095, 8, 7], pos: [0.2, 0.23, 0.02], color: '#ef4444' },
    ],
    [{ kind: 'box', args: [0.06, 0.06, 0.07], pos: [0.06, 0.25, 0], color: BRASS }],
    b,
  );

  // 18: Vinh — Ancient Vinh Citadel Gate (Cong Thanh Co Vinh)
  addLandmark(
    18,
    [
      { kind: 'box', args: [0.56, 0.22, 0.18], pos: [0, 0.13, 0], color: '#78716c' },
      { kind: 'box', args: [0.14, 0.14, 0.2], pos: [0, 0.09, 0], color: '#1c1917' },
      { kind: 'box', args: [0.28, 0.12, 0.14], pos: [0, 0.29, 0], color: '#f5efe0' },
      {
        kind: 'cone',
        args: [0.22, 0.12, 4],
        pos: [0, 0.4, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#b91c1c',
      },
    ],
    [{ kind: 'box', args: [0.58, 0.025, 0.2], pos: [0, 0.24, 0], color: BRASS }],
    b,
  );

  // 19: Buon Ma Thuot — Central Highlands Nha Rong (tall steep thatched stilt house)
  addLandmark(
    19,
    [
      { kind: 'box', args: [0.38, 0.11, 0.2], pos: [0, 0.11, 0], color: '#78350f' },
      { kind: 'box', args: [0.04, 0.08, 0.04], pos: [-0.14, 0.04, 0.07], color: '#451a03' },
      { kind: 'box', args: [0.04, 0.08, 0.04], pos: [0.14, 0.04, 0.07], color: '#451a03' },
      {
        kind: 'cone',
        args: [0.26, 0.42, 4],
        pos: [0, 0.37, 0],
        rot: [0, Math.PI / 4, 0],
        color: '#b45309',
      },
    ],
    [{ kind: 'box', args: [0.04, 0.1, 0.02], pos: [0, 0.6, 0], color: BRASS }],
    b,
  );
}

function buildVietnamUpperHalf(b: LandmarkBuckets): void {
  // 21: Da Nang — Sun Wheel Ferris Wheel
  addLandmark(
    21,
    [
      {
        kind: 'cylinder',
        args: [0.018, 0.024, 0.32, 6],
        pos: [-0.08, 0.17, 0],
        rot: [0, 0, -0.35],
        color: '#cbd5e1',
      },
      {
        kind: 'cylinder',
        args: [0.018, 0.024, 0.32, 6],
        pos: [0.08, 0.17, 0],
        rot: [0, 0, 0.35],
        color: '#cbd5e1',
      },
      { kind: 'torus', args: [0.21, 0.02, 8, 22], pos: [0, 0.31, 0], color: '#e11d48' },
      { kind: 'box', args: [0.4, 0.012, 0.012], pos: [0, 0.31, 0], color: '#f8fafc' },
      { kind: 'box', args: [0.012, 0.4, 0.012], pos: [0, 0.31, 0], color: '#f8fafc' },
    ],
    [{ kind: 'sphere', args: [0.045, 10, 8], pos: [0, 0.31, 0], color: BRASS }],
    b,
    [
      { kind: 'sphere', args: [0.024, 8, 6], pos: [0, 0.52, 0], color: '#fef08a' },
      { kind: 'sphere', args: [0.024, 8, 6], pos: [0.21, 0.31, 0], color: '#fda4af' },
      { kind: 'sphere', args: [0.024, 8, 6], pos: [-0.21, 0.31, 0], color: '#fda4af' },
    ],
  );

  // 23: Cau Rong — Golden Dragon Bridge with fire breath glow
  addLandmark(
    23,
    [
      { kind: 'box', args: [0.64, 0.045, 0.2], pos: [0, 0.06, 0], color: '#94a3b8' },
      { kind: 'box', args: [0.06, 0.09, 0.18], pos: [-0.22, 0.04, 0], color: '#64748b' },
      { kind: 'box', args: [0.06, 0.09, 0.18], pos: [0.22, 0.04, 0], color: '#64748b' },
    ],
    [
      { kind: 'torus', args: [0.14, 0.032, 8, 16], pos: [-0.14, 0.15, 0], color: '#f59e0b' },
      { kind: 'torus', args: [0.14, 0.032, 8, 16], pos: [0.12, 0.15, 0], color: '#eab308' },
      {
        kind: 'cone',
        args: [0.075, 0.16, 6],
        pos: [0.26, 0.25, 0],
        rot: [0, 0, -Math.PI / 3],
        color: '#facc15',
      },
    ],
    b,
    [{ kind: 'sphere', args: [0.036, 8, 6], pos: [0.34, 0.29, 0], color: '#fb923c' }],
  );

  // 24: Ba Na Hills — Golden Bridge held by twin stone hands
  addLandmark(
    24,
    [
      {
        kind: 'box',
        args: [0.09, 0.24, 0.11],
        pos: [-0.16, 0.14, 0.02],
        rot: [0, 0, 0.18],
        color: '#9ca3af',
      },
      {
        kind: 'box',
        args: [0.03, 0.11, 0.04],
        pos: [-0.21, 0.26, 0.06],
        rot: [0, 0, 0.3],
        color: '#a8a29e',
      },
      {
        kind: 'box',
        args: [0.03, 0.12, 0.04],
        pos: [-0.13, 0.27, 0.06],
        rot: [0, 0, 0.08],
        color: '#a8a29e',
      },
      {
        kind: 'box',
        args: [0.09, 0.24, 0.11],
        pos: [0.16, 0.14, -0.02],
        rot: [0, 0, -0.18],
        color: '#9ca3af',
      },
      {
        kind: 'box',
        args: [0.03, 0.12, 0.04],
        pos: [0.13, 0.27, -0.06],
        rot: [0, 0, -0.08],
        color: '#a8a29e',
      },
      {
        kind: 'box',
        args: [0.03, 0.11, 0.04],
        pos: [0.21, 0.26, -0.06],
        rot: [0, 0, -0.3],
        color: '#a8a29e',
      },
    ],
    [
      { kind: 'box', args: [0.64, 0.045, 0.14], pos: [0, 0.25, 0], color: '#eab308' },
      { kind: 'box', args: [0.64, 0.022, 0.016], pos: [0, 0.285, 0.065], color: BRASS },
      { kind: 'box', args: [0.64, 0.022, 0.016], pos: [0, 0.285, -0.065], color: BRASS },
    ],
    b,
  );

  // 26: Cau Giay — Keangnam Landmark 72 (3 stepped silver-blue glass skyscraper towers)
  addLandmark(
    26,
    [{ kind: 'box', args: [0.54, 0.05, 0.24], pos: [0, 0.04, 0], color: '#cbd5e1' }],
    [
      { kind: 'box', args: [0.18, 0.56, 0.18], pos: [0, 0.34, 0], color: '#64748b' },
      { kind: 'box', args: [0.14, 0.4, 0.15], pos: [-0.18, 0.26, 0.01], color: '#94a3b8' },
      { kind: 'box', args: [0.14, 0.34, 0.15], pos: [0.18, 0.23, -0.01], color: '#94a3b8' },
    ],
    b,
    [{ kind: 'box', args: [0.16, 0.03, 0.19], pos: [0, 0.58, 0], color: '#fef08a' }],
  );

  // 27: Hoan Kiem — Thap But (5-tier tapered stone calligraphy-brush obelisk)
  addLandmark(
    27,
    [
      { kind: 'cylinder', args: [0.16, 0.22, 0.09, 8], pos: [0, 0.06, 0], color: '#57534e' },
      { kind: 'box', args: [0.14, 0.12, 0.14], pos: [0, 0.16, 0], color: '#d6d3d1' },
      { kind: 'box', args: [0.11, 0.11, 0.11], pos: [0, 0.27, 0], color: '#e7e5e4' },
      { kind: 'box', args: [0.085, 0.1, 0.085], pos: [0, 0.37, 0], color: '#d6d3d1' },
      { kind: 'cone', args: [0.06, 0.16, 6], pos: [0, 0.49, 0], color: '#f5f5f4' },
    ],
    [{ kind: 'box', args: [0.15, 0.018, 0.15], pos: [0, 0.22, 0], color: BRASS }],
    b,
  );

  // 29: Ho Tay — Tran Quoc Pagoda (tall octagonal crimson tiered tower)
  addLandmark(
    29,
    [
      { kind: 'cylinder', args: [0.17, 0.2, 0.05, 8], pos: [0, 0.04, 0], color: '#e2e8f0' },
      { kind: 'cylinder', args: [0.11, 0.12, 0.44, 6], pos: [0, 0.28, 0], color: '#b91c1c' },
      { kind: 'cone', args: [0.15, 0.05, 6], pos: [0, 0.16, 0], color: '#7f1d1d' },
      { kind: 'cone', args: [0.135, 0.05, 6], pos: [0, 0.28, 0], color: '#7f1d1d' },
      { kind: 'cone', args: [0.12, 0.05, 6], pos: [0, 0.4, 0], color: '#7f1d1d' },
      { kind: 'cone', args: [0.1, 0.08, 6], pos: [0, 0.52, 0], color: '#991b1b' },
    ],
    [{ kind: 'sphere', args: [0.028, 8, 6], pos: [0, 0.58, 0], color: BRASS }],
    b,
    [{ kind: 'cylinder', args: [0.07, 0.07, 0.03, 6], pos: [0, 0.22, 0], color: '#fde68a' }],
  );

  // 31: Quan 3 — Tan Dinh Church (iconic pastel pink Gothic facade + bell spire)
  addLandmark(
    31,
    [
      { kind: 'box', args: [0.36, 0.2, 0.22], pos: [0, 0.12, 0], color: '#f472b6' },
      { kind: 'box', args: [0.13, 0.18, 0.14], pos: [0, 0.3, 0.02], color: '#f9a8d4' },
      {
        kind: 'cone',
        args: [0.075, 0.2, 4],
        pos: [0, 0.49, 0.02],
        rot: [0, Math.PI / 4, 0],
        color: '#fbcfe8',
      },
      {
        kind: 'cone',
        args: [0.045, 0.11, 4],
        pos: [-0.14, 0.27, 0.02],
        rot: [0, Math.PI / 4, 0],
        color: '#f9a8d4',
      },
      {
        kind: 'cone',
        args: [0.045, 0.11, 4],
        pos: [0.14, 0.27, 0.02],
        rot: [0, Math.PI / 4, 0],
        color: '#f9a8d4',
      },
    ],
    [{ kind: 'box', args: [0.015, 0.07, 0.015], pos: [0, 0.61, 0.02], color: BRASS }],
    b,
    [{ kind: 'sphere', args: [0.028, 8, 6], pos: [0, 0.22, 0.11], color: '#fef08a' }],
  );

  // 32: Thu Duc — Ba Son Asymmetric Cable-Stayed Bridge
  addLandmark(
    32,
    [
      { kind: 'box', args: [0.64, 0.04, 0.18], pos: [0, 0.08, 0], color: '#cbd5e1' },
      {
        kind: 'box',
        args: [0.06, 0.44, 0.12],
        pos: [-0.1, 0.26, 0],
        rot: [0, 0, -0.28],
        color: '#f8fafc',
      },
      {
        kind: 'box',
        args: [0.34, 0.012, 0.012],
        pos: [0.09, 0.27, 0.05],
        rot: [0, 0, -0.62],
        color: '#e2e8f0',
      },
      {
        kind: 'box',
        args: [0.34, 0.012, 0.012],
        pos: [0.09, 0.27, -0.05],
        rot: [0, 0, -0.62],
        color: '#e2e8f0',
      },
    ],
    [{ kind: 'box', args: [0.64, 0.016, 0.19], pos: [0, 0.105, 0], color: BRASS }],
    b,
  );

  // 34: Phu My Hung — Starlight Bridge (Cau Anh Sao curved white arch + glowing LED ribbon)
  addLandmark(
    34,
    [
      { kind: 'box', args: [0.6, 0.024, 0.24], pos: [0, 0.024, 0], color: '#0369a1' },
      { kind: 'torus', args: [0.24, 0.036, 8, 18], pos: [0, 0.06, 0], color: '#f8fafc' },
    ],
    [{ kind: 'box', args: [0.6, 0.03, 0.06], pos: [0, 0.06, 0], color: '#cbd5e1' }],
    b,
    [
      { kind: 'sphere', args: [0.026, 8, 6], pos: [-0.14, 0.24, 0.03], color: '#38bdf8' },
      { kind: 'sphere', args: [0.026, 8, 6], pos: [0, 0.3, 0.03], color: '#fef08a' },
      { kind: 'sphere', args: [0.026, 8, 6], pos: [0.14, 0.24, 0.03], color: '#f472b6' },
    ],
  );

  // 37: Thu Thiem — Bitexco Financial Tower (curved lotus tower + cantilevered helipad)
  addLandmark(
    37,
    [{ kind: 'box', args: [0.3, 0.06, 0.22], pos: [0, 0.05, 0], color: '#475569' }],
    [
      { kind: 'cylinder', args: [0.075, 0.14, 0.62, 12], pos: [-0.03, 0.38, 0], color: '#2563eb' },
      { kind: 'cylinder', args: [0.11, 0.11, 0.024, 12], pos: [0.11, 0.48, 0], color: BRASS },
    ],
    b,
    [
      {
        kind: 'torus',
        args: [0.095, 0.012, 6, 14],
        pos: [0.11, 0.495, 0],
        rot: [Math.PI / 2, 0, 0],
        color: '#fef08a',
      },
    ],
  );

  // 39: Nguyen Hue — Landmark 81 (clustered bamboo-bundle stepped supertall + lit spire)
  addLandmark(
    39,
    [{ kind: 'box', args: [0.36, 0.06, 0.24], pos: [0, 0.05, 0], color: '#334155' }],
    [
      { kind: 'box', args: [0.09, 0.72, 0.09], pos: [0, 0.42, 0], color: '#1d4ed8' },
      { kind: 'box', args: [0.075, 0.58, 0.075], pos: [-0.075, 0.35, 0], color: '#2563eb' },
      { kind: 'box', args: [0.075, 0.52, 0.075], pos: [0.075, 0.32, 0], color: '#3b82f6' },
      { kind: 'box', args: [0.07, 0.4, 0.07], pos: [-0.14, 0.26, 0.02], color: '#60a5fa' },
      { kind: 'box', args: [0.07, 0.36, 0.07], pos: [0.14, 0.24, -0.02], color: '#60a5fa' },
      { kind: 'cylinder', args: [0.008, 0.016, 0.2, 8], pos: [0, 0.86, 0], color: BRASS },
    ],
    b,
    [
      { kind: 'box', args: [0.095, 0.04, 0.095], pos: [0, 0.76, 0], color: '#fef08a' },
      { kind: 'sphere', args: [0.024, 8, 6], pos: [0, 0.96, 0], color: '#fef08a' },
    ],
  );
}

/** Populate all 22 unique Vietnam street landmarks, 4 stations, and 2 utilities. */
export function buildVietnamLandmarks(b: LandmarkBuckets): void {
  buildVietnamLowerHalf(b);
  buildVietnamUpperHalf(b);

  // 5: Ga Ha Noi — French colonial arched station facade
  addLandmark(
    5,
    [
      { kind: 'box', args: [0.56, 0.18, 0.2], pos: [0, 0.11, 0], color: '#fef3c7' },
      { kind: 'box', args: [0.22, 0.24, 0.22], pos: [0, 0.14, 0], color: '#fde68a' },
      { kind: 'box', args: [0.6, 0.05, 0.24], pos: [0, 0.23, 0], color: '#991b1b' },
    ],
    [
      {
        kind: 'cylinder',
        args: [0.045, 0.045, 0.03, 12],
        pos: [0, 0.29, 0.11],
        rot: [Math.PI / 2, 0, 0],
        color: BRASS,
      },
    ],
    b,
    [{ kind: 'sphere', args: [0.028, 8, 6], pos: [0, 0.29, 0.125], color: '#fef08a' }],
  );
  addTrainLandmark(15, '#15803d', b);
  addTrainLandmark(25, '#b91c1c', b);
  addPortShipLandmark(35, '#1e3a8a', b);

  // Utilities: 12 EVN power pylon, 28 SAWACO water tower
  addLandmark(
    12,
    [
      { kind: 'cylinder', args: [0.025, 0.09, 0.44, 4], pos: [0, 0.24, 0], color: '#64748b' },
      { kind: 'box', args: [0.34, 0.03, 0.04], pos: [0, 0.36, 0], color: '#94a3b8' },
      { kind: 'box', args: [0.24, 0.03, 0.04], pos: [0, 0.24, 0], color: '#94a3b8' },
    ],
    [],
    b,
    [{ kind: 'octahedron', args: [0.055, 0], pos: [0, 0.49, 0], color: '#fde047' }],
  );
  addLandmark(
    28,
    [
      { kind: 'cylinder', args: [0.06, 0.09, 0.26, 8], pos: [0, 0.15, 0], color: '#94a3b8' },
      { kind: 'cylinder', args: [0.16, 0.14, 0.16, 12], pos: [0, 0.34, 0], color: '#0284c7' },
      { kind: 'cone', args: [0.17, 0.09, 12], pos: [0, 0.46, 0], color: '#e0f2fe' },
    ],
    [
      {
        kind: 'torus',
        args: [0.15, 0.015, 6, 14],
        pos: [0, 0.34, 0],
        rot: [Math.PI / 2, 0, 0],
        color: BRASS,
      },
    ],
    b,
  );
}
