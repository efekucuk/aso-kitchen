# IconForge - App Icon Generator

## Product Overview

IconForge is a web app that generates and remixes mobile app icons using Google's Nano Banana 2 (Gemini 3.1 Flash Image) via Replicate. Three modes: edit an existing icon with custom instructions, generate seasonal LiveOps variants, or create icons from scratch. Deployed on Vercel as a Next.js app.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14+ (App Router) |
| Styling | Tailwind CSS + shadcn/ui components |
| Image Generation | Replicate API (`google/nano-banana-2`) |
| App Store Data | Apple iTunes Lookup API |
| Deployment | Vercel |
| Language | TypeScript |

---

## Architecture

```
Browser (Next.js frontend)
  |
  v
Next.js API Routes (/api/*)
  |
  ├── /api/generate     --> Replicate API (google/nano-banana-2)
  ├── /api/lookup        --> iTunes Lookup API (fetch icon + metadata)
  └── /api/poll          --> Replicate prediction polling
```

All Replicate calls happen server-side via API routes. The `REPLICATE_API_TOKEN` env var is never exposed to the client.

---

## Replicate API Integration

### Model: `google/nano-banana-2`

**Endpoint:** `https://api.replicate.com/v1/models/google/nano-banana-2/predictions`

**Key input parameters:**

| Parameter | Value for IconForge |
|-----------|-------------------|
| `prompt` | Constructed from system prompt + user input (see Prompt Engineering section) |
| `image` | URL of the uploaded/fetched icon (for edit modes). Pass as a string URL. |
| `aspect_ratio` | Always `"1:1"` (app icons are square) |
| `output_format` | `"png"` |
| `resolution` | `"1K"` (1024x1024, ideal for app icons) |

**How to call:**

```typescript
const response = await fetch(
  "https://api.replicate.com/v1/models/google/nano-banana-2/predictions",
  {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${process.env.REPLICATE_API_TOKEN}`,
      "Content-Type": "application/json",
      "Prefer": "wait=60"
    },
    body: JSON.stringify({
      input: {
        prompt: constructedPrompt,
        image: imageUrl, // optional, only for edit modes
        aspect_ratio: "1:1",
        output_format: "png"
      }
    })
  }
);
```

**Polling:** If `Prefer: wait=60` times out (status is `"starting"` or `"processing"`), poll `GET /v1/predictions/{id}` every 2 seconds until `status === "succeeded"` or `"failed"`.

**Output:** `response.output` will be a URL string pointing to the generated PNG image hosted on Replicate's CDN.

**Batch generation (1-3 images):** Fire N parallel API calls (where N = user's selected count). Do NOT use `num_images` param - instead make separate calls for variation. Each call gets a slightly varied prompt suffix (e.g., append "variation 1", "variation 2") to ensure distinct outputs.

---

## Apple App Store Icon Fetching

### iTunes Lookup API

**How it works:**
1. User pastes an App Store URL like `https://apps.apple.com/us/app/spotify-music/id324684580`
2. Extract the numeric ID from the URL using regex: `/id(\d+)/`
3. Call: `https://itunes.apple.com/lookup?id={APP_ID}`
4. Response JSON contains:
   - `results[0].artworkUrl512` - 512x512 icon URL
   - `results[0].artworkUrl100` - 100x100 icon URL (for thumbnails)
   - `results[0].trackName` - App name
   - `results[0].description` - App description (useful for Freestyle Generate mode)
   - `results[0].primaryGenreName` - Category
5. To get a higher-res icon, replace `512x512` in the URL with `1024x1024`:
   ```typescript
   const hiResIcon = artworkUrl512.replace("512x512bb", "1024x1024bb");
   ```

**Implementation (API route):**

```typescript
// /api/lookup/route.ts
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const url = searchParams.get("url");
  const match = url?.match(/id(\d+)/);
  if (!match) return Response.json({ error: "Invalid App Store URL" }, { status: 400 });

  const res = await fetch(`https://itunes.apple.com/lookup?id=${match[1]}`);
  const data = await res.json();
  const app = data.results?.[0];

  if (!app) return Response.json({ error: "App not found" }, { status: 404 });

  return Response.json({
    name: app.trackName,
    icon: app.artworkUrl512?.replace("512x512bb", "1024x1024bb"),
    iconThumb: app.artworkUrl100,
    description: app.description,
    genre: app.primaryGenreName
  });
}
```

**CORS note:** The iTunes API is called server-side (from the API route), so no CORS issues.

---

## Three Features / Modes

### Mode 1: Remix (Edit Existing Icon)

**User flow:**
1. User uploads an icon OR pastes an App Store URL
2. If URL: we fetch the icon via iTunes Lookup API and display it
3. User types freeform instructions (e.g., "Make it more minimalist", "Add a golden gradient background", "Make the character look angry")
4. User selects batch size: 1, 2, or 3
5. Click "Generate" - shows loading state with skeleton cards
6. Results appear as icon cards with download buttons

**Prompt construction:**
```
You are an expert mobile app icon designer. You are editing an existing app icon.

