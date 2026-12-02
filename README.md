<div align="center">

# Thermal Lattice Studio

**Real-Time Lattice Boltzmann Method (LBM) Thermal & Airflow CFD Studio for Electrical Panels and Enclosures**

![React](https://img.shields.io/badge/React-19.0-00E5FF?style=flat-square&logo=react&logoColor=0B0E14)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.187-FFFFFF?style=flat-square&logo=threedotjs&logoColor=0B0E14)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.3-FF6B00?style=flat-square&logo=vite&logoColor=white)
![Solver](https://img.shields.io/badge/LBM-D2Q9_%2B_D2Q5_CHT-F59E0B?style=flat-square)

</div>

---

## Screenshots

### 1. 3D Conjugate Heat Transfer (CHT) Enclosure View

<p align="center">
  <img src="docs/screenshot-3d-cht.png" alt="Thermal Lattice Studio 3D CHT Enclosure View" width="100%" />
</p>

### 2. 2D Cross-Section CAD/CFD Slice View

<p align="center">
  <img src="docs/screenshot-2d-slice.png" alt="Thermal Lattice Studio 2D Cross-Section View" width="100%" />
</p>

---

## Overview

**Thermal Lattice Studio** is an interactive browser-based computational fluid dynamics (CFD) and thermal simulation environment tailored for industrial electrical cabinets and control panels. It couples a **D2Q9 incompressible fluid Lattice Boltzmann solver** with a **D2Q5 thermal advection-diffusion solver** and **Conjugate Heat Transfer (CHT)** solid conduction, giving electrical and thermal engineers immediate visual feedback on hotspots, natural buoyancy plumes, and forced fan ventilation.

### Key Capabilities

- **Coupled D2Q9 + D2Q5 Thermal LBM Engine**: Real-time BGK collision and streaming using an **excess-temperature ($\theta = T - T_{\text{amb}}$) D2Q5 formulation** with **Guo Boussinesq buoyancy forcing**, solid-fluid conjugate heat transfer (CHT), porous louver drag (`CELL_LOUVER_POROUS`) with non-equilibrium pressure boundaries, and directional axial fan momentum injection.
- **Dual 3D CHT & 2D Slice Viewports**: Switch seamlessly between a Three.js 3D enclosure (with live Z-adjustable thermal cut-plane, 3D velocity vector arrows, and streamline tracers) and a high-DPI 2D CAD cross-section with drag-and-drop component placement.
- **Interactive Thermal Probe**: Hover any point inside the enclosure (in 2D or 3D) to inspect exact coordinates `(x, y, z) mm`, local temperature `T (°C)`, velocity vector `(u_x, u_y) m/s`, speed `|u|`, and material zone.
- **Industrial Panel Presets & Multi-Tab Ribbon**: Rapidly place, resize, suppress, or delete `DIN-Rail PSU 60W`, `VFD Inverter 4kW`, `PLC Controller`, `Axial Exhaust Fan`, `Al Extruded Heatsink`, and `Inlet Louver Vent` across `Design`, `Simulation`, and `Display` ribbon tabs, or load full cabinet scenarios (`NEMA-4X Drive Panel`, `Dual-PSU PLC Cabinet`, `Sealed Passive Enclosure`).
- **Live Telemetry & CSV Export**: Monitor `T_max` and single-step L2 flow residual `Δu` convergence in real time and export the full lattice field (`x_mm, y_mm, z_mm, temp_C, ux_ms, uy_ms, speed_ms, cell_type`) to CSV.

---

## Project Structure

```text
thermal-lattice-studio/
├── docs/
│   ├── screenshot-3d-cht.png           # 3D CHT viewport capture
│   └── screenshot-2d-slice.png           # 2D cross-section viewport capture
├── src/
│   ├── components/
│   │   ├── BottomStatusBar.tsx           # Live lattice Δx, τ_f, ν, |u|_max, and T_max bar
│   │   ├── ColorbarLegend.tsx            # Calibrated Jet / Inferno / Viridis legend
│   │   ├── FloatingInspectorHud.tsx      # Floating component, enclosure & LBM editor
│   │   ├── FloatingPhysicsTree.tsx       # Translucent assembly & physics tree overlay
│   │   ├── ProbeTooltip.tsx              # Interactive (x, y, z, T, u_x, u_y) probe HUD
│   │   ├── RadialHudsAndSolveDock.tsx    # Corner radial dials & hex Simulate control
│   │   ├── RightMonitorStack.tsx         # Dual Peak Temp & Flow Residual SVG charts
│   │   ├── TopRibbon.tsx                 # Design / Simulation / Display command ribbon
│   │   ├── Viewport2D.tsx                # High-DPI 2D CAD/CFD canvas with drag-and-drop
│   │   └── Viewport3D.tsx                # Three.js 3D CHT enclosure, vectors & probe slice
│   ├── data/
│   │   └── presets.ts                    # Industrial component catalog & panel scenarios
│   ├── solver/
│   │   └── lbmThermalSolver.ts           # Zero-allocation D2Q9 + excess-T D2Q5 CHT solver
│   ├── types/
│   │   └── simulation.ts                 # Shared domain, solver, and telemetry interfaces
│   ├── utils/
│   │   └── colormaps.ts                  # 256-entry RGB LUTs (Jet, Inferno, Viridis)
│   ├── App.tsx                           # Studio state orchestrator & simulation loop
│   ├── index.css                         # Tailwind CSS v4 theme & precision controls
│   └── main.tsx                          # React DOM entry point
├── .env.example                          # Runtime environment variable template
├── .gitignore                            # VCS exclusions (build outputs, env, scratch assets)
├── index.html                            # Document shell & IBM Plex Sans / JetBrains Mono
├── metadata.json                         # Application manifest metadata
├── package.json                          # Dependencies and build scripts
├── tsconfig.json                         # TypeScript compiler configuration
└── vite.config.ts                        # Vite bundler & Tailwind CSS v4 plugin setup
```

---

## System Architecture

```text
+-----------------------------------------------------------------------------------+
|                                 React Studio Shell                                |
|  TopRibbon  |  FloatingPhysicsTree  |  FloatingInspectorHud  |  RadialSolveDock   |
+-----------------------------------------+-----------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
|                        App State & Simulation Loop (rAF)                          |
|   EnclosureConfig  ·  PanelComponent[]  ·  LbmParameters  ·  ConvergenceHistory   |
+------------------+---------------------------------------------+------------------+
                   |                                             |
                   v                                             v
+--------------------------------------+       +------------------------------------+
|    LBM Physics Kernel (TypedArrays)  |       |     Telemetry & Export Pipeline    |
|  - D2Q9 Fluid BGK + Bounce-Back      |       |  - Peak/Mean Temp & Rayleigh (Ra)  |
|  - Guo Boussinesq Buoyancy Forcing   |       |  - Single-Step L2 Residual (Δu)    |
|  - D2Q5 Excess-T (θ) CHT Conduction  |       |  - Per-Component Surface Temp Map  |
|  - Porous Louver & Fan Port BCs      |       |  - Full-Grid CSV Field Exporter    |
+------------------+-------------------+       +------------------------------------+
                   |
        +----------+----------+
        |                     |
        v                     v
+--------------------+  +--------------------------------------+
|   2D Canvas Stage  |  |        3D Three.js WebGL Stage       |
|  - ImageData LUT   |  |  - Procedural Enclosure & CAD Parts  |
|  - Vectors & Flow  |  |  - 1:1 DataTexture Slice & Vectors   |
|  - CAD Drag & Snap |  |  - OrbitControls & Raycast Probe     |
+--------------------+  +--------------------------------------+
```

### Core Data Flow

1. **Geometry Rasterization**: Whenever the enclosure dimensions or `PanelComponent[]` layout change, `LbmThermalSolver.updateGeometry()` maps physical millimeter geometry onto the lattice (`dxMm = widthMm / nx`), assigning porous louver zones (`CELL_LOUVER_POROUS`), open outer wall ports (`CELL_VENT`), volumetric heat flux (`heatSource`), and solid diffusivity (`solidTauT`) to components.
2. **Typed-Array Solver Stepping**: Inside `requestAnimationFrame`, `solver.step(stepsPerFrame)` executes D2Q9 momentum collision/streaming (with Guo buoyancy forcing) and excess-temperature $\theta = T - T_{\text{amb}}$ D2Q5 thermal advection-diffusion over `Float32Array` Structure-of-Arrays buffers with zero per-frame heap allocations.
3. **Dual Renderer Consumption**:
   - **3D CHT Mode (`Viewport3D`)** streams scalar temperatures or velocity magnitudes into a 1:1 scaled `THREE.DataTexture` plane and pre-allocated `THREE.LineSegments` velocity vectors positioned at `sliceZMm` inside a PBR Three.js enclosure (`RoomEnvironment` + `OrbitControls`), with throttled raycasting for the 3D thermal probe and entity selection.
   - **2D Slice Mode (`Viewport2D`)** renders bilinearly upscaled contours via a persistent `requestAnimationFrame` loop and cached `ImageData` buffer onto an HTML5 Canvas with vector arrows, advected streamline tracers, millimeter grid snapping, and component drag-and-drop.

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **UI Framework** | React `19.0.1` + TypeScript `7.0.2` | Component state, simulation loop coordination, strict typing |
| **3D Engine** | Three.js `0.187.0` (`@types/three`) | 3D enclosure geometry, PBR materials, live `DataTexture` slice, raycasting |
| **Styling** | Tailwind CSS `4.3.3` (`@tailwindcss/vite`) | Industrial dark studio theme, precision HUD layout |
| **Typography** | IBM Plex Sans + JetBrains Mono | Technical UI labels paired with tabular-nums telemetry & coordinates |
| **Icons** | Lucide React `0.546.0` | CAD/CFD toolbar, physics tree, and radial dial iconography |
| **Build Tool** | Vite `8.3.0` (`@vitejs/plugin-react`) | Fast development server and production static bundle |

---

## How to Build

### Prerequisites

- **Node.js** `>= 20.x`
- **npm** `>= 10.x`

### 1. Install Dependencies

```bash
npm install
```

### 2. Start Development Server

Runs the Vite dev server on `http://localhost:3000`:

```bash
npm run dev
```

### 3. Typecheck & Production Build

Verify TypeScript types and compile the production bundle into `dist/`:

```bash
npm run lint
npm run build
```

Preview the compiled `dist/` bundle locally:

```bash
npm run preview
```

---

## How to Deploy

Because the LBM solver and 2D/3D rendering run 100% client-side in the browser, `npm run build` outputs a self-contained static bundle in `dist/` with no mandatory backend runtime.

### Option A: Static Hosting (Vercel / Netlify / Cloudflare Pages)

- **Build command**: `npm run build`
- **Output directory**: `dist`
- **Node version**: `20.x`

### Option B: Docker + Nginx

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

Build and run the container:

```bash
docker build -t thermal-lattice-studio .
docker run -p 8080:80 thermal-lattice-studio
```

---

<div align="center">
  <sub>Built with Coupled D2Q9 + D2Q5 Lattice Boltzmann Physics · WebGL / Three.js · React</sub>
</div>
