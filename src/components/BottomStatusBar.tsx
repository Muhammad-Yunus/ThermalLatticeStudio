import type { LbmParameters, SolverTelemetry } from '../types/simulation';

interface BottomStatusBarProps {
  lbmParams: LbmParameters;
  telemetry: SolverTelemetry;
  viewMode: '2d' | '3d';
}

export function BottomStatusBar({
  lbmParams,
  telemetry,
  viewMode,
}: BottomStatusBarProps) {
  const isCritical = telemetry.maxTempC >= 75;
  const isElevated = telemetry.maxTempC >= 60 && telemetry.maxTempC < 75;

  return (
    <footer className="h-6 shrink-0 bg-[#15171C] border-t border-[#282C35] px-3 flex items-center justify-between text-[10px] select-none z-30">
      <div className="text-slate-400 truncate">
        {viewMode === '3d'
          ? 'Hover cut-plane for Thermal Probe · Orbit/Pan with mouse · Click component to inspect'
          : 'Drag components on grid · Hover cavity for Thermal Probe · Scroll to zoom'}
      </div>

      <div className="flex items-center gap-3 font-mono tabular-nums text-slate-300 shrink-0">
        <span>
          {lbmParams.nx}×{lbmParams.ny} · Δx {lbmParams.dxMm.toFixed(1)}mm
        </span>
        <span className="text-slate-600" aria-hidden="true">|</span>
        <span>
          τ_f {lbmParams.tauFluid.toFixed(2)} · ν {lbmParams.viscosityM2s.toExponential(1)}
        </span>
        <span className="text-slate-600" aria-hidden="true">|</span>
        <span>
          |u|_max {telemetry.maxSpeedMs.toFixed(2)} m/s
        </span>
        <span className="text-slate-600" aria-hidden="true">|</span>
        <span>
          T_max{' '}
          <span
            className={
              isCritical
                ? 'text-rose-400 font-semibold'
                : isElevated
                ? 'text-[#FF6B00] font-semibold'
                : 'text-[#00E5FF] font-semibold'
            }
          >
            {telemetry.maxTempC.toFixed(1)}°C
          </span>
        </span>
        <span className="text-slate-600" aria-hidden="true">|</span>
        <span
          className={
            isCritical
              ? 'text-rose-400'
              : isElevated
              ? 'text-[#FF6B00]'
              : 'text-emerald-400'
          }
        >
          {isCritical ? 'Thermal Limit' : isElevated ? 'Elevated' : 'Nominal'}
        </span>
      </div>
    </footer>
  );
}
