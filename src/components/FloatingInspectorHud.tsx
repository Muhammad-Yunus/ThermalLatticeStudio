import { Eye, EyeOff, Trash2, X } from 'lucide-react';
import type {
  EnclosureConfig,
  FanDirection,
  LbmParameters,
  PanelComponent,
  SolverTelemetry,
} from '../types/simulation';

interface FloatingInspectorHudProps {
  open: boolean;
  mode: 'selection' | 'lbm';
  enclosure: EnclosureConfig;
  selectedComponent: PanelComponent | null;
  lbmParams: LbmParameters;
  telemetry: SolverTelemetry;
  onSwitchMode: (mode: 'selection' | 'lbm') => void;
  onClose: () => void;
  onUpdateComponent: (id: string, patch: Partial<PanelComponent>) => void;
  onToggleVisibility: (id: string) => void;
  onDeleteComponent: (id: string) => void;
  onUpdateEnclosure: (patch: Partial<EnclosureConfig>) => void;
  onUpdateLbmParams: (patch: Partial<LbmParameters>) => void;
}

export function FloatingInspectorHud({
  open,
  mode,
  enclosure,
  selectedComponent,
  lbmParams,
  telemetry,
  onSwitchMode,
  onClose,
  onUpdateComponent,
  onToggleVisibility,
  onDeleteComponent,
  onUpdateEnclosure,
  onUpdateLbmParams,
}: FloatingInspectorHudProps) {
  if (!open) return null;

  return (
    <div className="absolute bottom-28 left-3 z-30 w-[264px] bg-[#191C23]/95 border border-[#323743] rounded-[2px] text-xs select-none">
      {/* Compact Header */}
      <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[#2C313B] bg-[#1E2129]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSwitchMode('selection')}
            className={`px-2 py-0.5 rounded-[2px] text-[10px] font-medium transition-colors cursor-pointer ${
              mode === 'selection'
                ? 'bg-[#2C313C] text-[#00E5FF]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {selectedComponent ? 'Component' : 'Enclosure'}
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('lbm')}
            className={`px-2 py-0.5 rounded-[2px] text-[10px] font-medium transition-colors cursor-pointer ${
              mode === 'lbm'
                ? 'bg-[#2C313C] text-[#00E5FF]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            LBM Solver
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
          title="Close HUD"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="p-2.5 space-y-2.5 max-h-[300px] overflow-y-auto">
        {mode === 'selection' && selectedComponent ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-100 truncate">
                {selectedComponent.name}
              </span>
              {telemetry.componentTemps[selectedComponent.id] && (
                <span className="text-[11px] font-mono tabular-nums text-[#F59E0B] shrink-0">
                  {telemetry.componentTemps[selectedComponent.id].maxTempC.toFixed(1)} °C
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              <label className="block">
                <span className="text-[10px] text-slate-400">X</span>
                <input
                  type="number"
                  value={Math.round(selectedComponent.xMm)}
                  min={0}
                  max={enclosure.widthMm - selectedComponent.widthMm}
                  onChange={(e) =>
                    onUpdateComponent(selectedComponent.id, {
                      xMm: Math.max(
                        0,
                        Math.min(
                          enclosure.widthMm - selectedComponent.widthMm,
                          Number(e.target.value) || 0
                        )
                      ),
                    })
                  }
                  className="mt-0.5 w-full bg-[#111318] border border-[#2C313B] focus:border-[#00E5FF] rounded-[2px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-100 outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-slate-400">Y</span>
                <input
                  type="number"
                  value={Math.round(selectedComponent.yMm)}
                  min={0}
                  max={enclosure.heightMm - selectedComponent.heightMm}
                  onChange={(e) =>
                    onUpdateComponent(selectedComponent.id, {
                      yMm: Math.max(
                        0,
                        Math.min(
                          enclosure.heightMm - selectedComponent.heightMm,
                          Number(e.target.value) || 0
                        )
                      ),
                    })
                  }
                  className="mt-0.5 w-full bg-[#111318] border border-[#2C313B] focus:border-[#00E5FF] rounded-[2px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-100 outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-slate-400">W</span>
                <input
                  type="number"
                  value={Math.round(selectedComponent.widthMm)}
                  min={16}
                  max={400}
                  onChange={(e) =>
                    onUpdateComponent(selectedComponent.id, {
                      widthMm: Math.max(16, Math.min(400, Number(e.target.value) || 20)),
                    })
                  }
                  className="mt-0.5 w-full bg-[#111318] border border-[#2C313B] focus:border-[#00E5FF] rounded-[2px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-100 outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-slate-400">H</span>
                <input
                  type="number"
                  value={Math.round(selectedComponent.heightMm)}
                  min={16}
                  max={400}
                  onChange={(e) =>
                    onUpdateComponent(selectedComponent.id, {
                      heightMm: Math.max(16, Math.min(400, Number(e.target.value) || 20)),
                    })
                  }
                  className="mt-0.5 w-full bg-[#111318] border border-[#2C313B] focus:border-[#00E5FF] rounded-[2px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-100 outline-none"
                />
              </label>
            </div>

            {selectedComponent.type !== 'inlet_louver' && (
              <div>
                <div className="flex items-center justify-between text-[10px] mb-1">
                  <span className="text-slate-400">Heat Power</span>
                  <span className="font-mono tabular-nums text-slate-100">
                    {selectedComponent.powerW.toFixed(0)} W
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={250}
                  step={1}
                  value={selectedComponent.powerW}
                  onChange={(e) =>
                    onUpdateComponent(selectedComponent.id, {
                      powerW: Number(e.target.value),
                    })
                  }
                  className="w-full studio-slider"
                />
              </div>
            )}

            {selectedComponent.type === 'axial_fan' && (
              <div className="space-y-2">
                <div>
                  <div className="flex items-center justify-between text-[10px] mb-1">
                    <span className="text-slate-400">Fan Speed</span>
                    <span className="font-mono tabular-nums text-[#00E5FF]">
                      {selectedComponent.fanVelocityMs.toFixed(1)} m/s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={4.5}
                    step={0.1}
                    value={selectedComponent.fanVelocityMs}
                    onChange={(e) =>
                      onUpdateComponent(selectedComponent.id, {
                        fanVelocityMs: Number(e.target.value),
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>
                <div className="grid grid-cols-4 gap-1 bg-[#111318] p-0.5 rounded-[2px] border border-[#2C313B]">
                  {(['up', 'down', 'left', 'right'] as FanDirection[]).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() =>
                        onUpdateComponent(selectedComponent.id, { fanDirection: dir })
                      }
                      className={`py-0.5 text-[10px] capitalize rounded-[2px] cursor-pointer ${
                        selectedComponent.fanDirection === dir
                          ? 'bg-[#2C313C] text-[#00E5FF]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedComponent.type !== 'inlet_louver' &&
              selectedComponent.type !== 'axial_fan' && (
                <div>
                  <div className="flex items-center justify-between text-[10px] mb-1">
                    <span className="text-slate-400">Conductivity k</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {selectedComponent.conductivityWmK.toFixed(0)} W/m·K
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={240}
                    step={5}
                    value={selectedComponent.conductivityWmK}
                    onChange={(e) =>
                      onUpdateComponent(selectedComponent.id, {
                        conductivityWmK: Number(e.target.value),
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              )}

            {/* Component Suppress / Delete Actions */}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#2C313B]">
              <button
                type="button"
                onClick={() => onToggleVisibility(selectedComponent.id)}
                className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-[2px] bg-[#111318] border border-[#2C313B] hover:border-[#00E5FF]/50 text-[10px] text-slate-300 hover:text-white cursor-pointer"
              >
                {selectedComponent.visible ? (
                  <>
                    <EyeOff className="w-3 h-3" />
                    <span>Suppress</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3 h-3 text-[#00E5FF]" />
                    <span>Activate</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onDeleteComponent(selectedComponent.id)}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-[2px] bg-[#111318] border border-[#2C313B] hover:border-rose-500/60 text-[10px] text-slate-300 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete</span>
              </button>
            </div>
          </>
        ) : mode === 'selection' ? (
          <>
            <div className="grid grid-cols-3 gap-1.5">
              <label className="block">
                <span className="text-[10px] text-slate-400">W (mm)</span>
                <input
                  type="number"
                  value={enclosure.widthMm}
                  min={300}
                  max={1200}
                  step={20}
                  onChange={(e) =>
                    onUpdateEnclosure({
                      widthMm: Math.max(300, Math.min(1200, Number(e.target.value) || 600)),
                    })
                  }
                  className="mt-0.5 w-full bg-[#111318] border border-[#2C313B] focus:border-[#00E5FF] rounded-[2px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-100 outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-slate-400">H (mm)</span>
                <input
                  type="number"
                  value={enclosure.heightMm}
                  min={300}
                  max={1400}
                  step={20}
                  onChange={(e) =>
                    onUpdateEnclosure({
                      heightMm: Math.max(300, Math.min(1400, Number(e.target.value) || 800)),
                    })
                  }
                  className="mt-0.5 w-full bg-[#111318] border border-[#2C313B] focus:border-[#00E5FF] rounded-[2px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-100 outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-slate-400">D (mm)</span>
                <input
                  type="number"
                  value={enclosure.depthMm}
                  min={120}
                  max={600}
                  step={10}
                  onChange={(e) =>
                    onUpdateEnclosure({
                      depthMm: Math.max(120, Math.min(600, Number(e.target.value) || 250)),
                    })
                  }
                  className="mt-0.5 w-full bg-[#111318] border border-[#2C313B] focus:border-[#00E5FF] rounded-[2px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-100 outline-none"
                />
              </label>
            </div>
            <div>
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="text-slate-400">Ambient T_amb</span>
                <span className="font-mono tabular-nums text-slate-100">
                  {enclosure.ambientTempC.toFixed(1)} °C
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={45}
                step={0.5}
                value={enclosure.ambientTempC}
                onChange={(e) =>
                  onUpdateEnclosure({ ambientTempC: Number(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="text-slate-400">Wall Convection h</span>
                <span className="font-mono tabular-nums text-slate-100">
                  {enclosure.wallTransferCoeff.toFixed(0)} W/m²·K
                </span>
              </div>
              <input
                type="range"
                min={4}
                max={35}
                step={1}
                value={enclosure.wallTransferCoeff}
                onChange={(e) =>
                  onUpdateEnclosure({ wallTransferCoeff: Number(e.target.value) })
                }
                className="w-full studio-slider"
              />
            </div>
          </>
        ) : (
          <>
            <div className="bg-[#111318] border border-[#2C313B] rounded-[2px] p-2 grid grid-cols-2 gap-1 text-[10px] font-mono tabular-nums">
              <span className="text-slate-400">Grid: {lbmParams.nx}×{lbmParams.ny}</span>
              <span className="text-slate-300 text-right">Δx: {lbmParams.dxMm.toFixed(2)} mm</span>
              <span className="text-slate-400">τ_f: {lbmParams.tauFluid.toFixed(3)}</span>
              <span className="text-slate-300 text-right">Pr: {lbmParams.prandtl.toFixed(2)}</span>
            </div>
            <div>
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="text-slate-400">Relaxation τ_f</span>
                <span className="font-mono tabular-nums text-[#00E5FF]">
                  {lbmParams.tauFluid.toFixed(3)}
                </span>
              </div>
              <input
                type="range"
                min={0.56}
                max={1.1}
                step={0.01}
                value={lbmParams.tauFluid}
                onChange={(e) => onUpdateLbmParams({ tauFluid: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="text-slate-400">Thermal τ_g</span>
                <span className="font-mono tabular-nums text-[#00E5FF]">
                  {lbmParams.tauThermal.toFixed(3)}
                </span>
              </div>
              <input
                type="range"
                min={0.58}
                max={1.25}
                step={0.01}
                value={lbmParams.tauThermal}
                onChange={(e) => onUpdateLbmParams({ tauThermal: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-[10px] mb-1">
                <span className="text-slate-400">Steps / Frame</span>
                <span className="font-mono tabular-nums text-slate-100">
                  {lbmParams.stepsPerFrame}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                step={1}
                value={lbmParams.stepsPerFrame}
                onChange={(e) => onUpdateLbmParams({ stepsPerFrame: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
