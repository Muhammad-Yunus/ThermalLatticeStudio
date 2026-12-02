import type {
  EnclosureConfig,
  LbmParameters,
  PanelComponent,
  ProbeReading,
  SolverTelemetry,
} from '../types/simulation';

// D2Q9 lattice constants
// Directions:
// 0:(0,0), 1:(1,0), 2:(0,1), 3:(-1,0), 4:(0,-1), 5:(1,1), 6:(-1,1), 7:(-1,-1), 8:(1,-1)
const CX = new Int8Array([0, 1, 0, -1, 0, 1, -1, -1, 1]);
const CY = new Int8Array([0, 0, 1, 0, -1, 1, 1, -1, -1]);
const OPP = new Uint8Array([0, 3, 4, 1, 2, 7, 8, 5, 6]);
const W9 = new Float32Array([
  4 / 9,
  1 / 9,
  1 / 9,
  1 / 9,
  1 / 9,
  1 / 36,
  1 / 36,
  1 / 36,
  1 / 36,
]);

// D2Q5 thermal lattice constants
// 0:(0,0), 1:(1,0), 2:(0,1), 3:(-1,0), 4:(0,-1)
const TX = new Int8Array([0, 1, 0, -1, 0]);
const TY = new Int8Array([0, 0, 1, 0, -1]);
const W5 = new Float32Array([1 / 3, 1 / 6, 1 / 6, 1 / 6, 1 / 6]);

// Cell types
export const CELL_FLUID = 0;
export const CELL_WALL = 1;
export const CELL_SOLID_HEATER = 2;
export const CELL_SOLID_CONDUCTOR = 3;
export const CELL_FAN = 4;
export const CELL_VENT = 5;
export const CELL_LOUVER_POROUS = 6;

export const VEL_PHYS_SCALE = 25.0; // m/s per lattice velocity unit (2.5 m/s -> 0.10 lb)
const MAX_LB_VEL = 0.18;

export class LbmThermalSolver {
  public nx: number;
  public ny: number;
  public nCells: number;

  // Fluid D2Q9 populations (SoA layout: dir * nCells + idx)
  private f: Float32Array;
  private fNext: Float32Array;

  // Thermal D2Q5 populations
  private g: Float32Array;
  private gNext: Float32Array;

  // Macroscopic fields
  public rho: Float32Array;
  public ux: Float32Array; // lattice units
  public uy: Float32Array; // lattice units
  public tempC: Float32Array; // physical deg C

  // Geometry & boundary buffers
  public cellType: Uint8Array;
  public compIndex: Int16Array; // -1 if none, else index in components array
  public heatSource: Float32Array; // deg C per step equivalent
  public fanUx: Float32Array;
  public fanUy: Float32Array;
  public solidTauT: Float32Array;

  private prevUx: Float32Array;
  private prevUy: Float32Array;
  private avgFluidTempC: number;

  public stepCount = 0;
  public simTimeSec = 0;
  public lastResidual = 1.0;

  private enclosure: EnclosureConfig;
  private params: LbmParameters;
  private components: PanelComponent[] = [];

  constructor(enclosure: EnclosureConfig, params: LbmParameters, components: PanelComponent[]) {
    this.enclosure = { ...enclosure };
    this.params = { ...params };
    this.nx = params.nx;
    this.ny = params.ny;
    this.nCells = this.nx * this.ny;
    this.avgFluidTempC = enclosure.ambientTempC;

    this.f = new Float32Array(9 * this.nCells);
    this.fNext = new Float32Array(9 * this.nCells);
    this.g = new Float32Array(5 * this.nCells);
    this.gNext = new Float32Array(5 * this.nCells);

    this.rho = new Float32Array(this.nCells);
    this.ux = new Float32Array(this.nCells);
    this.uy = new Float32Array(this.nCells);
    this.tempC = new Float32Array(this.nCells);

    this.cellType = new Uint8Array(this.nCells);
    this.compIndex = new Int16Array(this.nCells);
    this.heatSource = new Float32Array(this.nCells);
    this.fanUx = new Float32Array(this.nCells);
    this.fanUy = new Float32Array(this.nCells);
    this.solidTauT = new Float32Array(this.nCells);

    this.prevUx = new Float32Array(this.nCells);
    this.prevUy = new Float32Array(this.nCells);

    this.updateGeometry(enclosure, params, components);
    this.resetFields();
  }

