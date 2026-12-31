# 10×10 Custom Canopy Tent Configurator

An interactive 2D/3D product customizer built with React, TypeScript, and Three.js, modeled after the 10×10 custom canopy tent experience (dye-sublimation printing, 40mm hex aluminum frame with lifetime warranty, 2-day turnaround, optional side/back walls, and hardware accessories).

To prove the underlying engine is reusable beyond a single product, the app also includes a second schema for a **Custom Fitted Table Throw** (6ft/8ft, open or enclosed back) powered by the exact same UI, pricing layer, and 2D/3D pipeline.

---

## Getting Started

This project uses **pnpm**.

```bash
# 1. Install dependencies
pnpm install

# 2. Start the local dev server
pnpm dev

# 3. Run the automated test suite
pnpm test

# 4. Type-check and build for production
pnpm typecheck
pnpm build
```

### Embedding in Another Website (`<iframe>`)

Append `?embed=1` to the URL to render a compact embed layout that automatically reports its height to the host page and hides the demo product switcher (unless you also pass `&allowSwitch=1`):

```html
<iframe
  src="http://localhost:5173/?embed=1"
  title="10x10 Canopy Tent Configurator"
  style="width: 100%; border: 0;"
></iframe>
```

The configurator communicates with the parent page using `window.parent.postMessage` (with `source: 'canopy-configurator'`):

- **Outbound events:**
  - `configurator:ready` — sent once the configurator mounts
  - `configurator:resize` — sends `{ height }` whenever the inner layout height changes
  - `configurator:change` — sends compact serialized state (`omitImageDataUrls: true`) on edits
  - `configurator:add-to-cart` — sends the generated Shopify cart payload when the customer clicks **Add to Cart**
- **Inbound event:**
  - `configurator:set-state` — pass `{ type: 'configurator:set-state', state }` from the host page; the configurator validates it through `parseConfiguratorState` before applying it

---

## Architecture & Key Technical Decisions

### 1. Schema-Driven Products (`src/core/schema/`, `src/core/state/`)
Rather than hardcoding canopy panels, wall toggles, or product rules inside React components, every product is described by a `ProductSchema` (`canopyTent10x10.ts` and `tableThrow6ft.ts`).

- Sections, canvas dimensions, color presets, variant groups, conditional rules (`activeWhen`), and quantity discount tiers all live in the schema.
- `ConfiguratorState` stores selections, per-section background colors, text layers, and image layers using normalized coordinates (`0..1`) so layouts scale cleanly across different canvas sizes and serialize cleanly to JSON.
- Uploaded raster images are automatically downscaled client-side (max `1024px` edge) so browser memory and saved drafts stay lightweight.

### 2. Synchronized 2D Editor & 3D GLB Preview (`src/features/compositor/`, `src/features/preview3d/`)
- **Inspecting and choosing the GLB:** After inspecting the supplied tent GLB files, `Tent_8_8.glb` had the cleanest UV separation with zero overlap between roof and valance regions, so we copied it to `public/models/tent-canopy.glb` and scaled it `1.25×` to match true 10×10 ft proportions.
- **Preventing corner seam bleed:** In the GLB UV atlas (`2048×2048`, `flipY = false`), neighboring roof bounding boxes touch at the outer corners. `uvAtlasCompositor.ts` first fills the four quadrant wedges with each roof's background color and then clips each roof panel to its exact triangular shape before drawing, keeping corners crisp and upright from every angle.
- **Procedural walls & table model:** Because the base tent GLB only contains the roof, valance, and frame, optional back and side walls (`ProceduralWallManager`) are built procedurally inside the tent frame—supporting half-height and full-height walls as well as single-sided vs. double-sided back walls. Clicking any face on the 3D model raycasts directly back to that section in the 2D editor.

### 3. Decoupled Pricing, CRM & Shopify Services (`src/services/`)
UI components never compute prices, volume discounts, or Shopify payload formats themselves. Everything flows through clean interfaces in `src/services/contracts.ts`, injected via `ServiceProvider`:

- **`PricingService` (`MockPricingService`):** Computes base prices, variant adjustments, per-section customization fees, quantity tier discounts, and production days asynchronously.
- **`CrmService` (`MockCrmService`):** Saves and loads design snapshots using `localStorage` wrapped in `try/catch` (falling back to in-memory storage if a sandboxed iframe blocks storage).
- **`CommerceCartAdapter` (`ShopifyCartAdapter`):** Formats the final configuration, SKU, quote ID, compact state JSON, and PDF filename into a Shopify `/cart/add.js`-compatible payload.

Swapping any of these mocks for live backend endpoints only requires passing new implementations to `ServiceProvider`—zero UI code changes needed.

### 4. Lazy-Loaded PDF Production Spec (`src/features/export/pdfGenerator.ts`)
`jspdf` is loaded via a dynamic `import('jspdf')` only when the user clicks **Download PDF Spec**, keeping the initial page bundle fast. The generated PDF includes:
- Order & Shopify association details (SKU, Shopify Variant ID, Quote ID, turnaround, customer note)
- Front and rear 3/4 3D snapshots (with a clean 2D fallback notice if WebGL isn't available)
- Itemized pricing breakdown from `PricingQuote`
- Per-section 2D thumbnails alongside exact background hex codes, text specs, and image placement metrics

### 5. Lightweight Stack & Excalidraw-Style Floating UI (`src/styles/`, `src/shared/`)
- **Focused dependencies:** `react`, `react-dom`, `three`, `konva` + `react-konva` (interactive 2D drag/resize/rotate `<Transformer>`), `zustand` (scoped configurator store with 25-step undo history), `lucide-react` (tree-shakeable icons), lazy-loaded `jspdf`, and build-time Tailwind CSS v4 (`src/styles/app.css`).
- **Floating studio layout:** Warm milky-white canvas with a floating left vertical rail (`2D Edit`, `Style`, `Accessories`, `Save`), a fixed-width floating properties card alongside an auto-sized 3D stage (with transparent `ShadowMaterial` floor for a seamless invisible boundary and zero overlap), a top-right corner price pill that expands the itemized quote summary on click, and a centered blurred Add-to-Cart confirmation modal.

---

## Project Layout

```text
src/
├── core/
│   ├── assets/         # Sample SVG artwork helpers & upload validation/downscaling
│   ├── schema/         # ProductSchema types, 10x10 tent, 6ft table throw, registry
│   └── state/          # ConfiguratorState types, defaults, JSON serialize/parse
├── services/           # PricingService, CrmService, ShopifyCartAdapter & ServiceContext
├── features/
│   ├── compositor/     # 2D canvas renderer, UV atlas compositor, pointer hit-testing
│   ├── preview3d/      # ThreeViewport (GLB), procedural walls, procedural table, cameras
│   ├── editor2d/       # Section selector, interactive 2D canvas, color/text/image controls
│   ├── export/         # Lazy-loaded multi-page production spec PDF generator
│   └── configurator/   # Variant selector, quote summary, cart modal, iframe bridge, shell
├── shared/             # Reusable UI primitives (Layer 1) and UX patterns (Layer 2)
├── styles/             # Design tokens and global accessible styles
└── tests/              # Vitest + Testing Library unit and integration test suites
```
