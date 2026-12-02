import type { ColormapName, FieldMode } from '../types/simulation';
import { getColormapCssGradient } from '../utils/colormaps';

interface ColorbarLegendProps {
  colormap: ColormapName;
  fieldMode: FieldMode;
  minVal: number;
  maxVal: number;
}

export function ColorbarLegend({
  colormap,
  fieldMode,
  minVal,
  maxVal,
}: ColorbarLegendProps) {
  const unit = fieldMode === 'temperature' ? '°C' : 'm/s';
  const title = fieldMode === 'temperature' ? 'Temperature' : 'Velocity';
  const ticks = [1, 0.75, 0.5, 0.25, 0];

  const formatVal = (frac: number) => {
    const val = minVal + (maxVal - minVal) * frac;
    return fieldMode === 'temperature' ? val.toFixed(1) : val.toFixed(2);
  };

  return (
    <div className="pointer-events-none select-none flex flex-col items-end gap-1.5">
      <div className="text-right leading-tight">
        <div className="text-[10px] font-medium text-slate-300">
          {title}
        </div>
        <div className="text-[10px] font-mono tabular-nums text-[#00E5FF]">
          ({unit})
        </div>
      </div>

      <div className="flex items-stretch gap-2 h-44">
        <div className="flex flex-col justify-between text-right text-[10px] font-mono tabular-nums text-slate-200 leading-none py-0.5">
          {ticks.map((t) => (
            <span key={t}>{formatVal(t)}</span>
          ))}
        </div>
        <div
          className="w-3 rounded-[2px] border border-white/15"
          style={{ background: getColormapCssGradient(colormap) }}
        />
      </div>
    </div>
  );
}
