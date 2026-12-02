import { useCallback, useEffect, useRef, useState } from 'react';
import type { LbmThermalSolver } from '../solver/lbmThermalSolver';
import { CELL_WALL, VEL_PHYS_SCALE } from '../solver/lbmThermalSolver';
import type {
  ColormapName,
  EnclosureConfig,
  FieldMode,
  PanelComponent,
  ProbeReading,
} from '../types/simulation';
import { COLORMAP_LUTS } from '../utils/colormaps';
import { ProbeTooltip } from './ProbeTooltip';

interface Viewport2DProps {
  solverRef: React.MutableRefObject<LbmThermalSolver | null>;
  enclosure: EnclosureConfig;
  components: PanelComponent[];
  componentTemps: Record<string, { avgTempC: number; maxTempC: number }>;
  selectedId: string | 'enclosure' | null;
  colormap: ColormapName;
  fieldMode: FieldMode;
  minRange: number;
  maxRange: number;
  showVectors: boolean;
  showStreamlines: boolean;
  showGrid: boolean;
  isRunning: boolean;
  sliceZMm: number;
  resetViewSignal: number;
  renderVersion: number;
  onSelect: (id: string | 'enclosure' | null) => void;
  onMoveComponent: (id: string, xMm: number, yMm: number) => void;
}

interface TracerParticle {
  xMm: number;
  yMm: number;
  age: number;
  maxAge: number;
}

