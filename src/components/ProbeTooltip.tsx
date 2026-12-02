import type { ProbeReading } from '../types/simulation';

interface ProbeTooltipProps {
  probe: ProbeReading | null;
  screenX: number;
  screenY: number;
  containerWidth: number;
  containerHeight: number;
}

export function ProbeTooltip({
  probe,
  screenX,
  screenY,
  containerWidth,
  containerHeight,
}: ProbeTooltipProps) {
  if (!probe || !probe.active) return null;

  const tooltipW = 224;
  const tooltipH = 104;
  const offset = 16;

  let left = screenX + offset;
  let top = screenY + offset;

  if (left + tooltipW > containerWidth - 12) {
    left = screenX - tooltipW - offset;
  }
  if (top + tooltipH > containerHeight - 12) {
    top = screenY - tooltipH - offset;
  }

  return (
    <div
      className="pointer-events-none absolute z-30 w-[224px] bg-[#12161F]/95 border border-[#232A3B] rounded px-2.5 py-2 text-[11px] font-mono tabular-nums"
      style={{
        transform: `translate3d(${Math.max(8, left)}px, ${Math.max(8, top)}px, 0)`,
      }}
    >
      <div className="flex items-center justify-between border-b border-[#232A3B] pb-1 mb-1.5">
        <span className="font-sans font-medium text-slate-200 truncate max-w-[140px]">
          {probe.zoneLabel}
        </span>
        <span className="text-[#FF6B00] font-semibold">
          {probe.tempC.toFixed(1)} °C
        </span>
      </div>
      <div className="space-y-0.5 text-[10px] text-slate-300">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">(x, y, z)</span>
          <span>
            {probe.xMm.toFixed(0)}, {probe.yMm.toFixed(0)}, {probe.zMm.toFixed(0)} mm
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">(u_x, u_y)</span>
          <span className="text-[#00E5FF]">
            {probe.uxMs >= 0 ? '+' : ''}
            {probe.uxMs.toFixed(2)}, {probe.uyMs >= 0 ? '+' : ''}
            {probe.uyMs.toFixed(2)} m/s
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">|u| mag</span>
          <span>{probe.speedMs.toFixed(2)} m/s</span>
        </div>
      </div>
    </div>
  );
}