RULES FOR APP ICON DESIGN:
- App icons are always perfectly square with no rounded corners (the OS adds rounding)
- Icons must be instantly recognizable at 60x60px and beautiful at 1024x1024px
- Use bold, simple shapes with minimal detail - icons are tiny on screen
- Colors should be vibrant and high-contrast
- Avoid text in icons unless it's a single letter/number that IS the brand
- Avoid photographs - use stylized illustrations or clean graphic design
- The icon should have a single clear focal point
- Maintain visual weight balance
- Use lighting/shadows to add depth but keep it clean
- Background should be a solid or simple gradient, not complex

EDITING TASK:
The attached image is the current app icon. Apply the following changes while preserving the core identity and recognizability of the icon:

{user_instructions}

Generate a single polished app icon. Square format, no rounded corners, no background artifacts.
```

### Mode 2: LiveOps Pack (Seasonal Variants)

**User flow:**
1. User uploads an icon OR pastes an App Store URL
2. User selects a theme from the available options
3. User selects batch size: 1, 2, or 3
4. Click "Generate" - loading state
5. Results appear as themed icon variants with download buttons

**Available themes (MVP - 2 categories):**

**Holiday Season (Christmas/Winter):**
```
You are an expert mobile app icon designer creating a Holiday Season / Christmas variant of an existing app icon.

RULES FOR APP ICON DESIGN:
[same core rules as above]

SEASONAL VARIANT RULES:
- The icon must remain instantly recognizable as the same app
- Add festive holiday elements tastefully - don't overwhelm the original design
- Allowed additions: Santa hat on character/mascot, snowflakes, holly, subtle snow overlay, red/green/gold accent colors, gift ribbon, twinkling lights, candy cane accents
- Replace or tint the background with a wintery/festive color scheme (deep red, forest green, midnight blue with snow, warm gold)
- Keep the main subject/logo of the icon clearly visible and dominant
- The holiday elements should feel premium and polished, not clip-art
- Think: "How would a top-10 app on the App Store do their Christmas icon?"

Generate a festive Holiday/Christmas variant of this app icon. Square format, no rounded corners.
```

**Halloween (Spooky):**
```
You are an expert mobile app icon designer creating a Halloween / Spooky variant of an existing app icon.

RULES FOR APP ICON DESIGN:
[same core rules as above]

SEASONAL VARIANT RULES:
- The icon must remain instantly recognizable as the same app
- Add spooky/Halloween elements tastefully - don't overwhelm the original design
- Allowed additions: jack-o-lantern glow, bat silhouettes, spider web in corner, witch hat on character/mascot, ghostly aura, eerie eyes, subtle fog/mist
- Replace or tint the background with a dark/spooky color scheme (deep purple, black, orange, neon green glow, moonlit blue)
- Keep the main subject/logo of the icon clearly visible and dominant
- The Halloween elements should feel premium and polished, not childish
- Think: "How would Supercell or King do their Halloween icon?"

Generate a spooky Halloween variant of this app icon. Square format, no rounded corners.
```

### Mode 3: Create (Generate From Scratch)

**User flow:**
1. User either:
   - Pastes an App Store URL (we fetch name, description, genre automatically)
   - OR types a description of their app manually
2. User can optionally add style preferences (e.g., "minimalist", "3D", "flat design", "game-style")
3. User selects batch size: 1, 2, or 3
4. Click "Generate" - loading state
5. Results appear as icon options with download buttons

**Prompt construction:**
```
You are an expert mobile app icon designer. You are creating a brand new app icon from scratch.

RULES FOR APP ICON DESIGN:
- App icons are always perfectly square with no rounded corners (the OS adds rounding)
- Icons must be instantly recognizable at 60x60px and beautiful at 1024x1024px
- Use bold, simple shapes with minimal detail - icons are tiny on screen
- Colors should be vibrant and high-contrast
- Avoid text in icons unless it's a single letter/number that IS the brand
- Avoid photographs - use stylized illustrations or clean graphic design
- The icon should have a single clear focal point
- Maintain visual weight balance
- Use lighting/shadows to add depth but keep it clean
- Background should be a solid or simple gradient, not complex

WHAT MAKES TOP APP ICONS GREAT:
- Clash Royale: Bold character close-up, rich colors, depth, instantly recognizable silhouette
- Instagram: Simple gradient with a clean line-art camera icon
- Spotify: Pure green with clean white sound waves
- Duolingo: Character face filling the frame, bright green, expressive
- Candy Crush: Vibrant colors, clear candy element, playful but polished

