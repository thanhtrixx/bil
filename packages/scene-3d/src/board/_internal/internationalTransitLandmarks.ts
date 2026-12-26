import { addLandmark, addPortShipLandmark, BRASS, type LandmarkBuckets } from './landmarkHelpers';

/** Populate International transit stations (5, 15, 25, 35) and utilities (12, 28). */
export function buildInternationalTransitLandmarks(b: LandmarkBuckets): void {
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
