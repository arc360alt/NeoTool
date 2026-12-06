# NeoTool

Small creative tools in one place: a screen recorder, a colour palette maker, a file converter and a font editor. Everything runs in your browser. Part of [NeoKit](https://neokit.org).

## Why?

- **Privacy**: Files never leave your device. There is no backend, no account and no analytics.
- **Free**: Every feature, no paywall, MIT licensed.
- **One place**: Four focused utilities behind one shared shell, so you don't need four different sites.

## Tools

- **Recorder** (`/record`): record your screen, a window or a tab (with tab or system audio where the browser supports it), a webcam and a microphone. With both screen and webcam on, the webcam is composited as a draggable, resizable circle or rounded-square bubble. Countdown, pause/resume, timer and live mic level meters. Afterwards, preview, trim and download, or send the clip straight to the Converter. The last 6 recordings are kept in IndexedDB with thumbnails.
- **Palette** (`/palette`): five swatches by default; press Space to generate and lock colours to keep them. Harmonies: analogous, complementary, triadic, split complementary, tetradic and monochrome. Pick colours from an image or the screen (EyeDropper API). Edit each swatch in HEX, RGB, HSL or OKLCH, drag to reorder, and add or remove swatches. Also includes Tailwind-style 50–950 tints and shades, a WCAG 2 + APCA contrast checker with a "nearest passing colour" fix, a linear/radial gradient maker, and a colour-blindness preview. Export to CSS variables, Tailwind v4 `@theme`, Tailwind v3 config, JSON, SVG, PNG or `.ase`, or as labelled SVG swatches for NeoImage. Share links keep the palette in the URL hash; a local library saves palettes.
- **Converter** (`/convert`): batch queue for video, audio and images. Video/audio: MP4, WebM, MOV, MKV in; MP4, WebM, GIF, MP3, WAV and Ogg out, with trim, resize, frame rate, bitrate cap, target size and audio removal. Images: PNG, JPEG, WebP and AVIF (HEIC input), with resize and quality; metadata is always stripped. Presets: Compress for Discord (<10 MB), Web-optimised MP4, Audio only (MP3) and Shrink images. Shows sizes before and after, supports cancelling, and downloads files singly or as a ZIP.
- **Font** (`/font`): a tester (waterfall, custom text, side-by-side comparison, glyph grid, metadata and OpenType feature toggles) and a lightweight editor (point editing with on/off-curve conversion, pen and insert tools, advance width, metric guides, undo/redo, font metrics, kerning pairs). Start new fonts from blank A–Z/a–z/0–9/punctuation glyphs or from the bundled Noto Sans outlines. Export OTF, TTF or WOFF. Projects autosave to IndexedDB.

## How the heavy parts work

| What | How | Loaded |
| --- | --- | --- |
| Video/audio conversion | [mediabunny](https://mediabunny.dev) on WebCodecs, the same approach NeoCut uses | `import()` in the Converter and the Recorder's trim |
| MP3 / AAC encoding | `@mediabunny/mp3-encoder`, `@mediabunny/aac-encoder` (WASM), only registered when the browser lacks the encoder | `import()` at encode time |
| GIF output | mediabunny decodes frames, [gifenc](https://github.com/mattdesl/gifenc) encodes | `import()` for GIF jobs |
| Files WebCodecs can't decode | [ffmpeg.wasm](https://ffmpegwasm.netlify.app) in its own worker; the ~30 MB core comes from jsDelivr the first time | `import()` only on fallback |
| WebP/AVIF when canvas can't encode them | [jSquash](https://github.com/jamsinclair/jSquash) WASM encoders | `import()` on demand |
| HEIC input | [heic2any](https://github.com/alexcorvi/heic2any) (Safari decodes natively) | `import()` for HEIC files |
| Fonts | [opentype.js](https://opentype.js.org) for parsing and OTF; NeoTool writes TTF `glyf`/`loca`, `kern` and WOFF itself | `import()` in the Font tool |
| Colour maths | [culori](https://culorijs.org) | Palette bundle |
| ZIP output | [fflate](https://github.com/101arrowz/fflate) | `import()` when zipping |

Each tool page is a client-only bundle (`next/dynamic` with `ssr: false`), so opening one tool never downloads another tool's libraries.

## Project Structure

- `apps/web/`: Next.js web application
  - `src/app/`: routes (`/`, `/record`, `/palette`, `/convert`, `/font`, `/privacy`, `robots.txt`, `sitemap.xml`)
  - `src/components/{record,palette,convert,font}/`: each tool's UI
  - `src/components/tool/`: shared tool pieces (drop zone, panels, recent items)
  - `src/lib/{record,palette,convert,font}/`: each tool's logic, mostly pure and unit-tested
  - `src/lib/files.ts`, `src/lib/storage.ts`: file helpers, ZIP, IndexedDB and tool-to-tool handoff

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/docs/installation)
- [Docker](https://docs.docker.com/get-docker/) (optional, only for self-hosting)

No database or API keys are needed.

### Setup

```bash
bun install
bun dev:web
```

The application will be available at [http://localhost:3000](http://localhost:3000). Set `NEXT_PUBLIC_SITE_URL` (default `https://tool.neokit.org`) for canonical URLs, the sitemap and Open Graph tags.

### Other scripts

```bash
bun run build:web        # production build
bun run check-types:web  # TypeScript check
bun run test             # unit tests
bun run generate:icons   # regenerate favicons / app icons / OG image from the logo
```

### Self-Hosting with Docker

```bash
docker compose up -d
```

The app will be available at [http://localhost:3200](http://localhost:3200).

## Credits

The UI kit and theme come from [NeoImage](https://image.neokit.org), which is built on [OpenCut](https://github.com/OpenCut-app/OpenCut). The sample font is [Noto Sans](https://notofonts.github.io), licensed under the SIL Open Font License 1.1 (`apps/web/public/fonts/NotoSans-OFL.txt`).

## License

[MIT LICENSE](LICENSE)
