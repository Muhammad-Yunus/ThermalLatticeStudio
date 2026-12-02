export type ComponentPresetType =
  | 'psu_60w'
  | 'vfd_inverter'
  | 'plc_controller'
  | 'axial_fan'
  | 'heatsink'
  | 'inlet_louver';

export type FanDirection = 'up' | 'down' | 'left' | 'right';

export type ColormapName = 'inferno' | 'viridis' | 'jet';

export type FieldMode = 'temperature' | 'velocity';

export type ViewMode = '2d' | '3d';

export interface PanelComponent {
  id: string;
  name: string;
  type: ComponentPresetType;
  /** Physical center-or-bottom-left? Let's store bottom-left in mm inside enclosure [0..widthMm, 0..heightMm] */
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  /** Heat dissipation in Watts (W) */
  powerW: number;
  /** Fan air velocity in m/s (for axial_fan) */
  fanVelocityMs: number;
  /** Fan blow direction */
  fanDirection: FanDirection;
  /** Thermal conductivity in W/(m*K) */
  conductivityWmK: number;
  visible: boolean;
  /** Live computed average and peak surface temp in C */
  avgTempC?: number;
  maxTempC?: number;
}

export interface EnclosureConfig {
  widthMm: number;
  heightMm: number;
  depthMm: number;
  ambientTempC: number;
  wallTransferCoeff: number; // W/(m^2*K) equivalent outer wall cooling
  emissivity: number;
}

export interface LbmParameters {
  gridResolution: 'coarse' | 'medium' | 'fine';
  nx: number;
  ny: number;
  dxMm: number;
  dtSec: number;
  tauFluid: number;
  tauThermal: number;
  viscosityM2s: number;
  prandtl: number;
  buoyancyEnabled: boolean;
  buoyancyCoeff: number;
  stepsPerFrame: number;
}

export interface ProbeReading {
  active: boolean;
  xMm: number;
  yMm: number;
  zMm: number;
  tempC: number;
  uxMs: number;
  uyMs: number;
  speedMs: number;
  zoneLabel: string;
  cellType: number;
}

export interface ConvergenceSample {
  step: number;
  maxTempC: number;
  avgTempC: number;
  maxSpeedMs: number;
  residual: number;
}

export interface SolverTelemetry {
  step: number;
  simTimeSec: number;
  maxTempC: number;
  minTempC: number;
  avgTempC: number;
  maxSpeedMs: number;
  totalHeatW: number;
  residual: number;
  rayleighNumber: number;
  componentTemps: Record<string, { avgTempC: number; maxTempC: number }>;
}

export interface ScenarioPreset {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  enclosure: EnclosureConfig;
  components: PanelComponent[];
}