  public resizeIfNeeded(enclosure: EnclosureConfig, params: LbmParameters, components: PanelComponent[]): boolean {
    if (params.nx !== this.nx || params.ny !== this.ny) {
      this.nx = params.nx;
      this.ny = params.ny;
      this.nCells = this.nx * this.ny;

      this.f = new Float32Array(9 * this.nCells);
      this.fNext = new Float32Array(9 * this.nCells);
      this.g = new Float32Array(5 * this.nCells);
      this.gNext = new Float32Array(5 * this.nCells);

      this.rho = new Float32Array(this.nCells);
      this.ux = new Float32Array(this.nCells);
      this.uy = new Float32Array(this.nCells);
      this.tempC = new Float32Array(this.nCells);

      this.cellType = new Uint8Array(this.nCells);
      this.compIndex = new Int16Array(this.nCells);
      this.heatSource = new Float32Array(this.nCells);
      this.fanUx = new Float32Array(this.nCells);
      this.fanUy = new Float32Array(this.nCells);
      this.solidTauT = new Float32Array(this.nCells);

      this.prevUx = new Float32Array(this.nCells);
      this.prevUy = new Float32Array(this.nCells);

      this.updateGeometry(enclosure, params, components);
      this.resetFields();
      return true;
    }
    this.updateGeometry(enclosure, params, components);
    return false;
  }

  public resetFields(): void {
    const tAmb = this.enclosure.ambientTempC;
    this.stepCount = 0;
    this.simTimeSec = 0;
    this.lastResidual = 1.0;
    this.avgFluidTempC = tAmb;

    for (let idx = 0; idx < this.nCells; idx++) {
      this.rho[idx] = 1.0;
      this.ux[idx] = 0.0;
      this.uy[idx] = 0.0;
      this.prevUx[idx] = 0.0;
      this.prevUy[idx] = 0.0;
      this.tempC[idx] = tAmb;

      for (let k = 0; k < 9; k++) {
        this.f[k * this.nCells + idx] = W9[k];
        this.fNext[k * this.nCells + idx] = W9[k];
      }
      // D2Q5 evolves excess temperature theta = T - T_amb (0 at ambient)
      for (let k = 0; k < 5; k++) {
        this.g[k * this.nCells + idx] = 0.0;
        this.gNext[k * this.nCells + idx] = 0.0;
      }
    }
  }