export function Viewport2D({
  solverRef,
  enclosure,
  components,
  componentTemps,
  selectedId,
  colormap,
  fieldMode,
  minRange,
  maxRange,
  showVectors,
  showStreamlines,
  showGrid,
  isRunning,
  sliceZMm,
  resetViewSignal,
  renderVersion,
  onSelect,
  onMoveComponent,
}: Viewport2DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);

  const [size, setSize] = useState({ width: 800, height: 600 });
  const [probe, setProbe] = useState<ProbeReading | null>(null);
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 });

  // Pan & Zoom state in refs for crisp 60fps Canvas drawing
  const viewRef = useRef({ zoom: 1, panX: 0, panY: 0 });
  const dragRef = useRef<
    | { mode: 'none' }
    | { mode: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
    | { mode: 'comp'; compId: string; offsetXMm: number; offsetYMm: number }
  >({ mode: 'none' });

  const particlesRef = useRef<TracerParticle[]>([]);
  const fanAngleRef = useRef(0);
  const imgDataRef = useRef<{ nx: number; ny: number; img: ImageData } | null>(null);

  const propsRef = useRef({
    enclosure,
    components,
    componentTemps,
    selectedId,
    colormap,
    fieldMode,
    minRange,
    maxRange,
    showVectors,
    showStreamlines,
    showGrid,
    isRunning,
    sliceZMm,
    renderVersion,
  });
  propsRef.current = {
    enclosure,
    components,
    componentTemps,
    selectedId,
    colormap,
    fieldMode,
    minRange,
    maxRange,
    showVectors,
    showStreamlines,
    showGrid,
    isRunning,
    sliceZMm,
    renderVersion,
  };

  // Initialize tracer particles
  useEffect(() => {
    const arr: TracerParticle[] = [];
    for (let i = 0; i < 200; i++) {
      arr.push({
        xMm: 25 + Math.random() * Math.max(50, enclosure.widthMm - 50),
        yMm: 25 + Math.random() * Math.max(50, enclosure.heightMm - 50),
        age: Math.floor(Math.random() * 120),
        maxAge: 90 + Math.floor(Math.random() * 90),
      });
    }
    particlesRef.current = arr;
  }, [enclosure.widthMm, enclosure.heightMm]);

  // Reset pan/zoom when requested
  useEffect(() => {
    viewRef.current = { zoom: 1, panX: 0, panY: 0 };
  }, [resetViewSignal]);

  // Observe container dimensions
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, Math.floor(entry.contentRect.width));
        const h = Math.max(200, Math.floor(entry.contentRect.height));
        setSize({ width: w, height: h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute enclosure screen rect from view state
  const getTransform = useCallback(() => {
    const enc = propsRef.current.enclosure;
    const padX = 110;
    const padY = 86;
    const availW = Math.max(100, size.width - padX * 2);
    const availH = Math.max(100, size.height - padY * 2);
    const baseScale = Math.min(availW / enc.widthMm, availH / enc.heightMm);
    const scale = baseScale * viewRef.current.zoom;
    const drawW = enc.widthMm * scale;
    const drawH = enc.heightMm * scale;
    const originX = (size.width - drawW) / 2 + viewRef.current.panX;
    const originY = (size.height - drawH) / 2 + viewRef.current.panY; // top-left of enclosure on canvas
    return { scale, drawW, drawH, originX, originY };
  }, [size.width, size.height]);

  const screenToPhysicalMm = useCallback(
    (sx: number, sy: number) => {
      const { scale, originX, originY, drawH } = getTransform();
      const xMm = (sx - originX) / scale;
      const yMm = (originY + drawH - sy) / scale; // y=0 at bottom
      return { xMm, yMm };
    },
    [getTransform]
  );

  // Main render loop for 2D canvas (only recreates backing canvas when size changes)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;

    const drawFrame = () => {
      const {
        enclosure: enc,
        components: comps,
        componentTemps: compTemps,
        selectedId: selId,
        colormap: cmap,
        fieldMode: fMode,
        minRange: minV,
        maxRange: maxV,
        showVectors: sVec,
        showStreamlines: sFlow,
        showGrid: sGrid,
        isRunning: running,
        sliceZMm: zMm,
      } = propsRef.current;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Studio Charcoal-Obsidian background (#14161B)
      ctx.fillStyle = '#14161B';
      ctx.fillRect(0, 0, size.width, size.height);

      const { scale, drawW, drawH, originX, originY } = getTransform();

      // 2. Engineering CAD Grid Floor (#1E2532)
      if (sGrid) {
        const stepMm = scale * 50 < 22 ? 100 : 50;
        const minorMm = stepMm / 2;

        ctx.lineWidth = 1;
        // Minor lines
        ctx.strokeStyle = 'rgba(30, 37, 50, 0.45)';
        ctx.beginPath();
        const minXMm = Math.floor(-originX / scale / minorMm) * minorMm;
        const maxXMm = Math.ceil((size.width - originX) / scale / minorMm) * minorMm;
        for (let x = minXMm; x <= maxXMm; x += minorMm) {
          const px = originX + x * scale;
          ctx.moveTo(px, 0);
          ctx.lineTo(px, size.height);
        }
        const minYMm = Math.floor((originY + drawH - size.height) / scale / minorMm) * minorMm;
        const maxYMm = Math.ceil((originY + drawH) / scale / minorMm) * minorMm;
        for (let y = minYMm; y <= maxYMm; y += minorMm) {
          const py = originY + drawH - y * scale;
          ctx.moveTo(0, py);
          ctx.lineTo(size.width, py);
        }
        ctx.stroke();

        // Major lines
        ctx.strokeStyle = '#1E2532';
        ctx.beginPath();
        for (let x = minXMm; x <= maxXMm; x += stepMm) {
          const px = originX + x * scale;
          ctx.moveTo(px, 0);
          ctx.lineTo(px, size.height);
        }
        for (let y = minYMm; y <= maxYMm; y += stepMm) {
          const py = originY + drawH - y * scale;
          ctx.moveTo(0, py);
          ctx.lineTo(size.width, py);
        }
        ctx.stroke();
      }

      // 3. LBM Scalar Contour Field
      const solver = solverRef.current;
      if (solver) {
        const { nx, ny, tempC, ux, uy, cellType } = solver;
        if (!offscreenRef.current) {
          offscreenRef.current = document.createElement('canvas');
        }
        const off = offscreenRef.current;
        if (off.width !== nx || off.height !== ny) {
          off.width = nx;
          off.height = ny;
        }
        const octx = off.getContext('2d');
        if (octx) {
          if (!imgDataRef.current || imgDataRef.current.nx !== nx || imgDataRef.current.ny !== ny) {
            imgDataRef.current = { nx, ny, img: octx.createImageData(nx, ny) };
          }
          const img = imgDataRef.current.img;
          const data = img.data;
          const lut = COLORMAP_LUTS[cmap];
          const span = Math.max(0.01, maxV - minV);

          for (let iy = 0; iy < ny; iy++) {
            const canvasRow = ny - 1 - iy; // flip y=0 bottom to canvas top
            for (let ix = 0; ix < nx; ix++) {
              const sIdx = iy * nx + ix;
              const pIdx = (canvasRow * nx + ix) * 4;

              if (cellType[sIdx] === CELL_WALL) {
                data[pIdx] = 28;
                data[pIdx + 1] = 35;
                data[pIdx + 2] = 48;
                data[pIdx + 3] = 255;
                continue;
              }

              const val =
                fMode === 'temperature'
                  ? tempC[sIdx]
                  : Math.hypot(ux[sIdx], uy[sIdx]) * VEL_PHYS_SCALE;
              const norm = Math.max(0, Math.min(1, (val - minV) / span));
              const lutIdx = Math.round(norm * 255) * 3;
              data[pIdx] = lut[lutIdx];
              data[pIdx + 1] = lut[lutIdx + 1];
              data[pIdx + 2] = lut[lutIdx + 2];
              data[pIdx + 3] = 255;
            }
          }
          octx.putImageData(img, 0, 0);

          ctx.save();
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(off, originX, originY, drawW, drawH);
          ctx.restore();
        }
      }

      // 4. Enclosure CAD Structural Frame & DIN Mounting Rails
      const wallPx = Math.max(3, 12 * scale);
      ctx.strokeStyle = selId === 'enclosure' ? '#00E5FF' : '#475569';
      ctx.lineWidth = selId === 'enclosure' ? 2 : 1.5;
      ctx.strokeRect(originX, originY, drawW, drawH);

      // Inner cavity border
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(
        originX + wallPx,
        originY + wallPx,
        drawW - wallPx * 2,
        drawH - wallPx * 2
      );

      // Subtle DIN-rail horizontal lines behind components
      const railHeights = [0.32, 0.68];
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = Math.max(2, 16 * scale);
      for (const frac of railHeights) {
        const ry = originY + drawH * (1 - frac);
        ctx.beginPath();
        ctx.moveTo(originX + wallPx + 14 * scale, ry);
        ctx.lineTo(originX + drawW - wallPx - 14 * scale, ry);
        ctx.stroke();
      }

      // 5. Advected Streamline Tracer Particles
      if (sFlow && solver) {
        const particles = particlesRef.current;
        ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (running) {
            const sample = solver.sampleProbe(p.xMm, p.yMm, zMm);
            p.xMm += sample.uxMs * 5.2;
            p.yMm += sample.uyMs * 5.2;
            p.age++;
            if (
              p.age > p.maxAge ||
              p.xMm < 12 ||
              p.xMm > enc.widthMm - 12 ||
              p.yMm < 12 ||
              p.yMm > enc.heightMm - 12 ||
              (Math.abs(sample.uxMs) < 0.005 && Math.abs(sample.uyMs) < 0.005 && p.age > 30)
            ) {
              p.xMm = 20 + Math.random() * Math.max(40, enc.widthMm - 40);
              p.yMm = 20 + Math.random() * Math.max(40, enc.heightMm - 40);
              p.age = 0;
            }
          }
          const px = originX + p.xMm * scale;
          const py = originY + drawH - p.yMm * scale;
          ctx.beginPath();
          ctx.arc(px, py, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Velocity Vector Field Arrows
      if (sVec && solver) {
        const { nx, ny, ux, uy, cellType } = solver;
        const stepX = Math.max(4, Math.round(nx / 18));
        const stepY = Math.max(4, Math.round(ny / 22));
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.65)';
        ctx.lineWidth = 1;

        for (let iy = 2; iy < ny - 2; iy += stepY) {
          for (let ix = 2; ix < nx - 2; ix += stepX) {
            const idx = iy * nx + ix;
            if (cellType[idx] === CELL_WALL) continue;
            const vx = ux[idx] * VEL_PHYS_SCALE;
            const vy = uy[idx] * VEL_PHYS_SCALE;
            const speed = Math.hypot(vx, vy);
            if (speed < 0.03) continue;

            const cx = originX + ((ix + 0.5) / nx) * drawW;
            const cy = originY + drawH - ((iy + 0.5) / ny) * drawH;
            const len = Math.min(20, 4 + speed * 8.5);
            const dx = (vx / speed) * len;
            const dy = -(vy / speed) * len; // canvas Y is down

            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + dx, cy + dy);
            ctx.stroke();

            // Tiny arrowhead
            const angle = Math.atan2(dy, dx);
            ctx.beginPath();
            ctx.moveTo(cx + dx, cy + dy);
            ctx.lineTo(
              cx + dx - 4 * Math.cos(angle - 0.5),
              cy + dy - 4 * Math.sin(angle - 0.5)
            );
            ctx.moveTo(cx + dx, cy + dy);
            ctx.lineTo(
              cx + dx - 4 * Math.cos(angle + 0.5),
              cy + dy - 4 * Math.sin(angle + 0.5)
            );
            ctx.stroke();
          }
        }
      }

      // 7. CAD Panel Components Overlay
      if (running) {
        fanAngleRef.current += 0.18;
      }

      for (const comp of comps) {
        if (!comp.visible) continue;
        const cx = originX + comp.xMm * scale;
        const cy = originY + drawH - (comp.yMm + comp.heightMm) * scale;
        const cw = comp.widthMm * scale;
        const ch = comp.heightMm * scale;
        const isSel = selId === comp.id;

        if (comp.type === 'inlet_louver') {
          ctx.fillStyle = 'rgba(14, 165, 233, 0.16)';
          ctx.fillRect(cx, cy, cw, ch);
          ctx.strokeStyle = isSel ? '#00E5FF' : '#38BDF8';
          ctx.lineWidth = isSel ? 2 : 1;
          ctx.strokeRect(cx, cy, cw, ch);

          // Louver angled slats
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
          ctx.lineWidth = 1;
          const slatCount = Math.max(4, Math.floor(ch / 10));
          for (let s = 1; s < slatCount; s++) {
            const sy = cy + (s / slatCount) * ch;
            ctx.beginPath();
            ctx.moveTo(cx + 2, sy + 2);
            ctx.lineTo(cx + cw - 2, sy - 2);
            ctx.stroke();
          }
        } else if (comp.type === 'axial_fan') {
          ctx.fillStyle = 'rgba(18, 22, 31, 0.72)';
          ctx.fillRect(cx, cy, cw, ch);
          ctx.strokeStyle = isSel ? '#00E5FF' : '#94A3B8';
          ctx.lineWidth = isSel ? 2 : 1.25;
          ctx.strokeRect(cx, cy, cw, ch);

          // Spinning rotor bars
          const midX = cx + cw / 2;
          const midY = cy + ch / 2;
          ctx.strokeStyle = '#00E5FF';
          ctx.lineWidth = 1.5;
          const phase = Math.sin(fanAngleRef.current);
          ctx.beginPath();
          ctx.moveTo(midX - cw * 0.36 * Math.abs(phase), midY);
          ctx.lineTo(midX + cw * 0.36 * Math.abs(phase), midY);
          ctx.stroke();

          // Flow direction indicator chevrons
          ctx.fillStyle = '#00E5FF';
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          const arrow =
            comp.fanDirection === 'up'
              ? '▲'
              : comp.fanDirection === 'down'
              ? '▼'
              : comp.fanDirection === 'left'
              ? '◀'
              : '▶';
          ctx.fillText(`${arrow} ${comp.fanVelocityMs.toFixed(1)}m/s`, midX, midY - ch / 2 - 4);
        } else {
          // Solid Chassis Component (VFD, PSU, PLC, Heatsink)
          ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
          ctx.fillRect(cx, cy, cw, ch);
          ctx.strokeStyle = isSel ? '#00E5FF' : 'rgba(226, 232, 240, 0.75)';
          ctx.lineWidth = isSel ? 2 : 1.25;
          ctx.strokeRect(cx, cy, cw, ch);

          // Component-specific CAD details
          if (comp.type === 'vfd_inverter' || comp.type === 'heatsink') {
            // Extruded heatsink fin vertical lines
            ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
            ctx.lineWidth = 1;
            const fins = Math.max(4, Math.floor(cw / 10));
            for (let f = 1; f < fins; f++) {
              const fx = cx + (f / fins) * cw;
              ctx.beginPath();
              ctx.moveTo(fx, cy + 4);
              ctx.lineTo(fx, cy + ch - 4);
              ctx.stroke();
            }
          } else if (comp.type === 'psu_60w') {
            // Terminal block strip at bottom
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
            ctx.strokeRect(cx + 4, cy + ch - 12, cw - 8, 8);
          } else if (comp.type === 'plc_controller') {
            // Modular I/O slices
            ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
            const mods = 3;
            for (let m = 1; m < mods; m++) {
              const mx = cx + (m / mods) * cw;
              ctx.beginPath();
              ctx.moveTo(mx, cy + 4);
              ctx.lineTo(mx, cy + ch - 4);
              ctx.stroke();
            }
          }

          // Clean component label inside box
          if (cw > 42 && ch > 32) {
            ctx.fillStyle = 'rgba(11, 14, 20, 0.78)';
            const labelH = 26;
            ctx.fillRect(cx + 4, cy + 4, Math.min(cw - 8, 120), labelH);
            ctx.fillStyle = '#F8FAFC';
            ctx.font = '600 10px "IBM Plex Sans", sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(
              comp.name.replace(/ #\d+$/, ''),
              cx + 8,
              cy + 15,
              cw - 14
            );
            const liveMax = compTemps[comp.id]?.maxTempC ?? enc.ambientTempC;
            ctx.fillStyle = liveMax >= 70 ? '#FF6B00' : '#00E5FF';
            ctx.font = '500 10px "JetBrains Mono", monospace';
            const sub =
              comp.powerW > 0
                ? `${comp.powerW}W · ${liveMax.toFixed(1)}°C`
                : `${liveMax.toFixed(1)}°C`;
            ctx.fillText(sub, cx + 8, cy + 26, cw - 14);
          }
        }

        // Cyan selection corner handles
        if (isSel) {
          const hs = 5;
          ctx.fillStyle = '#00E5FF';
          ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
          ctx.fillRect(cx + cw - hs / 2, cy - hs / 2, hs, hs);
          ctx.fillRect(cx - hs / 2, cy + ch - hs / 2, hs, hs);
          ctx.fillRect(cx + cw - hs / 2, cy + ch - hs / 2, hs, hs);
        }
      }

      // 8. Engineering Dimension Callouts (Width & Height in mm)
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${enc.widthMm} mm`, originX + drawW / 2, originY + drawH + 20);
      ctx.save();
      ctx.translate(originX - 18, originY + drawH / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(`${enc.heightMm} mm`, 0, 0);
      ctx.restore();

      ctx.restore();
      animId = requestAnimationFrame(drawFrame);
    };

    animId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(animId);
  }, [size, getTransform, solverRef]);

  // Pointer handlers for selection, drag-move, pan, and Interactive Thermal Probe
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (e.button === 1 || e.button === 2 || e.shiftKey) {
      dragRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPanX: viewRef.current.panX,
        origPanY: viewRef.current.panY,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const { xMm, yMm } = screenToPhysicalMm(sx, sy);

    // Hit test components in reverse order (topmost first)
    for (let i = components.length - 1; i >= 0; i--) {
      const comp = components[i];
      if (!comp.visible) continue;
      if (
        xMm >= comp.xMm &&
        xMm <= comp.xMm + comp.widthMm &&
        yMm >= comp.yMm &&
        yMm <= comp.yMm + comp.heightMm
      ) {
        onSelect(comp.id);
        dragRef.current = {
          mode: 'comp',
          compId: comp.id,
          offsetXMm: xMm - comp.xMm,
          offsetYMm: yMm - comp.yMm,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    // Hit test enclosure boundary
    if (xMm >= 0 && xMm <= enclosure.widthMm && yMm >= 0 && yMm <= enclosure.heightMm) {
      onSelect('enclosure');
    } else {
      onSelect(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    setCursorPos({ x: sx, y: sy });

    const drag = dragRef.current;
    if (drag.mode === 'pan') {
      viewRef.current.panX = drag.origPanX + (e.clientX - drag.startX);
      viewRef.current.panY = drag.origPanY + (e.clientY - drag.startY);
      setProbe(null);
      return;
    }

    if (drag.mode === 'comp') {
      const { xMm, yMm } = screenToPhysicalMm(sx, sy);
      const comp = components.find((c) => c.id === drag.compId);
      if (comp) {
        const snap = 5;
        const rawX = Math.round((xMm - drag.offsetXMm) / snap) * snap;
        const rawY = Math.round((yMm - drag.offsetYMm) / snap) * snap;
        const clampedX = Math.max(0, Math.min(enclosure.widthMm - comp.widthMm, rawX));
        const clampedY = Math.max(0, Math.min(enclosure.heightMm - comp.heightMm, rawY));
        onMoveComponent(comp.id, clampedX, clampedY);
      }
    }

    // Update Interactive Thermal Probe
    const { xMm, yMm } = screenToPhysicalMm(sx, sy);
    const solver = solverRef.current;
    if (
      solver &&
      xMm >= 0 &&
      xMm <= enclosure.widthMm &&
      yMm >= 0 &&
      yMm <= enclosure.heightMm
    ) {
      setProbe(solver.sampleProbe(xMm, yMm, sliceZMm));
    } else {
      setProbe(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.mode !== 'none') {
      dragRef.current = { mode: 'none' };
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if not captured
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    viewRef.current.zoom = Math.max(0.5, Math.min(3.5, viewRef.current.zoom * factor));
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-[#14161B]"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setProbe(null)}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
        className="block w-full h-full cursor-crosshair"
      />

      <ProbeTooltip
        probe={probe}
        screenX={cursorPos.x}
        screenY={cursorPos.y}
        containerWidth={size.width}
        containerHeight={size.height}
      />
    </div>
  );
}
