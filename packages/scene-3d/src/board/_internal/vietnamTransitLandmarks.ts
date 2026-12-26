import {
  addLandmark,
  addPortShipLandmark,
  addTrainLandmark,
  BRASS,
  type LandmarkBuckets,
} from './landmarkHelpers';

/** Populate Vietnam transit stations (5, 15, 25, 35) and utilities (12, 28). */
export function buildVietnamTransitLandmarks(b: LandmarkBuckets): void {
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
