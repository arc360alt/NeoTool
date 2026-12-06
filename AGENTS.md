# Agents.md

## Architecture

NeoTool is a bun + turborepo monorepo. Each app under `apps/` is a UI shell.

- `apps/web/`: Next.js (App Router), Tailwind v4, Radix UI, zustand

There is no backend. Every tool runs in the browser; files never leave the device.

## Web

### Layout of `apps/web/src`

- `app/`: routes. `/` is the landing page and tool picker; `/record`, `/palette`, `/convert`, `/font` are the tools; `/privacy`, `robots.ts`, `sitemap.ts`
- `components/ui/`: shared design-system primitives copied from NeoImage (shadcn-style). Read them before using them; they already apply classes.
- `components/tool/`: shared tool pieces: `DropZone`, `Panel`/`Field`, `RecentItems`
- `components/{record,palette,convert,font}/`: each tool's UI. `loader.tsx` in each folder is the `next/dynamic({ ssr: false })` entry the route renders.
- `lib/{record,palette,convert,font}/`: each tool's logic. Keep it free of React; most of it is pure and tested in `__tests__/`.
- `lib/files.ts`: picking, drag-and-drop, downloads, ZIP (fflate)
- `lib/storage.ts`: IndexedDB (`idb`): `recent` items per tool, `blobs`, and the `handoff` store used to pass files between tools (`setHandoff` / `takeHandoff`)
- `site/`: brand constants, tool list (`tools.ts`), NeoKit sibling links

### Rules

- Anything that touches media devices, workers, canvas, WebCodecs or WASM renders on the client only.
- Load heavy libraries with dynamic `import()` inside the tool that needs them (mediabunny, ffmpeg.wasm, jSquash, heic2any, gifenc, opentype.js). Opening one tool must never download another tool's dependencies.
- Never import `@jsquash/avif` from its package root: its multi-threaded worker imports itself and makes Turbopack builds hang. Use `lib/convert/avif.ts` (single-threaded).
- Video/audio go through mediabunny first (`lib/convert/media.ts`); ffmpeg.wasm (`lib/convert/ffmpeg.ts`) is only a fallback when WebCodecs can't decode the input. Presets and the settings → encoder mapping live in `lib/convert/options.ts`.
- Font outlines are TrueType-style quadratic contours (`lib/font/model.ts`). OTF comes from opentype.js; TTF, the `kern` table and WOFF are written in `lib/font/export.ts` and `lib/font/sfnt.ts`. Keep the round-trip tests passing.
- Keyboard shortcuts must ignore inputs and open overlays (`lib/overlay-store.ts`).
- `app/globals.css` matches NeoImage's exactly; put component-specific CSS in CSS modules.

### Checks

- `bun run check-types:web` after finishing a feature, `bun run test` for logic changes, `bun run build:web` before shipping.