  public updateGeometry(
    enclosure: EnclosureConfig,
    params: LbmParameters,
    components: PanelComponent[]
  ): void {
    this.enclosure = { ...enclosure };
    this.params = { ...params };
    this.components = components;

    const { nx, ny } = this;
    const dxMm = enclosure.widthMm / nx;
    const dyMm = enclosure.heightMm / ny;
    const wallCells = Math.max(1, Math.round(12 / dxMm));

    this.cellType.fill(CELL_FLUID);
    this.compIndex.fill(-1);
    this.heatSource.fill(0);
    this.fanUx.fill(0);
    this.fanUy.fill(0);
    this.solidTauT.fill(params.tauThermal);

    // Outer enclosure steel walls
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        if (x < wallCells || x >= nx - wallCells || y < wallCells || y >= ny - wallCells) {
          const idx = y * nx + x;
          this.cellType[idx] = CELL_WALL;
          this.solidTauT[idx] = 0.88;
        }
      }
    }

    // Place components onto grid (y=0 is bottom of enclosure in mm)
    for (let cIdx = 0; cIdx < components.length; cIdx++) {
      const comp = components[cIdx];
      if (!comp.visible) continue;

      const x0 = Math.max(wallCells, Math.floor(comp.xMm / dxMm));
      const x1 = Math.min(nx - wallCells, Math.ceil((comp.xMm + comp.widthMm) / dxMm));
      const y0 = Math.max(wallCells, Math.floor(comp.yMm / dyMm));
      const y1 = Math.min(ny - wallCells, Math.ceil((comp.yMm + comp.heightMm) / dyMm));

      const cellCount = Math.max(1, (x1 - x0) * (y1 - y0));

      if (comp.type === 'inlet_louver') {
        // Interior louver body is porous air passage (slight aerodynamic resistance)
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const idx = y * nx + x;
            this.cellType[idx] = CELL_LOUVER_POROUS;
            this.compIndex[idx] = cIdx;
          }
        }
        // Only the outer wall strip adjacent to the louver becomes an open pressure vent
        if (comp.xMm <= 32) {
          for (let y = y0; y < y1; y++) {
            for (let x = 0; x < wallCells; x++) {
              const idx = y * nx + x;
              this.cellType[idx] = CELL_VENT;
              this.compIndex[idx] = cIdx;
            }
          }
        }
        if (comp.xMm + comp.widthMm >= enclosure.widthMm - 32) {
          for (let y = y0; y < y1; y++) {
            for (let x = nx - wallCells; x < nx; x++) {
              const idx = y * nx + x;
              this.cellType[idx] = CELL_VENT;
              this.compIndex[idx] = cIdx;
            }
          }
        }
        if (comp.yMm <= 32) {
          for (let y = 0; y < wallCells; y++) {
            for (let x = x0; x < x1; x++) {
              const idx = y * nx + x;
              this.cellType[idx] = CELL_VENT;
              this.compIndex[idx] = cIdx;
            }
          }
        }
        if (comp.yMm + comp.heightMm >= enclosure.heightMm - 32) {
          for (let y = ny - wallCells; y < ny; y++) {
            for (let x = x0; x < x1; x++) {
              const idx = y * nx + x;
              this.cellType[idx] = CELL_VENT;
              this.compIndex[idx] = cIdx;
            }
          }
        }
      } else if (comp.type === 'axial_fan') {
        const velLb = Math.min(MAX_LB_VEL, Math.max(0, comp.fanVelocityMs / VEL_PHYS_SCALE));
        let fux = 0;
        let fuy = 0;
        if (comp.fanDirection === 'up') fuy = velLb;
        else if (comp.fanDirection === 'down') fuy = -velLb;
        else if (comp.fanDirection === 'right') fux = velLb;
        else if (comp.fanDirection === 'left') fux = -velLb;

        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const idx = y * nx + x;
            this.cellType[idx] = CELL_FAN;
            this.compIndex[idx] = cIdx;
            this.fanUx[idx] = fux;
            this.fanUy[idx] = fuy;
            this.heatSource[idx] = (comp.powerW / cellCount) * 0.04;
          }
        }

        // Open outer wall port directly behind/in front of wall-mounted fan
        if (comp.yMm + comp.heightMm >= enclosure.heightMm - 36) {
          for (let y = ny - wallCells; y < ny; y++) {
            for (let x = x0; x < x1; x++) {
              const idx = y * nx + x;
              this.cellType[idx] = CELL_VENT;
              this.compIndex[idx] = cIdx;
            }
          }
        }
        if (comp.yMm <= 36) {
          for (let y = 0; y < wallCells; y++) {
            for (let x = x0; x < x1; x++) {
              const idx = y * nx + x;
              this.cellType[idx] = CELL_VENT;
              this.compIndex[idx] = cIdx;
            }
          }
        }
        if (comp.xMm <= 36) {
          for (let y = y0; y < y1; y++) {
            for (let x = 0; x < wallCells; x++) {
              const idx = y * nx + x;
              this.cellType[idx] = CELL_VENT;
              this.compIndex[idx] = cIdx;
            }
          }
        }
        if (comp.xMm + comp.widthMm >= enclosure.widthMm - 36) {
          for (let y = y0; y < y1; y++) {
            for (let x = nx - wallCells; x < nx; x++) {
              const idx = y * nx + x;
              this.cellType[idx] = CELL_VENT;
              this.compIndex[idx] = cIdx;
            }
          }
        }
      } else {
        // Solid component (PSU, VFD, PLC, or passive Heatsink)
        const isPassive = comp.powerW <= 0.01;
        const cType = isPassive ? CELL_SOLID_CONDUCTOR : CELL_SOLID_HEATER;

        // Solid thermal relaxation time clamped to D2Q5 stability range
        const tauSolid = Math.min(1.55, Math.max(0.76, 0.76 + (comp.conductivityWmK / 240) * 0.65));

        // Physically consistent volumetric heat source:
        // Total heat power P (W) distributed across solid volume, compensating for
        // solid thermal diffusivity alpha_s ~ (tauSolid - 0.5) so high-k spreads heat evenly
        // without artificially depressing steady-state Watts output.
        const alphaRatio = Math.max(0.6, (tauSolid - 0.5) / 0.45);
        const areaM2 = (comp.widthMm * comp.heightMm) / 1_000_000;
        const perimM = (2 * (comp.widthMm + comp.heightMm)) / 1000;
        // Scale heat injection by Watts / cellCount with gentle surface-area weighting
        const qPerCell =
          (comp.powerW / cellCount) *
          0.22 *
          (0.65 + 0.35 * Math.min(1.5, perimM / Math.max(0.05, areaM2 * 14))) *
          Math.pow(alphaRatio, 0.25);

        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const idx = y * nx + x;
            this.cellType[idx] = cType;
            this.compIndex[idx] = cIdx;
            this.heatSource[idx] = qPerCell;
            this.solidTauT[idx] = tauSolid;
          }
        }
      }
    }
  }

  public step(numSteps: number): void {
    for (let s = 0; s < numSteps; s++) {
      const recordPrev = numSteps > 1 && s === numSteps - 2;
      const computeResidual = s === numSteps - 1;
      this.stepSingle(recordPrev, computeResidual);
    }
  }

  private stepSingle(recordPrev: boolean, computeResidual: boolean): void {
    const { nx, ny, nCells, f, fNext, g, gNext } = this;
    const { tauFluid, tauThermal, buoyancyEnabled, buoyancyCoeff, dtSec } = this.params;
    const tAmb = this.enclosure.ambientTempC;
    const thetaRef = Math.max(0, this.avgFluidTempC - tAmb);
    const wallLoss = Math.min(0.18, Math.max(0.015, this.enclosure.wallTransferCoeff * 0.0025));

    const omegaF = 1.0 / Math.max(0.55, tauFluid);
    const omegaTAir = 1.0 / Math.max(0.55, tauThermal);
    const guoPrefactor = 1.0 - 0.5 * omegaF;

    let diffSq = 0;
    let velSqSum = 0;
    let fluidTempSum = 0;
    let fluidCount = 0;

    // 1. Collision & Macroscopic Update
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const idx = y * nx + x;
        const cType = this.cellType[idx];

        // Load D2Q9 fluid distributions
        const f0 = f[idx];
        const f1 = f[nCells + idx];
        const f2 = f[2 * nCells + idx];
        const f3 = f[3 * nCells + idx];
        const f4 = f[4 * nCells + idx];
        const f5 = f[5 * nCells + idx];
        const f6 = f[6 * nCells + idx];
        const f7 = f[7 * nCells + idx];
        const f8 = f[8 * nCells + idx];

        let rhoLocal = f0 + f1 + f2 + f3 + f4 + f5 + f6 + f7 + f8;
        if (!Number.isFinite(rhoLocal) || rhoLocal < 0.3 || rhoLocal > 2.2) {
          rhoLocal = 1.0;
        }

        // Load D2Q5 excess thermal distributions (theta = T - T_amb)
        const g0 = g[idx];
        const g1 = g[nCells + idx];
        const g2 = g[2 * nCells + idx];
        const g3 = g[3 * nCells + idx];
        const g4 = g[4 * nCells + idx];

        let thetaLocal = g0 + g1 + g2 + g3 + g4;
        if (!Number.isFinite(thetaLocal)) thetaLocal = 0;
        thetaLocal = Math.max(0, Math.min(195, thetaLocal));

        let uxLocal = 0;
        let uyLocal = 0;

        if (cType === CELL_WALL || cType === CELL_SOLID_HEATER || cType === CELL_SOLID_CONDUCTOR) {
          uxLocal = 0;
          uyLocal = 0;

          if (cType === CELL_WALL) {
            thetaLocal = thetaLocal * (1.0 - wallLoss);
          } else {
            thetaLocal = thetaLocal + this.heatSource[idx];
          }

          // No-slip bounce-back for fluid
          fNext[idx] = f0;
          fNext[nCells + idx] = f3;
          fNext[2 * nCells + idx] = f4;
          fNext[3 * nCells + idx] = f1;
          fNext[4 * nCells + idx] = f2;
          fNext[5 * nCells + idx] = f7;
          fNext[6 * nCells + idx] = f8;
          fNext[7 * nCells + idx] = f5;
          fNext[8 * nCells + idx] = f6;

          // Pure conduction D2Q5 collision inside solid (u = 0)
          const omegaTSolid = 1.0 / this.solidTauT[idx];
          gNext[idx] = g0 + omegaTSolid * (W5[0] * thetaLocal - g0);
          gNext[nCells + idx] = g1 + omegaTSolid * (W5[1] * thetaLocal - g1);
          gNext[2 * nCells + idx] = g2 + omegaTSolid * (W5[2] * thetaLocal - g2);
          gNext[3 * nCells + idx] = g3 + omegaTSolid * (W5[3] * thetaLocal - g3);
          gNext[4 * nCells + idx] = g4 + omegaTSolid * (W5[4] * thetaLocal - g4);
        } else {
          // Fluid, Fan, Porous Louver, or Open Vent cell
          uxLocal = (f1 - f3 + f5 - f6 - f7 + f8) / rhoLocal;
          uyLocal = (f2 - f4 + f5 + f6 - f7 - f8) / rhoLocal;

          let fy = 0;
          if (cType === CELL_FAN) {
            // Smooth fan momentum relaxation toward target fan jet velocity
            const blend = 0.48;
            uxLocal = uxLocal * (1 - blend) + this.fanUx[idx] * blend;
            uyLocal = uyLocal * (1 - blend) + this.fanUy[idx] * blend;
            thetaLocal += this.heatSource[idx];
          } else if (cType === CELL_LOUVER_POROUS) {
            // Subtle Darcy porous drag through louver slats
            uxLocal *= 0.88;
            uyLocal *= 0.88;
          } else if (buoyancyEnabled && cType === CELL_FLUID) {
            // Boussinesq body force using Guo forcing (deltaT relative to mean cavity temp)
            const deltaT = thetaLocal - thetaRef;
            fy = rhoLocal * buoyancyCoeff * deltaT * 0.000048;
            uyLocal += (0.5 * fy) / rhoLocal;
          }

          if (cType === CELL_FLUID) {
            fluidTempSum += tAmb + thetaLocal;
            fluidCount++;
          }

          // Mach clamp for unconditional BGK stability
          const speedSq = uxLocal * uxLocal + uyLocal * uyLocal;
          if (speedSq > MAX_LB_VEL * MAX_LB_VEL) {
            const scale = MAX_LB_VEL / Math.sqrt(speedSq);
            uxLocal *= scale;
            uyLocal *= scale;
          }

          const uSq = 1.5 * (uxLocal * uxLocal + uyLocal * uyLocal);

          // BGK Fluid Collision + Guo Forcing Term S_i
          for (let k = 0; k < 9; k++) {
            const cxk = CX[k];
            const cyk = CY[k];
            const cu = 3.0 * (cxk * uxLocal + cyk * uyLocal);
            const fEq = W9[k] * rhoLocal * (1.0 + cu + 0.5 * cu * cu - uSq);
            const fVal = f[k * nCells + idx];
            const si =
              fy !== 0
                ? guoPrefactor * W9[k] * (3.0 * (cyk - uyLocal) + 3.0 * cu * cyk) * fy
                : 0;
            fNext[k * nCells + idx] = fVal + omegaF * (fEq - fVal) + si;
          }

          // D2Q5 Thermal Advection-Diffusion Collision on excess temperature theta
          for (let k = 0; k < 5; k++) {
            const cuT = 3.0 * (TX[k] * uxLocal + TY[k] * uyLocal);
            const gEq = W5[k] * thetaLocal * (1.0 + cuT);
            const gVal = g[k * nCells + idx];
            gNext[k * nCells + idx] = gVal + omegaTAir * (gEq - gVal);
          }
        }

        if (recordPrev && cType === CELL_FLUID) {
          this.prevUx[idx] = uxLocal;
          this.prevUy[idx] = uyLocal;
        }
        if (computeResidual && cType === CELL_FLUID) {
          const du = uxLocal - this.prevUx[idx];
          const dv = uyLocal - this.prevUy[idx];
          diffSq += du * du + dv * dv;
          velSqSum += uxLocal * uxLocal + uyLocal * uyLocal;
          this.prevUx[idx] = uxLocal;
          this.prevUy[idx] = uyLocal;
        }

        this.rho[idx] = rhoLocal;
        this.ux[idx] = uxLocal;
        this.uy[idx] = uyLocal;
        this.tempC[idx] = tAmb + thetaLocal;
      }
    }

    if (fluidCount > 0) {
      this.avgFluidTempC = fluidTempSum / fluidCount;
    }

    // 2. Streaming Step (fNext -> f, gNext -> g)
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const idx = y * nx + x;
        const cType = this.cellType[idx];

        // Stream D2Q9
        for (let k = 0; k < 9; k++) {
          const sx = x - CX[k];
          const sy = y - CY[k];
          if (sx >= 0 && sx < nx && sy >= 0 && sy < ny) {
            f[k * nCells + idx] = fNext[k * nCells + (sy * nx + sx)];
          } else {
            f[k * nCells + idx] = fNext[OPP[k] * nCells + idx];
          }
        }

        // Stream D2Q5 (outer ambient boundary theta = 0)
        for (let k = 0; k < 5; k++) {
          const sx = x - TX[k];
          const sy = y - TY[k];
          if (sx >= 0 && sx < nx && sy >= 0 && sy < ny) {
            g[k * nCells + idx] = gNext[k * nCells + (sy * nx + sx)];
          } else {
            g[k * nCells + idx] = 0.0;
          }
        }

        // Open Vent Pressure Boundary Conditions (Non-equilibrium extrapolation at rho = 1.0)
        if (cType === CELL_VENT) {
          const wallCells = Math.max(1, Math.round(12 / (this.enclosure.widthMm / nx)));
          let nxIn = 0;
          let nyIn = 0;
          let refX = x;
          let refY = y;

          if (x < wallCells) {
            nxIn = 1;
            refX = wallCells;
          } else if (x >= nx - wallCells) {
            nxIn = -1;
            refX = nx - wallCells - 1;
          } else if (y < wallCells) {
            nyIn = 1;
            refY = wallCells;
          } else if (y >= ny - wallCells) {
            nyIn = -1;
            refY = ny - wallCells - 1;
          }

          const refIdx = refY * nx + refX;
          if (refIdx !== idx) {
            // Smooth extrapolated velocity clamped softly to prevent corner spikes
            const uRefX = Math.max(-0.14, Math.min(0.14, this.ux[refIdx]));
            const uRefY = Math.max(-0.14, Math.min(0.14, this.uy[refIdx]));
            const rhoRef = Math.max(0.8, Math.min(1.2, this.rho[refIdx]));
            const uSq = 1.5 * (uRefX * uRefX + uRefY * uRefY);

            for (let k = 0; k < 9; k++) {
              const cu = 3.0 * (CX[k] * uRefX + CY[k] * uRefY);
              const fEqBound = W9[k] * 1.0 * (1.0 + cu + 0.5 * cu * cu - uSq);
              const fEqRef = W9[k] * rhoRef * (1.0 + cu + 0.5 * cu * cu - uSq);
              const fNonEq = f[k * nCells + refIdx] - fEqRef;
              f[k * nCells + idx] = fEqBound + 0.5 * fNonEq;
            }

            // Thermal inflow at T_amb (theta = 0) vs zero-gradient exhaust outflow
            const dotIn = uRefX * nxIn + uRefY * nyIn;
            const thetaBoundary = dotIn >= -0.001 ? 0.0 : Math.max(0, this.tempC[refIdx] - tAmb);
            for (let k = 0; k < 5; k++) {
              const cuT = 3.0 * (TX[k] * uRefX + TY[k] * uRefY);
              g[k * nCells + idx] = W5[k] * thetaBoundary * (1.0 + cuT);
            }
          }
        }
      }
    }

    this.stepCount++;
    this.simTimeSec += dtSec;

    if (computeResidual) {
      this.lastResidual = Math.sqrt(diffSq / Math.max(1e-8, velSqSum + 1e-6));
    }
  }

  public getTelemetry(): SolverTelemetry {
    const { nCells, tempC, ux, uy, cellType, compIndex } = this;
    let maxT = -Infinity;
    let minT = Infinity;
    let sumT = 0;
    let airCount = 0;
    let maxSpeedSq = 0;

    const compSum = new Float64Array(this.components.length);
    const compMax = new Float64Array(this.components.length).fill(-Infinity);
    const compCnt = new Uint32Array(this.components.length);

    for (let i = 0; i < nCells; i++) {
      const t = tempC[i];
      const ct = cellType[i];
      if (ct !== CELL_WALL) {
        if (t > maxT) maxT = t;
        if (t < minT) minT = t;
      }
      if (ct === CELL_FLUID || ct === CELL_LOUVER_POROUS) {
        sumT += t;
        airCount++;
        const sSq = ux[i] * ux[i] + uy[i] * uy[i];
        if (sSq > maxSpeedSq) maxSpeedSq = sSq;
      }
      const ci = compIndex[i];
      if (ci >= 0 && ci < this.components.length) {
        compSum[ci] += t;
        compCnt[ci]++;
        if (t > compMax[ci]) compMax[ci] = t;
      }
    }

    const componentTemps: Record<string, { avgTempC: number; maxTempC: number }> = {};
    for (let c = 0; c < this.components.length; c++) {
      const comp = this.components[c];
      if (compCnt[c] > 0) {
        componentTemps[comp.id] = {
          avgTempC: compSum[c] / compCnt[c],
          maxTempC: compMax[c],
        };
      }
    }

    const totalHeatW = this.components
      .filter((c) => c.visible)
      .reduce((acc, c) => acc + c.powerW, 0);

    const safeMinT = Number.isFinite(minT) ? minT : this.enclosure.ambientTempC;
    const safeMaxT = Number.isFinite(maxT) ? maxT : this.enclosure.ambientTempC;
    const avgT = airCount > 0 ? sumT / airCount : this.enclosure.ambientTempC;
    const maxSpeedMs = Math.sqrt(maxSpeedSq) * VEL_PHYS_SCALE;

    const dT = Math.max(0, safeMaxT - this.enclosure.ambientTempC);
    const heightM = this.enclosure.heightMm / 1000;
    const nuAir = 1.56e-5;
    const alphaAir = 2.2e-5;
    const betaAir = 1 / (this.enclosure.ambientTempC + 273.15);
    const ra = (9.81 * betaAir * dT * Math.pow(heightM, 3)) / (nuAir * alphaAir);

    return {
      step: this.stepCount,
      simTimeSec: this.simTimeSec,
      maxTempC: safeMaxT,
      minTempC: safeMinT,
      avgTempC: avgT,
      maxSpeedMs,
      totalHeatW,
      residual: this.lastResidual,
      rayleighNumber: ra,
      componentTemps,
    };
  }

  public sampleProbe(xMm: number, yMm: number, zMm: number): ProbeReading {
    const { nx, ny, enclosure } = this;
    const fx = Math.max(0, Math.min(nx - 1.001, (xMm / enclosure.widthMm) * nx - 0.5));
    const fy = Math.max(0, Math.min(ny - 1.001, (yMm / enclosure.heightMm) * ny - 0.5));

    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(nx - 1, x0 + 1);
    const y1 = Math.min(ny - 1, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;

    const i00 = y0 * nx + x0;
    const i10 = y0 * nx + x1;
    const i01 = y1 * nx + x0;
    const i11 = y1 * nx + x1;

    const bilerp = (arr: Float32Array) =>
      arr[i00] * (1 - tx) * (1 - ty) +
      arr[i10] * tx * (1 - ty) +
      arr[i01] * (1 - tx) * ty +
      arr[i11] * tx * ty;

    const tempC = bilerp(this.tempC);
    const uxMs = bilerp(this.ux) * VEL_PHYS_SCALE;
    const uyMs = bilerp(this.uy) * VEL_PHYS_SCALE;
    const speedMs = Math.hypot(uxMs, uyMs);

    const nearestIdx = Math.round(fy) * nx + Math.round(fx);
    const cType = this.cellType[nearestIdx];
    const cIdx = this.compIndex[nearestIdx];

    let zoneLabel = 'Air Cavity';
    if (cType === CELL_WALL) zoneLabel = 'Enclosure Wall';
    else if (cIdx >= 0 && this.components[cIdx]) {
      zoneLabel = this.components[cIdx].name;
    }

    return {
      active: true,
      xMm,
      yMm,
      zMm,
      tempC,
      uxMs,
      uyMs,
      speedMs,
      zoneLabel,
      cellType: cType,
    };
  }
}
