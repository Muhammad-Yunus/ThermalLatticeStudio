import {
  Box,
  ChevronDown,
  ChevronRight,
  Cpu,
  Eye,
  EyeOff,
  Fan,
  Flame,
  Grid,
  Thermometer,
  Trash2,
  Wind,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import type {
  ComponentPresetType,
  EnclosureConfig,
  LbmParameters,
  PanelComponent,
  SolverTelemetry,
} from '../types/simulation';

interface FloatingPhysicsTreeProps {
  scenarioName: string;
  enclosure: EnclosureConfig;
  lbmParams: LbmParameters;
  components: PanelComponent[];
  componentTemps: Record<string, { avgTempC: number; maxTempC: number }>;
  telemetry: SolverTelemetry;
  selectedId: string | 'enclosure' | null;
  onSelect: (id: string | 'enclosure') => void;
  onToggleVisibility: (id: string) => void;
  onDeleteComponent: (id: string) => void;
  onOpenLbmInspector: () => void;
}

function getTreeIcon(type: ComponentPresetType) {
  switch (type) {
    case 'psu_60w':
      return <Zap className="w-3 h-3 text-amber-400 shrink-0" />;
    case 'vfd_inverter':
      return <Flame className="w-3 h-3 text-[#FF6B00] shrink-0" />;
    case 'plc_controller':
      return <Cpu className="w-3 h-3 text-[#00E5FF] shrink-0" />;
    case 'axial_fan':
      return <Fan className="w-3 h-3 text-cyan-300 shrink-0" />;
    case 'heatsink':
      return <Grid className="w-3 h-3 text-slate-300 shrink-0" />;
    case 'inlet_louver':
      return <Wind className="w-3 h-3 text-sky-400 shrink-0" />;
  }
}

export function FloatingPhysicsTree({
  scenarioName,
  enclosure,
  lbmParams,
  components,
  componentTemps,
  telemetry,
  selectedId,
  onSelect,
  onToggleVisibility,
  onDeleteComponent,
  onOpenLbmInspector,
}: FloatingPhysicsTreeProps) {
  const [geomOpen, setGeomOpen] = useState(true);
  const [physicsOpen, setPhysicsOpen] = useState(true);
  const [heatOpen, setHeatOpen] = useState(true);
  const [flowOpen, setFlowOpen] = useState(true);

  const heatComponents = components.filter(
    (c) => c.type !== 'axial_fan' && c.type !== 'inlet_louver'
  );
  const flowComponents = components.filter(
    (c) => c.type === 'axial_fan' || c.type === 'inlet_louver'
  );

  return (
    <aside className="absolute top-3 left-3 z-20 w-[264px] max-h-[calc(100%-128px)] overflow-y-auto select-none pointer-events-auto pr-1">
      {/* Root Assembly Node */}
      <div className="flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-semibold text-slate-100">
        <Box className="w-3.5 h-3.5 text-[#00E5FF] shrink-0" />
        <span className="truncate">{scenarioName}</span>
      </div>

      <div className="pl-2 space-y-0.5 text-[11px]">
        {/* Geometry / Enclosure Branch */}
        <button
          type="button"
          onClick={() => setGeomOpen((v) => !v)}
          className="w-full flex items-center gap-1 px-1 py-0.5 text-slate-300 hover:text-white cursor-pointer"
        >
          {geomOpen ? (
            <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 text-slate-500 shrink-0" />
          )}
          <span className="font-medium">Geometry</span>
        </button>

        {geomOpen && (
          <div className="pl-3.5 space-y-0.5">
            <button
              type="button"
              onClick={() => onSelect('enclosure')}
              className={`w-full flex items-center justify-between gap-2 px-1.5 py-0.5 rounded-[2px] text-left transition-colors cursor-pointer ${
                selectedId === 'enclosure'
                  ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span className="truncate">Enclosure Cavity</span>
              <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                {enclosure.widthMm}×{enclosure.heightMm}
              </span>
            </button>
          </div>
        )}

        {/* Physics / LBM Branch */}
        <button
          type="button"
          onClick={() => setPhysicsOpen((v) => !v)}
          className="w-full flex items-center gap-1 px-1 py-0.5 text-slate-300 hover:text-white cursor-pointer mt-1"
        >
          {physicsOpen ? (
            <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 text-slate-500 shrink-0" />
          )}
          <span className="font-medium">Physics (LBM CHT)</span>
        </button>

        {physicsOpen && (
          <div className="pl-3 space-y-0.5">
            {/* Fluid & Thermal Domain Summary */}
            <button
              type="button"
              onClick={onOpenLbmInspector}
              className="w-full flex items-center justify-between gap-2 px-1.5 py-0.5 rounded-[2px] text-slate-300 hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Thermometer className="w-3 h-3 text-[#00E5FF] shrink-0" />
                <span>Air · T_amb {enclosure.ambientTempC.toFixed(0)}°C</span>
              </span>
              <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                τ {lbmParams.tauFluid.toFixed(2)}
              </span>
            </button>

            {/* Heat Sources & Solid Conductors */}
            <button
              type="button"
              onClick={() => setHeatOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-1 px-1 py-0.5 text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1">
                {heatOpen ? (
                  <ChevronDown className="w-3 h-3 shrink-0" />
                ) : (
                  <ChevronRight className="w-3 h-3 shrink-0" />
                )}
                <span>Thermal Components</span>
              </span>
              <span className="text-[10px] font-mono tabular-nums">
                {telemetry.totalHeatW.toFixed(0)}W
              </span>
            </button>

            {heatOpen && (
              <div className="pl-3 space-y-0.5">
                {heatComponents.map((comp) => {
                  const isSel = selectedId === comp.id;
                  const tMax = componentTemps[comp.id]?.maxTempC;
                  return (
                    <div
                      key={comp.id}
                      onClick={() => onSelect(comp.id)}
                      className={`group flex items-center justify-between gap-1 px-1.5 py-0.5 rounded-[2px] transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-[#00E5FF]/15 text-white'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      } ${!comp.visible ? 'opacity-45' : ''}`}
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0 flex-1">
                        {getTreeIcon(comp.type)}
                        <span className="truncate">{comp.name}</span>
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                        {comp.powerW}W
                        {tMax !== undefined && comp.visible ? (
                          <span
                            className={
                              tMax >= 70 ? ' text-[#FF6B00] ml-1' : ' text-slate-300 ml-1'
                            }
                          >
                            {tMax.toFixed(1)}°
                          </span>
                        ) : null}
                      </span>
                      <span className="hidden group-hover:inline-flex items-center gap-0.5 ml-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleVisibility(comp.id);
                          }}
                          className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                          title={comp.visible ? 'Suppress' : 'Activate'}
                        >
                          {comp.visible ? (
                            <Eye className="w-2.5 h-2.5" />
                          ) : (
                            <EyeOff className="w-2.5 h-2.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteComponent(comp.id);
                          }}
                          className="p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Flow Boundaries (Fans & Louvers) */}
            <button
              type="button"
              onClick={() => setFlowOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-1 px-1 py-0.5 text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1">
                {flowOpen ? (
                  <ChevronDown className="w-3 h-3 shrink-0" />
                ) : (
                  <ChevronRight className="w-3 h-3 shrink-0" />
                )}
                <span>Flow Boundaries</span>
              </span>
              <span className="text-[10px] font-mono tabular-nums">
                {flowComponents.length}
              </span>
            </button>

            {flowOpen && (
              <div className="pl-3 space-y-0.5">
                {flowComponents.map((comp) => {
                  const isSel = selectedId === comp.id;
                  return (
                    <div
                      key={comp.id}
                      onClick={() => onSelect(comp.id)}
                      className={`group flex items-center justify-between gap-1 px-1.5 py-0.5 rounded-[2px] transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-[#00E5FF]/15 text-white'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      } ${!comp.visible ? 'opacity-45' : ''}`}
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0 flex-1">
                        {getTreeIcon(comp.type)}
                        <span className="truncate">{comp.name}</span>
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-[#00E5FF] shrink-0">
                        {comp.type === 'axial_fan'
                          ? `${comp.fanVelocityMs.toFixed(1)} m/s`
                          : 'Ambient'}
                      </span>
                      <span className="hidden group-hover:inline-flex items-center gap-0.5 ml-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleVisibility(comp.id);
                          }}
                          className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                          title={comp.visible ? 'Suppress' : 'Activate'}
                        >
                          {comp.visible ? (
                            <Eye className="w-2.5 h-2.5" />
                          ) : (
                            <EyeOff className="w-2.5 h-2.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteComponent(comp.id);
                          }}
                          className="p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