APP DETAILS:
Name: {app_name}
Description: {app_description}
Category: {genre}
{style_preferences ? "Style preferences: " + style_preferences : ""}

Create a stunning, professional app icon for this app. It should look like it belongs in the top charts of the App Store. Square format, no rounded corners, no background artifacts. Bold, memorable, and instantly communicates what the app does.
```

---

## UI/UX Specification

### Design System

**Philosophy:** Clean, minimal, professional. Think Linear/Vercel aesthetic. No "AI tool" vibes. The tool should feel like a premium design utility.

**Use shadcn/ui components** throughout for consistency:
- `Card` for icon results
- `Button` for actions
- `Input` and `Textarea` for text fields
- `Tabs` for the three modes
- `Select` for batch size and theme selection
- `Skeleton` for loading states
- `Dialog` for image preview/download
- `Badge` for mode labels

**Color palette:**
- Background: neutral-950 (near-black)
- Surface: neutral-900 with subtle border (neutral-800)
- Primary accent: A single vibrant color (e.g., orange-500 or emerald-500 - pick one)
- Text: neutral-50 (primary), neutral-400 (secondary)
- Keep it dark mode only for MVP

**Typography:**
- Use a clean geometric sans-serif from Google Fonts (e.g., "Geist" or "Satoshi" or "General Sans")
- Headings: Semi-bold
- Body: Regular weight, good letter-spacing

**Layout:**
- Max-width container (max-w-3xl), centered
- Generous padding and spacing
- Single-column layout, no sidebar

### Page Structure

```
[Header]
  Logo/Name: "IconForge" (left)
  GitHub link (optional, right)

[Hero - very compact]
  One-liner: "Generate stunning app icons in seconds"
  Subtle subtext

[Mode Tabs - horizontal, full-width]
  [ Remix ] [ LiveOps ] [ Create ]

[Input Section - changes based on active tab]
  -- Shared across Remix + LiveOps --
  Icon source toggle: [Upload] [App Store URL]
    - Upload: drag-and-drop zone with preview
    - URL: text input with "Fetch" button, shows preview after fetch

  -- Remix specific --
  Textarea: "Describe your changes..."

  -- LiveOps specific --
  Theme selector: dropdown or segmented control (Holiday Season | Halloween)

  -- Create specific --
  App source toggle: [App Store URL] [Describe Manually]
    - URL: text input (fetches name + description + genre)
    - Manual: App name input + description textarea
  Optional: Style preferences input

  -- Shared across all --
  Batch size selector: [1] [2] [3] (segmented/radio group)
  [Generate] button (full-width, prominent)

[Results Section]
  Grid of generated icons (1-3 cards depending on batch size)
  Each card:
    - Large icon preview (click to enlarge)
    - Download button (PNG, 1024x1024)
  Empty state: subtle placeholder text

[Footer]
  "Powered by Nano Banana 2" + Replicate link
```

### Animations & Micro-interactions

- **Tab switching:** Smooth underline indicator transition (CSS transition on the active tab marker)
- **Icon fetch from URL:** Subtle fade-in when the icon loads after fetching
- **Generate button:** Slight scale-down on press (active:scale-95), disabled state while generating
- **Loading state:** Skeleton pulse animation on result cards + a small spinner on the Generate button text
- **Results appearing:** Staggered fade-in-up for each result card (card 1 at 0ms, card 2 at 100ms, card 3 at 200ms)
- **Download button hover:** Subtle background fill transition
- **Drag-and-drop zone:** Border color change + slight scale on dragover
- **Image preview:** Click to open Dialog with full-size preview, smooth scale-in animation

Keep animations subtle and fast (150-300ms). No bouncy/playful animations. Everything should feel snappy and professional.

---

## File Structure

```
/app
  /page.tsx                    # Main page with all three modes
  /layout.tsx                  # Root layout with fonts, metadata
  /globals.css                 # Tailwind base + shadcn theme vars
  /api
    /generate/route.ts         # Replicate API call
    /lookup/route.ts           # iTunes Lookup API
    /poll/[id]/route.ts        # Poll Replicate prediction status
/components
  /icon-forge.tsx              # Main app component (state management)
  /mode-tabs.tsx               # Tab navigation for 3 modes
  /icon-input.tsx              # Upload + URL input shared component
  /remix-mode.tsx              # Remix mode form
  /liveops-mode.tsx            # LiveOps mode form
  /create-mode.tsx             # Create mode form
  /batch-selector.tsx          # 1/2/3 batch size picker
  /result-grid.tsx             # Generated icons display grid
  /result-card.tsx             # Single result icon card
  /image-preview-dialog.tsx    # Full-size image preview modal
  /ui/                         # shadcn/ui components (button, card, input, etc.)
