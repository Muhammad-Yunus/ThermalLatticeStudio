import {
  Box,
  Cpu,
  Fan,
  Flame,
  Grid,
  Grid3X3,
  Layers,
  Maximize2,
  MoveUpRight,
  Pause,
  Play,
  Thermometer,
  Wind,
  Zap,
} from 'lucide-react';
import type {
  ComponentPresetType,
  FieldMode,
  SolverTelemetry,
  ViewMode,
} from '../types/simulation';

interface RadialHudsAndSolveDockProps {
  isRunning: boolean;
  viewMode: ViewMode;
  fieldMode: FieldMode;
  showVectors: boolean;
  showStreamlines: boolean;
  showGrid: boolean;
  telemetry: SolverTelemetry;
  onToggleRun: () => void;
  onToggleInspector: () => void;
  onAddPreset: (type: ComponentPresetType) => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onChangeFieldMode: (mode: FieldMode) => void;
  onToggleVectors: () => void;
  onToggleStreamlines: () => void;
  onToggleGrid: () => void;
  onResetView: () => void;
}

export function RadialHudsAndSolveDock({
  isRunning,
  viewMode,
  fieldMode,
  showVectors,
  showStreamlines,
  showGrid,
  telemetry,
  onToggleRun,
  onToggleInspector,
  onAddPreset,
  onChangeViewMode,
  onChangeFieldMode,
  onToggleVectors,
  onToggleStreamlines,
  onToggleGrid,
  onResetView,
}: RadialHudsAndSolveDockProps) {
  const leftNodes: {
    type: ComponentPresetType;
    label: string;
    icon: React.ReactNode;
    angleDeg: number;
  }[] = [
    { type: 'psu_60w', label: 'PSU 60W', icon: <Zap className="w-3.5 h-3.5 text-amber-400" />, angleDeg: -90 },
    { type: 'vfd_inverter', label: 'VFD 4kW', icon: <Flame className="w-3.5 h-3.5 text-[#FF6B00]" />, angleDeg: -30 },
    { type: 'plc_controller', label: 'PLC', icon: <Cpu className="w-3.5 h-3.5 text-[#00E5FF]" />, angleDeg: 30 },
    { type: 'axial_fan', label: 'Fan', icon: <Fan className="w-3.5 h-3.5 text-cyan-300" />, angleDeg: 90 },
    { type: 'heatsink', label: 'Heatsink', icon: <Grid className="w-3.5 h-3.5 text-slate-300" />, angleDeg: 150 },
    { type: 'inlet_louver', label: 'Louver', icon: <Wind className="w-3.5 h-3.5 text-sky-400" />, angleDeg: 210 },
  ];

  const rightNodes: {
    label: string;
    active: boolean;
    icon: React.ReactNode;
    onClick: () => void;
    angleDeg: number;
  }[] = [
    {
      label: viewMode === '3d' ? 'Switch to 2D Slice' : 'Switch to 3D CHT',
      active: true,
      icon: viewMode === '3d' ? <Box className="w-3.5 h-3.5 text-[#00E5FF]" /> : <Layers className="w-3.5 h-3.5 text-[#00E5FF]" />,
      onClick: () => onChangeViewMode(viewMode === '3d' ? '2d' : '3d'),
      angleDeg: -90,
    },
    {
      label: fieldMode === 'temperature' ? 'Show Velocity Field' : 'Show Temperature Field',
      active: fieldMode === 'temperature',
      icon: <Thermometer className="w-3.5 h-3.5" />,
      onClick: () => onChangeFieldMode(fieldMode === 'temperature' ? 'velocity' : 'temperature'),
      angleDeg: -30,
    },
    {
      label: 'Toggle Streamlines',
      active: showStreamlines,
      icon: <Wind className="w-3.5 h-3.5" />,
      onClick: onToggleStreamlines,
      angleDeg: 30,
    },
    {
      label: 'Toggle Velocity Vectors',
      active: showVectors,
      icon: <MoveUpRight className="w-3.5 h-3.5" />,
      onClick: onToggleVectors,
      angleDeg: 90,
    },
    {
      label: 'Toggle Grid',
      active: showGrid,
      icon: <Grid3X3 className="w-3.5 h-3.5" />,
      onClick: onToggleGrid,
      angleDeg: 150,
    },
    {
      label: 'Fit View',
      active: false,
      icon: <Maximize2 className="w-3.5 h-3.5" />,
      onClick: onResetView,
      angleDeg: 210,
    },
  ];

  const radius = 29;

  return (
    <>
      {/* Bottom-Left Radial Component Dial */}
      <div className="absolute bottom-3 left-3 z-20 select-none">
        <div className="relative w-[84px] h-[84px] rounded-full bg-[#191C23]/92 border border-[#343944]">
          <button
            type="button"
            title="Toggle Properties HUD"
            onClick={onToggleInspector}
            className="absolute inset-[24px] rounded-full bg-[#111318] border border-[#2A2F3A] hover:border-[#00E5FF] flex items-center justify-center cursor-pointer transition-colors"
          >
            <span className="text-[8px] font-mono text-slate-300">PROP</span>
          </button>
          {leftNodes.map((n) => {
            const rad = (n.angleDeg * Math.PI) / 180;
            const x = 42 + Math.cos(rad) * radius - 11;
            const y = 42 + Math.sin(rad) * radius - 11;
            return (
              <button
                key={n.type}
                type="button"
                title={`Add ${n.label}`}
                onClick={() => onAddPreset(n.type)}
                style={{ left: `${x}px`, top: `${y}px` }}
                className="absolute w-[22px] h-[22px] rounded-full flex items-center justify-center hover:bg-[#2A2F3A] transition-colors cursor-pointer"
              >
                {n.icon}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom-Center Hexagonal Solve Gauge + Beveled Orange Primary Action */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 select-none">
        <button
          type="button"
          title="Toggle Solver Run / Pause"
          onClick={onToggleRun}
          className="relative w-[68px] h-[58px] flex items-center justify-center cursor-pointer"
        >
          <svg width="68" height="58" viewBox="0 0 68 58" className="block">
            <polygon
              points="18,3 50,3 64,29 50,55 18,55 4,29"
              fill="rgba(20, 22, 28, 0.9)"
              stroke="#323743"
              strokeWidth="1.5"
            />
            <polygon
              points="20,6 48,6 60,29 48,52 20,52 8,29"
              fill="none"
              stroke={isRunning ? '#10B981' : '#64748B'}
              strokeWidth="1.5"
              strokeDasharray={isRunning ? '140' : '6 4'}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center font-mono tabular-nums leading-tight">
            <span className="text-[11px] font-semibold text-slate-100">
              {telemetry.maxTempC.toFixed(1)}°
            </span>
            <span className="text-[9px] text-[#00E5FF]">
              #{telemetry.step}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleRun}
          style={{
            clipPath: 'polygon(8% 0%, 92% 0%, 100% 100%, 0% 100%)',
          }}
          className={`px-7 py-1.5 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
            isRunning
              ? 'bg-[#E67E22] hover:bg-[#F39C12] text-[#0B0E14]'
              : 'bg-[#FF6B00] hover:bg-[#FF8533] text-[#0B0E14]'
          }`}
        >
          {isRunning ? (
            <>
              <Pause className="w-3 h-3 fill-current" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="w-3 h-3 fill-current" />
              <span>Simulate</span>
            </>
          )}
        </button>
      </div>

      {/* Bottom-Right Radial Display Dial + Triad */}
      <div className="absolute bottom-3 right-3 z-20 flex items-end gap-2.5 select-none">
        <button
          type="button"
          title="Reset Camera / Fit View"
          onClick={onResetView}
          className="mb-1 cursor-pointer hover:opacity-85 transition-opacity"
        >
          <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
            <line x1="14" y1="22" x2="29" y2="22" stroke="#EF4444" strokeWidth="1.5" />
            <line x1="14" y1="22" x2="14" y2="6" stroke="#22C55E" strokeWidth="1.5" />
            <line x1="14" y1="22" x2="5" y2="30" stroke="#3B82F6" strokeWidth="1.5" />
            <text x="30" y="25" fill="#EF4444" fontSize="8" fontFamily="JetBrains Mono, monospace">X</text>
            <text x="11" y="6" fill="#22C55E" fontSize="8" fontFamily="JetBrains Mono, monospace">Y</text>
            <text x="1" y="34" fill="#3B82F6" fontSize="8" fontFamily="JetBrains Mono, monospace">Z</text>
          </svg>
        </button>

        <div className="relative w-[84px] h-[84px] rounded-full bg-[#191C23]/92 border border-[#343944]">
          <button
            type="button"
            title="Toggle 2D / 3D Mode"
            onClick={() => onChangeViewMode(viewMode === '3d' ? '2d' : '3d')}
            className="absolute inset-[24px] rounded-full bg-[#111318] border border-[#2A2F3A] hover:border-[#00E5FF] flex items-center justify-center cursor-pointer transition-colors"
          >
            <span className="text-[8px] font-mono text-[#00E5FF]">
              {viewMode.toUpperCase()}
            </span>
          </button>
          {rightNodes.map((n) => {
            const rad = (n.angleDeg * Math.PI) / 180;
            const x = 42 + Math.cos(rad) * radius - 11;
            const y = 42 + Math.sin(rad) * radius - 11;
            return (
              <button
                key={n.label}
                type="button"
                title={n.label}
                onClick={n.onClick}
                style={{ left: `${x}px`, top: `${y}px` }}
                className={`absolute w-[22px] h-[22px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  n.active
                    ? 'text-[#00E5FF] hover:bg-[#2A2F3A]'
                    : 'text-slate-400 hover:bg-[#2A2F3A] hover:text-white'
                }`}
              >
                {n.icon}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
