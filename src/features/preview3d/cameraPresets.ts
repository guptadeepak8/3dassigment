export type CameraPresetId = 'front-3q' | 'rear-3q' | 'top' | 'left' | 'right';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
}

export const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'front-3q', label: 'Front 3/4' },
  { id: 'rear-3q', label: 'Rear 3/4' },
  { id: 'top', label: 'Top' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
];

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

const TENT_POSES: Record<CameraPresetId, CameraPose> = {
  'front-3q': { position: [4.2, 2.75, 4.6], target: [0, 1.45, 0] },
  'rear-3q': { position: [-4.2, 2.75, -4.6], target: [0, 1.45, 0] },
  top: { position: [0.01, 6.4, 0.25], target: [0, 1.4, 0] },
  left: { position: [-5.4, 2.0, 0.15], target: [0, 1.45, 0] },
  right: { position: [5.4, 2.0, 0.15], target: [0, 1.45, 0] },
};

const TABLE_POSES: Record<CameraPresetId, CameraPose> = {
  'front-3q': { position: [2.25, 1.5, 2.5], target: [0, 0.42, 0] },
  'rear-3q': { position: [-2.25, 1.5, -2.5], target: [0, 0.42, 0] },
  top: { position: [0.01, 3.5, 0.15], target: [0, 0.38, 0] },
  left: { position: [-2.9, 1.1, 0.1], target: [0, 0.42, 0] },
  right: { position: [2.9, 1.1, 0.1], target: [0, 0.42, 0] },
};

export function getCameraPoseForPreset(
  presetId: CameraPresetId,
  modelType: 'glb' | 'procedural-table'
): CameraPose {
  const table = modelType === 'procedural-table' ? TABLE_POSES : TENT_POSES;
  return table[presetId] ?? table['front-3q'];
}