/lib
  /replicate.ts                # Replicate API helper functions
  /itunes.ts                   # iTunes lookup helper
  /prompts.ts                  # All prompt templates
  /utils.ts                    # CN helper, etc.
```

---

## Environment Variables

```env
REPLICATE_API_TOKEN=r8_xxxxxxxxxxxx
```

That's the only required env var. No database, no auth for MVP.

---

## API Routes Detail

### POST /api/generate

**Request body:**
```typescript
{
  mode: "remix" | "liveops" | "create",
  prompt: string,            // user's text input (remix/create)
  imageUrl?: string,         // URL of existing icon (remix/liveops) - either uploaded or fetched
  theme?: string,            // "holiday" | "halloween" (liveops only)
  appName?: string,          // for create mode
  appDescription?: string,   // for create mode
  genre?: string,            // for create mode
  stylePreferences?: string, // for create mode
  batchSize: 1 | 2 | 3
}
```

**Logic:**
1. Construct the full prompt based on mode (use templates from `/lib/prompts.ts`)
2. For batch sizes > 1, fire parallel Replicate calls with slight prompt variations
3. Use `Prefer: wait=60` header for synchronous response
4. If any call returns `"starting"` or `"processing"`, return the prediction IDs for client-side polling
5. Return array of image URLs or prediction IDs

**Response:**
```typescript
{
  results: Array<{
    imageUrl?: string,      // if completed
    predictionId?: string,  // if still processing
    status: "succeeded" | "processing" | "starting" | "failed"
  }>
}
```

### GET /api/poll/[id]

**Logic:** Fetch prediction status from Replicate. Return status + image URL if done.

### GET /api/lookup?url={appStoreUrl}

**Logic:** Parse App Store URL, call iTunes Lookup API, return structured app data + icon URL.

---

## Image Upload Handling

For MVP, use client-side image handling:
1. User drops/selects an image file
2. Convert to base64 data URL on the client
3. Send the data URL to the `/api/generate` route
4. The API route uploads it to Replicate (Replicate accepts data URLs for image inputs)

Alternatively, if data URLs cause issues with Replicate:
- Use Replicate's file upload endpoint or a temporary file hosting solution
- For MVP, data URLs should work fine since icons are small files (< 1MB typically)

---

## Prompt Engineering Notes

### Why these prompts work well with Nano Banana 2:
- **Explicit constraints up front:** The model follows rules better when they're stated clearly before the creative task
- **Concrete examples:** Mentioning real apps (Clash Royale, Instagram) gives the model strong reference points
- **Negative instructions:** "No rounded corners", "no text", "no photographs" prevent common failure modes
- **Quality anchoring:** Phrases like "top charts of the App Store" and "premium and polished" push output quality up
- **Single focal point rule:** Prevents the model from generating cluttered icons

### Tips for best results:
- Always specify "square format, no rounded corners" - models often add iOS-style rounding
- "No background artifacts" prevents floating elements outside the icon boundary
- For LiveOps, emphasizing "must remain instantly recognizable" is critical - without this, the model sometimes redesigns the entire icon
- The variation suffix ("variation 1/2/3") for batch generation ensures the model doesn't just produce near-identical outputs

---

## Deployment

### Vercel Setup

1. Push to GitHub
2. Connect repo to Vercel
3. Add `REPLICATE_API_TOKEN` as an environment variable in Vercel dashboard
4. Deploy

### vercel.json (if needed)

```json
{
  "functions": {
    "app/api/**/*.ts": {
      "maxDuration": 60
    }
  }
}
```

The 60-second max duration is important because Replicate predictions can take 10-30 seconds for image generation. Vercel's default timeout on free tier is 10 seconds, so this needs to be set.

**Note:** 60-second function duration requires Vercel Pro plan. On free tier (10s limit), always use the polling pattern:
1. POST to Replicate with no `Prefer` header (returns immediately with prediction ID)
2. Client polls `/api/poll/[id]` every 2 seconds
3. Each poll is a fast GET request (well within 10s)

---

## Future Enhancements (Post-MVP)

- Google Play Store support (icon fetching from Play Store URLs)
- More LiveOps themes: Valentine's Day, Summer/Beach, Anniversary/Birthday, New Year, Back to School
- Style presets for Create mode (Flat, 3D, Glassmorphism, Pixel Art, etc.)
- Side-by-side comparison with original icon
- Icon history / gallery of past generations
- Auth + saved projects
- Bulk export (all sizes: 1024, 512, 180, 120, 60)
- A/B testing mode: generate two variants and get a shareable vote link