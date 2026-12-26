/** Supported max-turn house-rule presets shared by offline and online lobbies. */
export const MAX_TURN_OPTIONS: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: '∞' },
  { value: 40, label: '40' },
  { value: 60, label: '60' },
  { value: 80, label: '80' },
];
