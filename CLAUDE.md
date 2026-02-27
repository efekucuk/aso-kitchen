# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

IconForge is a web app that generates and remixes mobile app icons using Google's Nano Banana 2 (Gemini 3.1 Flash Image) via Replicate. Three modes: Remix (edit existing icons), LiveOps (seasonal variants), and Create (from scratch). The product spec lives in `product.MD`.

## Tech Stack

- **Framework:** Next.js 16 (App Router), TypeScript
- **Styling:** Tailwind CSS v4 + shadcn/ui (new-york style, neutral base)
- **Fonts:** Space Grotesk (sans) + JetBrains Mono (mono) via next/font
- **AI:** Replicate API (`google/nano-banana-2` for generation, `lucataco/remove-bg` for background removal)
- **App Data:** Apple iTunes Lookup API
- **Animations:** Framer Motion (`motion/react`)
- **Storage:** localStorage (history persistence, 200 item cap)
- **Deployment:** Vercel

## Common Commands

```bash
npm run dev          # Start dev server
npm run build        # Production build
npm run lint         # Run ESLint
npx shadcn@latest add <component>  # Add shadcn/ui component
```

## Environment Variables

Only one required: `REPLICATE_API_TOKEN` in `.env.local`. No database, no auth.

## Architecture

### Layout (Dashboard style)

```
┌─ SidebarProvider ───────────────────────────────────────┐
│ ┌── AppSidebar ──┐  ┌── SidebarInset ────────────────┐ │
│ │ Logo + New btn  │  │ WorkspaceToolbar (mode tabs)   │ │
│ │ Search          │  ├────────────┬───────────────────┤ │
│ │ History groups  │  │ ConfigPanel│ Canvas            │ │
│ │ (Today, etc.)   │  │ (form +    │ (ResultGrid or    │ │
│ │                 │  │  generate) │  EmptyCanvas)     │ │
│ └─────────────────┘  └────────────┴───────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

Responsive: <1024px stacks ConfigPanel above Canvas. Sidebar uses shadcn's built-in mobile sheet behavior.

### API Routes

```
POST /api/generate    → Replicate (image gen) + bg removal → array of results
POST /api/upscale     → Re-generate single image at higher resolution
GET  /api/lookup      → iTunes Lookup API (app data + icons)
GET  /api/poll/[id]   → Poll Replicate prediction status
```

All Replicate calls are server-side — the API token is never exposed to the client.

### Key Files

- `components/icon-forge.tsx` — Root orchestrator: holds all state, wires sidebar + workspace
- `components/config-panel.tsx` — Left column: mode-specific form + batch selector + generate button
- `components/canvas.tsx` — Right column: result grid or empty state
- `components/app-sidebar.tsx` — History sidebar with search and date grouping
- `lib/prompts.ts` — All prompt templates (natural language, not keyword lists)
- `lib/replicate.ts` — Replicate API helpers (`createPrediction`, `removeBackground`, `pollPrediction`)
- `lib/use-generation.ts` — Shared generate + poll + upscale logic
- `lib/use-history.ts` — History CRUD with localStorage sync
- `lib/storage.ts` — localStorage utilities, thumbnail generation, date grouping
- `lib/types.ts` — All TypeScript types
- `components/ui/` — shadcn/ui (auto-generated, don't edit manually)

### Data Flow

1. `icon-forge.tsx` builds `GenerateParams` from form state and calls `useGeneration().generate()`
2. `generate()` POSTs to `/api/generate` with mode, prompt, optional image URL, batch size, and resolution
3. API route constructs full prompt via `lib/prompts.ts`, fires parallel Replicate calls for batch
4. Each result goes through `removeBackground()` post-processing
5. Client polls incomplete predictions via `/api/poll/[id]` every 2s
6. On success, thumbnails are generated (64x64 canvas) and item is saved to history via `useHistory()`
7. Upscale re-generates a single result at higher resolution via `/api/upscale`

### Resolution Strategy

Default generation at `1K`. Users can upscale individual results to `2K` or `4K` on demand. Valid Replicate values: `"1K"`, `"2K"`, `"4K"` only.

## Keyboard Shortcuts

- `Cmd+Enter` — Generate (when form is valid)
- `Cmd+N` — New generation (clear workspace)

## Design Conventions

- Dark mode only (OKLch color space), primary accent: electric blue `oklch(0.623 0.214 259.815)`
- Notion/Linear aesthetic — clean, spacious, tool-like feel
- Animations: subtle and fast (150–300ms), spring-based tab transitions
- Transparent PNG output with checkerboard preview pattern (`.checkerboard` CSS class)
- All UI components from shadcn/ui — use the existing component library

## Replicate API Notes

- Model: `google/nano-banana-2` — always `aspect_ratio: "1:1"`, `output_format: "png"`
- Resolution param: `"0.5K"`, `"1K"`, `"2K"`, `"4K"`
- Background removal: `lucataco/remove-bg` model, applied post-generation
- Batch generation: separate parallel API calls with prompt variation suffixes
- iTunes icon URLs: replace `512x512bb` with `1024x1024bb` for high-res

## Deployment

Vercel with `maxDuration: 60` on API routes (in `vercel.json`). On free tier, skip the `Prefer: wait` header and use client-side polling instead.
