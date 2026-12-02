import {
  Box,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Fan,
  Flame,
  Grid,
  Grid3X3,
  Layers,
  Maximize2,
  MoveUpRight,
  RotateCcw,
  SlidersHorizontal,
  Thermometer,
  Trash2,
  Wind,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { SCENARIO_PRESETS } from '../data/presets';
import type {
  ColormapName,
  ComponentPresetType,
  EnclosureConfig,
  FieldMode,
  LbmParameters,
  PanelComponent,
  ViewMode,
} from '../types/simulation';

export type CameraPreset = 'iso' | 'front' | 'side' | 'top';

interface TopRibbonProps {
  activeScenarioId: string;
  viewMode: ViewMode;
  fieldMode: FieldMode;
  colormap: ColormapName;
  showVectors: boolean;
  showStreamlines: boolean;
  showGrid: boolean;
  sliceZMm: number;
  enclosure: EnclosureConfig;
  selectedComponent: PanelComponent | null;
  lbmParams: LbmParameters;
  inspectorOpen: boolean;
  onSelectScenario: (scenarioId: string) => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onChangeFieldMode: (mode: FieldMode) => void;
  onChangeColormap: (cmap: ColormapName) => void;
  onToggleVectors: () => void;
  onToggleStreamlines: () => void;
  onToggleGrid: () => void;
  onChangeSliceZ: (zMm: number) => void;
  onAddPreset: (type: ComponentPresetType) => void;
  onUpdateEnclosure: (patch: Partial<EnclosureConfig>) => void;
  onUpdateLbmParams: (patch: Partial<LbmParameters>) => void;
  onToggleVisibility: (id: string) => void;
  onDeleteComponent: (id: string) => void;
  onOpenLbmInspector: () => void;
  onResetField: () => void;
  onResetView: () => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onToggleInspector: () => void;
  onExportCsv: () => void;
}

type RibbonTab = 'design' | 'simulation' | 'display';

export function TopRibbon({
  activeScenarioId,
  viewMode,
  fieldMode,
  colormap,
  showVectors,
  showStreamlines,
  showGrid,
  sliceZMm,
  enclosure,
  selectedComponent,
  lbmParams,
  inspectorOpen,
  onSelectScenario,
  onChangeViewMode,
  onChangeFieldMode,
  onChangeColormap,
  onToggleVectors,
  onToggleStreamlines,
  onToggleGrid,
  onChangeSliceZ,
  onAddPreset,
  onUpdateEnclosure,
  onUpdateLbmParams,
  onToggleVisibility,
  onDeleteComponent,
  onOpenLbmInspector,
  onResetField,
  onResetView,
  onSelectCameraPreset,
  onToggleInspector,
  onExportCsv,
}: TopRibbonProps) {
  const [activeTab, setActiveTab] = useState<RibbonTab>('simulation');

  const cycleResolution = () => {
    const order: LbmParameters['gridResolution'][] = ['coarse', 'medium', 'fine'];
    const next = order[(order.indexOf(lbmParams.gridResolution) + 1) % order.length];
    onUpdateLbmParams({ gridResolution: next });
  };

  const renderViewportGroup = () => (
    <div className="flex flex-col justify-between py-1 pr-3 border-r border-[#333843] shrink-0">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChangeViewMode('3d')}
          className={`flex flex-col items-center justify-center px-2 py-1 rounded-[2px] transition-colors cursor-pointer ${
            viewMode === '3d'
              ? 'bg-[#2E3440] text-[#00E5FF]'
              : 'text-slate-300 hover:bg-[#2A2E38]'
          }`}
        >
          <Box className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] leading-none whitespace-nowrap">3D CHT</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeViewMode('2d')}
          className={`flex flex-col items-center justify-center px-2 py-1 rounded-[2px] transition-colors cursor-pointer ${
            viewMode === '2d'
              ? 'bg-[#2E3440] text-[#00E5FF]'
              : 'text-slate-300 hover:bg-[#2A2E38]'
          }`}
        >
          <Layers className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] leading-none whitespace-nowrap">2D Slice</span>
        </button>
        <button
          type="button"
          onClick={onResetView}
          className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-300 hover:bg-[#2A2E38] transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] leading-none whitespace-nowrap">Fit</span>
        </button>
      </div>
      <div className="text-[9px] text-slate-500 text-center leading-none">Viewport</div>
    </div>
  );

  const renderComponentsGroup = () => (
    <div className="flex flex-col justify-between py-1 px-3 border-r border-[#333843] shrink-0">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onAddPreset('psu_60w')}
          title="Add DIN-Rail PSU 60W (18 W)"
          className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-200 hover:bg-[#2A2E38] hover:text-white transition-colors cursor-pointer"
        >
          <Zap className="w-4 h-4 mb-0.5 text-amber-400" />
          <span className="text-[10px] leading-none whitespace-nowrap">PSU 60W</span>
        </button>
        <button
          type="button"
          onClick={() => onAddPreset('vfd_inverter')}
          title="Add VFD Inverter 4kW (115 W)"
          className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-200 hover:bg-[#2A2E38] hover:text-white transition-colors cursor-pointer"
        >
          <Flame className="w-4 h-4 mb-0.5 text-[#FF6B00]" />
          <span className="text-[10px] leading-none whitespace-nowrap">VFD 4kW</span>
        </button>
        <button
          type="button"
          onClick={() => onAddPreset('plc_controller')}
          title="Add PLC Controller (22 W)"
          className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-200 hover:bg-[#2A2E38] hover:text-white transition-colors cursor-pointer"
        >
          <Cpu className="w-4 h-4 mb-0.5 text-[#00E5FF]" />
          <span className="text-[10px] leading-none whitespace-nowrap">PLC</span>
        </button>
        <button
          type="button"
          onClick={() => onAddPreset('axial_fan')}
          title="Add Axial Exhaust Fan (2.4 m/s)"
          className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-200 hover:bg-[#2A2E38] hover:text-white transition-colors cursor-pointer"
        >
          <Fan className="w-4 h-4 mb-0.5 text-cyan-300" />
          <span className="text-[10px] leading-none whitespace-nowrap">Axial Fan</span>
        </button>
        <button
          type="button"
          onClick={() => onAddPreset('heatsink')}
          title="Add Al Extruded Heatsink"
          className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-200 hover:bg-[#2A2E38] hover:text-white transition-colors cursor-pointer"
        >
          <Grid className="w-4 h-4 mb-0.5 text-slate-300" />
          <span className="text-[10px] leading-none whitespace-nowrap">Heatsink</span>
        </button>
        <button
          type="button"
          onClick={() => onAddPreset('inlet_louver')}
          title="Add Inlet Louver Vent"
          className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-200 hover:bg-[#2A2E38] hover:text-white transition-colors cursor-pointer"
        >
          <Wind className="w-4 h-4 mb-0.5 text-sky-400" />
          <span className="text-[10px] leading-none whitespace-nowrap">Louver</span>
        </button>
      </div>
      <div className="text-[9px] text-slate-500 text-center leading-none">
        Panel Components
      </div>
    </div>
  );

  const renderResultsGroup = () => (
    <div className="flex flex-col justify-between py-1 px-3 border-r border-[#333843] shrink-0">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() =>
            onChangeFieldMode(
              fieldMode === 'temperature' ? 'velocity' : 'temperature'
            )
          }
          className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] bg-[#2E3440] text-[#00E5FF] transition-colors cursor-pointer"
        >
          <Thermometer className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] leading-none whitespace-nowrap">
            {fieldMode === 'temperature' ? 'Temp °C' : 'Vel m/s'}
          </span>
        </button>

        <div className="flex flex-col gap-0.5 px-1">
          <div className="flex items-center gap-0.5">
            {(['jet', 'inferno', 'viridis'] as ColormapName[]).map((cm) => (
              <button
                key={cm}
                type="button"
                onClick={() => onChangeColormap(cm)}
                className={`px-1.5 py-0.5 rounded-[2px] text-[10px] capitalize transition-colors cursor-pointer ${
                  colormap === cm
                    ? 'bg-[#2E3440] text-[#00E5FF] font-medium'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cm}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onToggleStreamlines}
              className={`px-1.5 py-0.5 rounded-[2px] text-[10px] transition-colors cursor-pointer ${
                showStreamlines
                  ? 'bg-[#2E3440] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Flow
            </button>
            <button
              type="button"
              onClick={onToggleVectors}
              className={`px-1.5 py-0.5 rounded-[2px] text-[10px] transition-colors cursor-pointer ${
                showVectors
                  ? 'bg-[#2E3440] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Vectors
            </button>
            <button
              type="button"
              onClick={onToggleGrid}
              className={`px-1.5 py-0.5 rounded-[2px] text-[10px] transition-colors cursor-pointer ${
                showGrid
                  ? 'bg-[#2E3440] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Grid
            </button>
          </div>
        </div>
      </div>
      <div className="text-[9px] text-slate-500 text-center leading-none">
        Results &amp; Contours
      </div>
    </div>
  );

  const renderSectionCameraGroup = () => (
    <div className="flex flex-col justify-between py-1 px-3 shrink-0">
      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-slate-400 whitespace-nowrap">
            Z-Slice
          </span>
          <input
            type="range"
            min={20}
            max={Math.max(40, enclosure.depthMm - 20)}
            step={5}
            value={sliceZMm}
            onChange={(e) => onChangeSliceZ(Number(e.target.value))}
            className="w-16 studio-slider"
          />
          <span className="text-[10px] font-mono tabular-nums text-[#00E5FF] w-10">
            {sliceZMm}mm
          </span>
        </div>

        {viewMode === '3d' && (
          <div className="flex items-center gap-0.5 border-l border-[#333843] pl-2">
            {(['iso', 'front', 'side', 'top'] as CameraPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onSelectCameraPreset(p)}
                className="px-1.5 py-1 rounded-[2px] text-[10px] text-slate-300 hover:bg-[#2A2E38] hover:text-[#00E5FF] capitalize transition-colors cursor-pointer"
              >
                {p}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="text-[9px] text-slate-500 text-center leading-none">
        Section &amp; Camera
      </div>
    </div>
  );

  return (
    <header className="shrink-0 select-none bg-[#1B1D22] border-b border-[#2F333C] z-30">
      {/* Row 1: Title & Tab Strip (28px, dark graphite) */}
      <div className="h-7 px-3 flex items-center justify-between bg-[#16181D] border-b border-[#262932]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <polygon
                points="8,1 14,4.5 14,11.5 8,15 2,11.5 2,4.5"
                stroke="#F59E0B"
                strokeWidth="1.5"
                fill="rgba(245, 158, 11, 0.14)"
              />
              <circle cx="8" cy="8" r="2.2" fill="#00E5FF" />
            </svg>
            <span className="text-[11px] font-semibold text-slate-100 whitespace-nowrap">
              Thermal Lattice
            </span>
          </div>

          <span className="text-slate-600 text-xs" aria-hidden="true">|</span>

          <select
            aria-label="Select enclosure preset"
            value={activeScenarioId}
            onChange={(e) => onSelectScenario(e.target.value)}
            className="bg-transparent text-[11px] font-medium text-slate-300 hover:text-white focus:outline-none cursor-pointer pr-1"
          >
            {SCENARIO_PRESETS.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#1B1D22] text-slate-200">
                {p.name}
              </option>
            ))}
          </select>

          <nav className="hidden sm:flex items-center gap-1 ml-2">
            {(
              [
                { id: 'design', label: 'Design' },
                { id: 'simulation', label: 'Simulation' },
                { id: 'display', label: 'Display' },
              ] as { id: RibbonTab; label: string }[]
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2.5 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer border-b-2 ${
                    active
                      ? 'text-white border-[#FF6B00] bg-[#242830]'
                      : 'text-slate-400 border-transparent hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleInspector}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
              inspectorOpen
                ? 'bg-[#2A2F3A] text-[#00E5FF]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Properties</span>
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] text-[11px] text-slate-400 hover:text-slate-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Row 2: Multi-Group Engineering Ribbon (64px) */}
      <div className="h-[64px] px-3 flex items-stretch bg-[#21242B] overflow-x-auto">
        {renderViewportGroup()}

        {activeTab === 'design' && (
          <>
            {renderComponentsGroup()}

            {/* Enclosure Geometry Quick-Edit Group */}
            <div className="flex flex-col justify-between py-1 px-3 border-r border-[#333843] shrink-0">
              <div className="flex items-center gap-2 pt-0.5">
                <label className="flex items-center gap-1 text-[10px] text-slate-400">
                  <span>W</span>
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
                    className="w-14 bg-[#14161B] border border-[#323743] focus:border-[#00E5FF] rounded-[2px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-100 outline-none"
                  />
                </label>
                <label className="flex items-center gap-1 text-[10px] text-slate-400">
                  <span>H</span>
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
                    className="w-14 bg-[#14161B] border border-[#323743] focus:border-[#00E5FF] rounded-[2px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-100 outline-none"
                  />
                </label>
                <label className="flex items-center gap-1 text-[10px] text-slate-400">
                  <span>D</span>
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
                    className="w-14 bg-[#14161B] border border-[#323743] focus:border-[#00E5FF] rounded-[2px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-100 outline-none"
                  />
                </label>
              </div>
              <div className="text-[9px] text-slate-500 text-center leading-none">
                Enclosure Size (mm)
              </div>
            </div>

            {/* Selected Component Actions */}
            <div className="flex flex-col justify-between py-1 px-3 shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!selectedComponent}
                  onClick={() => selectedComponent && onToggleVisibility(selectedComponent.id)}
                  className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-200 hover:bg-[#2A2E38] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  {selectedComponent?.visible === false ? (
                    <Eye className="w-4 h-4 mb-0.5 text-[#00E5FF]" />
                  ) : (
                    <EyeOff className="w-4 h-4 mb-0.5" />
                  )}
                  <span className="text-[10px] leading-none whitespace-nowrap">
                    {selectedComponent?.visible === false ? 'Activate' : 'Suppress'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!selectedComponent}
                  onClick={() => selectedComponent && onDeleteComponent(selectedComponent.id)}
                  className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-200 hover:bg-[#2A2E38] hover:text-rose-400 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 mb-0.5" />
                  <span className="text-[10px] leading-none whitespace-nowrap">Delete</span>
                </button>
              </div>
              <div className="text-[9px] text-slate-500 text-center leading-none">
                Selection
              </div>
            </div>
          </>
        )}

        {activeTab === 'simulation' && (
          <>
            {renderComponentsGroup()}

            {/* Group 3: LBM Physics & Mesh */}
            <div className="flex flex-col justify-between py-1 px-3 border-r border-[#333843] shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLbmParams({ buoyancyEnabled: !lbmParams.buoyancyEnabled })
                  }
                  className={`flex flex-col items-center justify-center px-2 py-1 rounded-[2px] transition-colors cursor-pointer ${
                    lbmParams.buoyancyEnabled
                      ? 'bg-[#2E3440] text-[#00E5FF]'
                      : 'text-slate-400 hover:bg-[#2A2E38]'
                  }`}
                >
                  <MoveUpRight className="w-4 h-4 mb-0.5" />
                  <span className="text-[10px] leading-none whitespace-nowrap">Buoyancy</span>
                </button>
                <button
                  type="button"
                  onClick={cycleResolution}
                  className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-200 hover:bg-[#2A2E38] transition-colors cursor-pointer"
                >
                  <Grid3X3 className="w-4 h-4 mb-0.5 text-amber-400" />
                  <span className="text-[10px] font-mono leading-none whitespace-nowrap capitalize">
                    {lbmParams.gridResolution}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenLbmInspector}
                  className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-200 hover:bg-[#2A2E38] transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4 mb-0.5 text-[#00E5FF]" />
                  <span className="text-[10px] leading-none whitespace-nowrap">τ / Params</span>
                </button>
                <button
                  type="button"
                  onClick={onResetField}
                  className="flex flex-col items-center justify-center px-2 py-1 rounded-[2px] text-slate-300 hover:bg-[#2A2E38] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 mb-0.5" />
                  <span className="text-[10px] leading-none whitespace-nowrap">Reset</span>
                </button>
              </div>
              <div className="text-[9px] text-slate-500 text-center leading-none">
                LBM Physics
              </div>
            </div>

            {renderResultsGroup()}
            {renderSectionCameraGroup()}
          </>
        )}

        {activeTab === 'display' && (
          <>
            {renderResultsGroup()}
            {renderSectionCameraGroup()}
          </>
        )}
      </div>
    </header>
  );
}
