# 10x10 Custom Canopy Tent Configurator

Interactive 2D and 3D product configurator built with React, TypeScript, Three.js, and Konva. Customers can customize each tent panel with colors, text, and uploaded logos, preview changes live in 3D, see dynamic pricing, download a production PDF, and pass the final configuration to Shopify.

Live Demo: https://3dassigment.vercel.app/

## Run Locally

This project uses `pnpm`.

```bash
pnpm install
pnpm dev
```

Other scripts:

```bash
pnpm test       # run unit and UI tests
pnpm typecheck  # check TypeScript types
pnpm build      # build for production
```

## Architecture

The codebase is split into four clear parts so product data, 3D rendering, API logic, and UI stay separate:

- `src/core/schema/` — Product definitions (`canopyTent10x10.ts` and a second `tableThrow6ft.ts` product). Panels, color presets, options, and conditional wall rules live here instead of inside React components.
- `src/core/state/` — Structured configuration state (`ConfiguratorState`), JSON serialize/parse helpers, and a Zustand store with undo history.
- `src/services/` — Mocked pricing, CRM draft storage, and Shopify cart adapter behind clean TypeScript interfaces (`contracts.ts`). UI components do not calculate prices directly.
- `src/features/` — The 2D Konva editor (`editor2d`), 2D-to-3D texture composer (`compositor`), Three.js 3D viewer (`preview3d`), PDF generator (`export`), and configurator UI (`configurator`).

## Key Technical Decisions

**1. Schema-driven design for reuse**
Product sections, canvas sizes, variants, and pricing metadata all come from a schema file. Adding another product (like the included 6ft Table Throw) only needs a new schema instead of rewriting UI or pricing code.

**2. 2D and 3D sync**
Layer positions are saved as normalized `0` to `1` values so layouts stay consistent at any size. The 2D editor uses `react-konva` for drag, resize, and rotate controls. On visual edits, panels are drawn onto a single `2048x2048` UV canvas texture and pushed straight to the Three.js GLB tent material. Clicking a panel on the 3D tent selects that section in the editor.

**3. Swappable Pricing, CRM, and Shopify services**
Pricing, saving drafts, and generating the Shopify `/cart/add.js` payload are injected through `ServiceProvider`. They are mocked locally for this test (`MockPricingService` and `MockCrmService`), so connecting real APIs later only requires swapping the service implementations with no UI changes.

**4. Lazy-loaded PDF summary**
`jsPDF` is imported only when the user exports a PDF, keeping initial page load fast. The PDF includes SKU and Shopify variant info, 3D view snapshots, itemized pricing, and 2D previews for each panel so it can be attached to an order later.

**5. Iframe support**
Load the app with `?embed=1` to embed it in another site or Shopify store. It uses `window.parent.postMessage` to send layout height (`configurator:resize`), live design updates (`configurator:change`), and cart payloads (`configurator:add-to-cart`), and accepts saved designs back (`configurator:set-state`).

```html
<iframe src="https://3dassigment.vercel.app/?embed=1" width="100%" height="760" frameborder="0"></iframe>
```
