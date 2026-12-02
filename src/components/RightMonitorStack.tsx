import type { ConvergenceSample, SolverTelemetry } from '../types/simulation';

interface RightMonitorStackProps {
  samples: ConvergenceSample[];
  telemetry: SolverTelemetry;
}

export function RightMonitorStack({ samples, telemetry }: RightMonitorStackProps) {
  const width = 216;
  const height = 82;
  const padL = 28;
  const padR = 8;
  const padT = 8;
  const padB = 14;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  let tempPath = '';
  let resPath = '';
  let minT = 20;
  let maxT = 80;

  if (samples.length > 1) {
    minT = Math.floor(Math.min(...samples.map((s) => s.maxTempC)) - 2);
    maxT = Math.ceil(Math.max(...samples.map((s) => s.maxTempC)) + 2);
    if (maxT - minT < 6) maxT = minT + 6;

    tempPath = samples
      .map((s, idx) => {
        const x = padL + (idx / (samples.length - 1)) * plotW;
        const y = padT + (1 - (s.maxTempC - minT) / (maxT - minT)) * plotH;
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

    const minLogR = -5;
    const maxLogR = 0;
    resPath = samples
      .map((s, idx) => {
        const x = padL + (idx / (samples.length - 1)) * plotW;
        const logR = Math.max(
          minLogR,
          Math.min(maxLogR, Math.log10(Math.max(1e-5, s.residual)))
        );
        const y = padT + (1 - (logR - minLogR) / (maxLogR - minLogR)) * plotH;
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  return (
    <div className="pointer-events-none select-none absolute top-3 right-24 z-20 flex flex-col gap-2.5 w-[228px]">
      {/* Monitor 1: Peak Temperature */}
      <div className="bg-[#15171D]/85 border border-[#2C313B] rounded-[2px] p-1.5">
        <div className="flex items-center justify-between px-1 mb-1">
          <span className="text-[10px] font-medium text-slate-300">
            Peak Temp (T_max)
          </span>
          <span className="text-[11px] font-mono tabular-nums font-semibold text-[#F59E0B]">
            {telemetry.maxTempC.toFixed(2)} °C
          </span>
        </div>
        <svg width={width} height={height} className="block bg-[#0E1015]/90 border border-[#222630]">
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1={padL}
              y1={padT + f * plotH}
              x2={padL + plotW}
              y2={padT + f * plotH}
              stroke="#222630"
              strokeWidth={1}
            />
          ))}
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={`v-${f}`}
              x1={padL + f * plotW}
              y1={padT}
              x2={padL + f * plotW}
              y2={padT + plotH}
              stroke="#222630"
              strokeWidth={1}
            />
          ))}
          <text x={3} y={padT + 6} fill="#64748B" fontSize="8" fontFamily="JetBrains Mono, monospace">
            {maxT.toFixed(0)}
          </text>
          <text x={3} y={padT + plotH} fill="#64748B" fontSize="8" fontFamily="JetBrains Mono, monospace">
            {minT.toFixed(0)}
          </text>
          {tempPath && (
            <path d={tempPath} fill="none" stroke="#F59E0B" strokeWidth={1.5} />
          )}
        </svg>
      </div>

      {/* Monitor 2: Flow Residual */}
      <div className="bg-[#15171D]/85 border border-[#2C313B] rounded-[2px] p-1.5">
        <div className="flex items-center justify-between px-1 mb-1">
          <span className="text-[10px] font-medium text-slate-300">
            Flow Residual (Δu)
          </span>
          <span className="text-[11px] font-mono tabular-nums font-semibold text-[#00E5FF]">
            {telemetry.residual.toExponential(1)}
          </span>
        </div>
        <svg width={width} height={height} className="block bg-[#0E1015]/90 border border-[#222630]">
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1={padL}
              y1={padT + f * plotH}
              x2={padL + plotW}
              y2={padT + f * plotH}
              stroke="#222630"
              strokeWidth={1}
            />
          ))}
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={`v2-${f}`}
              x1={padL + f * plotW}
              y1={padT}
              x2={padL + f * plotW}
              y2={padT + plotH}
              stroke="#222630"
              strokeWidth={1}
            />
          ))}
          <text x={3} y={padT + 6} fill="#64748B" fontSize="8" fontFamily="JetBrains Mono, monospace">
            1e0
          </text>
          <text x={3} y={padT + plotH} fill="#64748B" fontSize="8" fontFamily="JetBrains Mono, monospace">
            1e-5
          </text>
          {resPath && (
            <path d={resPath} fill="none" stroke="#00E5FF" strokeWidth={1.35} />
          )}
        </svg>
      </div>
    </div>
  );
}
