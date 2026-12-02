import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomStatusBar } from './components/BottomStatusBar';
import { ColorbarLegend } from './components/ColorbarLegend';
import { FloatingInspectorHud } from './components/FloatingInspectorHud';
import { FloatingPhysicsTree } from './components/FloatingPhysicsTree';
import { RadialHudsAndSolveDock } from './components/RadialHudsAndSolveDock';
import { RightMonitorStack } from './components/RightMonitorStack';
import { type CameraPreset, TopRibbon } from './components/TopRibbon';
import { Viewport2D } from './components/Viewport2D';
import { Viewport3D } from './components/Viewport3D';
import { createComponentFromPreset, SCENARIO_PRESETS } from './data/presets';
import { LbmThermalSolver, VEL_PHYS_SCALE } from './solver/lbmThermalSolver';
import type {
  ColormapName,
  ComponentPresetType,
  ConvergenceSample,
  EnclosureConfig,
  FieldMode,
  LbmParameters,
  PanelComponent,
  SolverTelemetry,
  ViewMode,
} from './types/simulation';

function computeGridDims(
  enclosure: EnclosureConfig,
  resolution: LbmParameters['gridResolution']
): { nx: number; ny: number; dxMm: number; dtSec: number } {
  const baseNx = resolution === 'coarse' ? 92 : resolution === 'fine' ? 148 : 118;
  const ny = Math.max(48, Math.round((enclosure.heightMm / enclosure.widthMm) * baseNx));
  const dxMm = enclosure.widthMm / baseNx;
  const dtSec = dxMm / 1000 / VEL_PHYS_SCALE;
  return { nx: baseNx, ny, dxMm, dtSec };
}

function computeDerivedLbm(
  dxMm: number,
  dtSec: number,
  tauFluid: number,
  tauThermal: number
): { viscosityM2s: number; prandtl: number } {
  const dxM = dxMm / 1000;
  const nuLb = (tauFluid - 0.5) / 3;
  const alphaLb = (tauThermal - 0.5) / 3;
  return {
    viscosityM2s: (nuLb * dxM * dxM) / Math.max(1e-6, dtSec),
    prandtl: nuLb / Math.max(1e-5, alphaLb),
  };
}

export default function App() {
  const initialScenario = SCENARIO_PRESETS[0];

  const [activeScenarioId, setActiveScenarioId] = useState(initialScenario.id);
  const [enclosure, setEnclosure] = useState<EnclosureConfig>(() => ({
    ...initialScenario.enclosure,
  }));
  const [components, setComponents] = useState<PanelComponent[]>(() =>
    initialScenario.components.map((c) => ({ ...c }))
  );
  const [selectedId, setSelectedId] = useState<string | 'enclosure' | null>(
    initialScenario.components.find((c) => c.type === 'vfd_inverter')?.id ?? null
  );

  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorMode, setInspectorMode] = useState<'selection' | 'lbm'>('selection');

  const [lbmParams, setLbmParams] = useState<LbmParameters>(() => {
    const dims = computeGridDims(initialScenario.enclosure, 'medium');
    const tauFluid = 0.64;
    const tauThermal = 0.70;
    const derived = computeDerivedLbm(dims.dxMm, dims.dtSec, tauFluid, tauThermal);
    return {
      gridResolution: 'medium',
      nx: dims.nx,
      ny: dims.ny,
      dxMm: dims.dxMm,
      dtSec: dims.dtSec,
      tauFluid,
      tauThermal,
      viscosityM2s: derived.viscosityM2s,
      prandtl: derived.prandtl,
      buoyancyEnabled: true,
      buoyancyCoeff: 1.0,
      stepsPerFrame: 6,
    };
  });

  // Default to 3D CHT + Jet colormap to match the Ansys Discovery studio reference
  const [viewMode, setViewMode] = useState<ViewMode>('3d');
  const [fieldMode, setFieldMode] = useState<FieldMode>('temperature');
  const [colormap, setColormap] = useState<ColormapName>('jet');
  const [showVectors, setShowVectors] = useState(true);
  const [showStreamlines, setShowStreamlines] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [isRunning, setIsRunning] = useState(true);
  const [sliceZMm, setSliceZMm] = useState(Math.round(initialScenario.enclosure.depthMm / 2));
  const [resetViewSignal, setResetViewSignal] = useState(0);
  const [cameraPresetRequest, setCameraPresetRequest] = useState<{
    preset: CameraPreset;
    seq: number;
  }>({ preset: 'iso', seq: 0 });
  const [renderVersion, setRenderVersion] = useState(0);

  const [telemetry, setTelemetry] = useState<SolverTelemetry>({
    step: 0,
    simTimeSec: 0,
    maxTempC: initialScenario.enclosure.ambientTempC,
    minTempC: initialScenario.enclosure.ambientTempC,
    avgTempC: initialScenario.enclosure.ambientTempC,
    maxSpeedMs: 0,
    totalHeatW: initialScenario.components.reduce((acc, c) => acc + c.powerW, 0),
    residual: 1.0,
    rayleighNumber: 0,
    componentTemps: {},
  });
  const [convergenceHistory, setConvergenceHistory] = useState<ConvergenceSample[]>([]);

  const solverRef = useRef<LbmThermalSolver | null>(null);
  const presetCounterRef = useRef(2);

  // Initialize solver once on mount and pre-warm with realistic thermal plume + history
  if (!solverRef.current) {
    const s = new LbmThermalSolver(enclosure, lbmParams, components);
    const seedSamples: ConvergenceSample[] = [];
    for (let i = 0; i < 8; i++) {
      s.step(12);
      const t = s.getTelemetry();
      seedSamples.push({
        step: t.step,
        maxTempC: t.maxTempC,
        avgTempC: t.avgTempC,
        maxSpeedMs: t.maxSpeedMs,
        residual: t.residual,
      });
    }
    solverRef.current = s;
    // Set initial telemetry & seed chart history cleanly inside init microtask
    queueMicrotask(() => {
      setTelemetry(s.getTelemetry());
      setConvergenceHistory(seedSamples);
    });
  }

  // Sync geometry & lattice parameters into solver whenever config/components change
  useEffect(() => {
    const solver = solverRef.current;
    if (!solver) return;
    const resized = solver.resizeIfNeeded(enclosure, lbmParams, components);
    if (resized) {
      solver.step(24);
      setConvergenceHistory([]);
    }
    setTelemetry(solver.getTelemetry());
    setRenderVersion((v) => v + 1);
  }, [enclosure, lbmParams, components]);

  // Continuous solver execution loop
  useEffect(() => {
    if (!isRunning) return;
    let rafId = 0;
    let frameCounter = 0;

    const tick = () => {
      const solver = solverRef.current;
      if (solver) {
        solver.step(lbmParams.stepsPerFrame);
        frameCounter++;

        if (frameCounter % 4 === 0) {
          const nextTel = solver.getTelemetry();
          setTelemetry(nextTel);

          if (frameCounter % 12 === 0) {
            setConvergenceHistory((prev) => {
              const next = [
                ...prev,
                {
                  step: nextTel.step,
                  maxTempC: nextTel.maxTempC,
                  avgTempC: nextTel.avgTempC,
                  maxSpeedMs: nextTel.maxSpeedMs,
                  residual: nextTel.residual,
                },
              ];
              return next.length > 90 ? next.slice(next.length - 90) : next;
            });
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isRunning, lbmParams.stepsPerFrame]);

  const handleSelectScenario = useCallback((scenarioId: string) => {
    const preset = SCENARIO_PRESETS.find((s) => s.id === scenarioId);
    if (!preset) return;

    setActiveScenarioId(preset.id);
    const nextEnc = { ...preset.enclosure };
    const nextComps = preset.components.map((c) => ({ ...c }));
    setEnclosure(nextEnc);
    setComponents(nextComps);
    setSliceZMm(Math.round(nextEnc.depthMm / 2));
    setSelectedId(
      nextComps.find((c) => c.type === 'vfd_inverter')?.id ?? nextComps[0]?.id ?? null
    );

    const seedSamples: ConvergenceSample[] = [];
    setLbmParams((prev) => {
      const dims = computeGridDims(nextEnc, prev.gridResolution);
      const nextParams = { ...prev, ...dims };
      if (solverRef.current) {
        solverRef.current.resizeIfNeeded(nextEnc, nextParams, nextComps);
        solverRef.current.resetFields();
        for (let i = 0; i < 6; i++) {
          solverRef.current.step(12);
          const t = solverRef.current.getTelemetry();
          seedSamples.push({
            step: t.step,
            maxTempC: t.maxTempC,
            avgTempC: t.avgTempC,
            maxSpeedMs: t.maxSpeedMs,
            residual: t.residual,
          });
        }
        setTelemetry(solverRef.current.getTelemetry());
      }
      return nextParams;
    });

    setConvergenceHistory(seedSamples);
    setResetViewSignal((s) => s + 1);
    setRenderVersion((v) => v + 1);
  }, []);

  const handleSelectEntity = useCallback((id: string | 'enclosure' | null) => {
    setSelectedId(id);
    if (id !== null) {
      setInspectorMode('selection');
      setInspectorOpen(true);
    }
  }, []);

  const handleAddPreset = useCallback(
    (type: ComponentPresetType) => {
      const idx = presetCounterRef.current++;
      const defaultX =
        type === 'inlet_louver'
          ? 12
          : Math.round(enclosure.widthMm * 0.32 + ((idx * 25) % 120));
      const defaultY =
        type === 'axial_fan'
          ? enclosure.heightMm - 50
          : type === 'inlet_louver'
          ? 70 + ((idx * 40) % Math.max(80, enclosure.heightMm - 240))
          : Math.round(enclosure.heightMm * 0.42);
      const comp = createComponentFromPreset(
        type,
        type === 'inlet_louver'
          ? 12
          : Math.min(enclosure.widthMm - 140, Math.max(16, defaultX)),
        Math.min(enclosure.heightMm - 60, Math.max(16, defaultY)),
        idx
      );
      setComponents((prev) => [...prev, comp]);
      setSelectedId(comp.id);
      setInspectorMode('selection');
      setInspectorOpen(true);
    },
    [enclosure.widthMm, enclosure.heightMm]
  );

  const handleUpdateComponent = useCallback((id: string, patch: Partial<PanelComponent>) => {
    setComponents((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const handleMoveComponent = useCallback((id: string, xMm: number, yMm: number) => {
    setComponents((prev) => prev.map((c) => (c.id === id ? { ...c, xMm, yMm } : c)));
  }, []);

  const handleToggleVisibility = useCallback((id: string) => {
    setComponents((prev) =>
      prev.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c))
    );
  }, []);

  const handleDeleteComponent = useCallback(
    (id: string) => {
      setComponents((prev) => prev.filter((c) => c.id !== id));
      if (selectedId === id) {
        setSelectedId(null);
      }
    },
    [selectedId]
  );

  const handleUpdateEnclosure = useCallback((patch: Partial<EnclosureConfig>) => {
    setEnclosure((prev) => {
      const next = { ...prev, ...patch };
      if (patch.depthMm !== undefined) {
        setSliceZMm((z) => Math.max(20, Math.min(Math.max(40, next.depthMm - 20), z)));
      }
      setLbmParams((lp) => {
        const dims = computeGridDims(next, lp.gridResolution);
        const derived = computeDerivedLbm(dims.dxMm, dims.dtSec, lp.tauFluid, lp.tauThermal);
        return { ...lp, ...dims, ...derived };
      });
      return next;
    });
  }, []);

  const handleUpdateLbmParams = useCallback(
    (patch: Partial<LbmParameters>) => {
      setLbmParams((prev) => {
        const next = { ...prev, ...patch };
        if (patch.gridResolution && patch.gridResolution !== prev.gridResolution) {
          const dims = computeGridDims(enclosure, patch.gridResolution);
          next.nx = dims.nx;
          next.ny = dims.ny;
          next.dxMm = dims.dxMm;
          next.dtSec = dims.dtSec;
        }
        const derived = computeDerivedLbm(
          next.dxMm,
          next.dtSec,
          next.tauFluid,
          next.tauThermal
        );
        next.viscosityM2s = derived.viscosityM2s;
        next.prandtl = derived.prandtl;
        return next;
      });
    },
    [enclosure]
  );

  const handleResetField = useCallback(() => {
    const solver = solverRef.current;
    if (!solver) return;
    solver.resetFields();
    solver.step(12);
    setTelemetry(solver.getTelemetry());
    setConvergenceHistory([]);
    setRenderVersion((v) => v + 1);
  }, []);

  const handleExportCsv = useCallback(() => {
    const solver = solverRef.current;
    if (!solver) return;
    const { nx, ny, tempC, ux, uy, cellType } = solver;
    const dx = enclosure.widthMm / nx;
    const dy = enclosure.heightMm / ny;
    const rows: string[] = ['x_mm,y_mm,z_mm,temp_C,ux_ms,uy_ms,speed_ms,cell_type'];
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        const idx = iy * nx + ix;
        const uxMs = ux[idx] * VEL_PHYS_SCALE;
        const uyMs = uy[idx] * VEL_PHYS_SCALE;
        const spd = Math.hypot(uxMs, uyMs);
        rows.push(
          `${((ix + 0.5) * dx).toFixed(2)},${((iy + 0.5) * dy).toFixed(2)},${sliceZMm.toFixed(1)},${tempC[idx].toFixed(3)},${uxMs.toFixed(4)},${uyMs.toFixed(4)},${spd.toFixed(4)},${cellType[idx]}`
        );
      }
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lbm_thermal_field_step_${solver.stepCount}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [enclosure.widthMm, enclosure.heightMm, sliceZMm]);

  const activeScenario = useMemo(
    () => SCENARIO_PRESETS.find((s) => s.id === activeScenarioId) ?? SCENARIO_PRESETS[0],
    [activeScenarioId]
  );

  const selectedComponent = useMemo(
    () => components.find((c) => c.id === selectedId) ?? null,
    [components, selectedId]
  );

  const { minRange, maxRange } = useMemo(() => {
    if (fieldMode === 'temperature') {
      const minT = Math.min(enclosure.ambientTempC, telemetry.minTempC);
      const maxT = Math.max(enclosure.ambientTempC + 25, telemetry.maxTempC);
      return { minRange: minT, maxRange: maxT };
    }
    return {
      minRange: 0,
      maxRange: Math.max(0.5, telemetry.maxSpeedMs),
    };
  }, [fieldMode, enclosure.ambientTempC, telemetry.minTempC, telemetry.maxTempC, telemetry.maxSpeedMs]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#14161B] text-slate-100 overflow-hidden">
      {/* Top Ansys-Style Dual-Row Engineering Ribbon */}
      <TopRibbon
        activeScenarioId={activeScenarioId}
        viewMode={viewMode}
        fieldMode={fieldMode}
        colormap={colormap}
        showVectors={showVectors}
        showStreamlines={showStreamlines}
        showGrid={showGrid}
        sliceZMm={sliceZMm}
        enclosure={enclosure}
        selectedComponent={selectedComponent}
        lbmParams={lbmParams}
        inspectorOpen={inspectorOpen}
        onSelectScenario={handleSelectScenario}
        onChangeViewMode={setViewMode}
        onChangeFieldMode={setFieldMode}
        onChangeColormap={setColormap}
        onToggleVectors={() => setShowVectors((v) => !v)}
        onToggleStreamlines={() => setShowStreamlines((v) => !v)}
        onToggleGrid={() => setShowGrid((v) => !v)}
        onChangeSliceZ={setSliceZMm}
        onAddPreset={handleAddPreset}
        onUpdateEnclosure={handleUpdateEnclosure}
        onUpdateLbmParams={handleUpdateLbmParams}
        onToggleVisibility={handleToggleVisibility}
        onDeleteComponent={handleDeleteComponent}
        onOpenLbmInspector={() => {
          setInspectorMode('lbm');
          setInspectorOpen(true);
        }}
        onResetField={handleResetField}
        onResetView={() => setResetViewSignal((s) => s + 1)}
        onSelectCameraPreset={(preset) =>
          setCameraPresetRequest((prev) => ({ preset, seq: prev.seq + 1 }))
        }
        onToggleInspector={() => setInspectorOpen((o) => !o)}
        onExportCsv={handleExportCsv}
      />

      {/* Full-Bleed Simulation Canvas with Floating Overlays */}
      <main className="relative flex-1 min-h-0 w-full bg-[#14161B] overflow-hidden">
        {viewMode === '2d' ? (
          <Viewport2D
            solverRef={solverRef}
            enclosure={enclosure}
            components={components}
            componentTemps={telemetry.componentTemps}
            selectedId={selectedId}
            colormap={colormap}
            fieldMode={fieldMode}
            minRange={minRange}
            maxRange={maxRange}
            showVectors={showVectors}
            showStreamlines={showStreamlines}
            showGrid={showGrid}
            isRunning={isRunning}
            sliceZMm={sliceZMm}
            resetViewSignal={resetViewSignal}
            renderVersion={renderVersion}
            onSelect={handleSelectEntity}
            onMoveComponent={handleMoveComponent}
          />
        ) : (
          <Viewport3D
            solverRef={solverRef}
            enclosure={enclosure}
            components={components}
            selectedId={selectedId}
            colormap={colormap}
            fieldMode={fieldMode}
            minRange={minRange}
            maxRange={maxRange}
            showVectors={showVectors}
            showStreamlines={showStreamlines}
            showGrid={showGrid}
            isRunning={isRunning}
            sliceZMm={sliceZMm}
            resetViewSignal={resetViewSignal}
            cameraPresetRequest={cameraPresetRequest}
            onSelect={handleSelectEntity}
          />
        )}

        {/* Left Floating Translucent Physics & Assembly Tree */}
        <FloatingPhysicsTree
          scenarioName={activeScenario.name}
          enclosure={enclosure}
          lbmParams={lbmParams}
          components={components}
          componentTemps={telemetry.componentTemps}
          telemetry={telemetry}
          selectedId={selectedId}
          onSelect={handleSelectEntity}
          onToggleVisibility={handleToggleVisibility}
          onDeleteComponent={handleDeleteComponent}
          onOpenLbmInspector={() => {
            setInspectorMode('lbm');
            setInspectorOpen(true);
          }}
        />

        {/* Compact Floating Component / LBM Inspector HUD */}
        <FloatingInspectorHud
          open={inspectorOpen}
          mode={inspectorMode}
          enclosure={enclosure}
          selectedComponent={selectedComponent}
          lbmParams={lbmParams}
          telemetry={telemetry}
          onSwitchMode={setInspectorMode}
          onClose={() => setInspectorOpen(false)}
          onUpdateComponent={handleUpdateComponent}
          onToggleVisibility={handleToggleVisibility}
          onDeleteComponent={handleDeleteComponent}
          onUpdateEnclosure={handleUpdateEnclosure}
          onUpdateLbmParams={handleUpdateLbmParams}
        />

        {/* Upper-Right Dual Stacked Translucent Monitor Plots */}
        <RightMonitorStack samples={convergenceHistory} telemetry={telemetry} />

        {/* Right-Edge Unboxed Vertical Colorbar Scale */}
        <div className="absolute right-4 top-1/2 -translate-y-1/2 z-20">
          <ColorbarLegend
            colormap={colormap}
            fieldMode={fieldMode}
            minVal={minRange}
            maxVal={maxRange}
          />
        </div>

        {/* Bottom-Left Radial Dial, Bottom-Center Hex Solve Dock, Bottom-Right Radial Dial */}
        <RadialHudsAndSolveDock
          isRunning={isRunning}
          viewMode={viewMode}
          fieldMode={fieldMode}
          showVectors={showVectors}
          showStreamlines={showStreamlines}
          showGrid={showGrid}
          telemetry={telemetry}
          onToggleRun={() => setIsRunning((r) => !r)}
          onToggleInspector={() => setInspectorOpen((o) => !o)}
          onAddPreset={handleAddPreset}
          onChangeViewMode={setViewMode}
          onChangeFieldMode={setFieldMode}
          onToggleVectors={() => setShowVectors((v) => !v)}
          onToggleStreamlines={() => setShowStreamlines((v) => !v)}
          onToggleGrid={() => setShowGrid((v) => !v)}
          onResetView={() => setResetViewSignal((s) => s + 1)}
        />
      </main>

      {/* Slim Bottom Status Bar */}
      <BottomStatusBar
        lbmParams={lbmParams}
        telemetry={telemetry}
        viewMode={viewMode}
      />
    </div>
  );
}
