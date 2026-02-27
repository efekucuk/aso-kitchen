// Shared design language for all icon generation modes.
// Written as natural-language scene descriptions (not keyword lists) — this is
// how Nano Banana 2 / Gemini Flash Image produces the best results.

// Full design language for Create mode (no source image — model needs detailed guidance)
const ICON_DESIGN_LANGUAGE = `You are a world-class mobile app icon designer who has created icons for apps with hundreds of millions of downloads. Your work is clean, bold, and unmistakably professional — the kind of icon that makes users tap without hesitation.

VISUAL STYLE:
Create the icon as a polished, high-fidelity digital illustration rendered in a modern mobile icon style. Think of the quality bar set by icons from Supercell, Apple, Spotify, and Duolingo. Use smooth vector-like shapes with subtle depth — soft inner shadows, gentle highlights, and minimal gradients to create dimension without clutter. The illustration style should feel premium and contemporary, like something designed by a top San Francisco design studio in 2025.

COMPOSITION RULES:
The icon must be a single, perfectly square canvas with no rounded corners — the operating system applies its own corner rounding. The subject should fill approximately 70-85% of the canvas, centered, with balanced visual weight. There should be a single, unmistakable focal point — one hero element that reads instantly at 60x60 pixels. Avoid fine details, thin lines, or small elements that disappear at small sizes. Every shape should be bold and confident.

COLOR & LIGHTING:
Use a vibrant, high-contrast color palette with no more than 3-4 dominant colors. Lighting should come from a consistent top-left source, creating soft depth with gentle shadows and highlights. Colors should be saturated and energetic but harmonious — no muddy tones, no washed-out pastels.

STRICT PROHIBITIONS:
Never include text, words, or letters in the icon unless the brand IS a single letter. Never use photographs or photorealistic rendering — only stylized illustration. Never add bezels, frames, device mockups, or UI chrome around the icon. The icon is the entire image — nothing outside it.

BACKGROUND:
The icon must fill the entire square canvas — the icon IS the complete image. Design an appropriate background as part of the icon (solid color, gradient, or scene) just like real App Store icons. Do not leave any empty, black, or transparent areas. Do not render a checkerboard pattern. The icon should look complete and ready to ship as-is.`;

// Compact preamble for Remix/LiveOps modes (source image present — keep prompt short
// so the model can focus on the image input instead of failing on token overload)
const ICON_EDIT_PREAMBLE = `Edit the attached app icon. Output a single square app icon that fills the entire canvas — the icon IS the whole image. Include a designed background as part of the icon, just like real App Store icons. No borders, no device mockups. Keep the same art style and quality as the original. CRITICAL: only modify what the user explicitly asks to change. Every other element — text, colors, shapes, background, composition, characters — must remain exactly as it appears in the original.`;

export function buildRemixPrompt(userInstructions: string): string {
  return `${ICON_EDIT_PREAMBLE}

Only modify what the user explicitly asks to change — everything else must remain identical. Apply these changes: ${userInstructions}`;
}

export function buildLiveOpsPrompt(theme: string): string {
  const themePrompts: Record<string, string> = {
    holiday: `${ICON_EDIT_PREAMBLE}

Create a Holiday/Christmas variant. Keep the original icon's main subject as the focal point. Add tasteful seasonal accents: Santa hat on the character, snowflakes, holly, golden lights, or snow on edges. Shift colors toward rich reds, forest greens, warm golds. The icon must still be recognizable as the same app.`,

    halloween: `${ICON_EDIT_PREAMBLE}

Create a Halloween variant. Keep the original icon's main subject as the focal point. Add spooky accents: witch hat on the character, jack-o-lantern glow, spider webs, ghostly fog, or bat silhouettes. Shift colors toward deep purples, midnight blacks, vibrant oranges. Dark and atmospheric, not childish.`,

    valentines: `${ICON_EDIT_PREAMBLE}

Create a Valentine's Day variant. Keep the original icon's main subject as the focal point. Add romantic accents: heart shapes, rose petals, cupid's arrow, soft glow. Shift colors toward rich pinks, deep reds, rose golds. Elegant and tasteful, not cartoonish.`,

    summer: `${ICON_EDIT_PREAMBLE}

Create a Summer variant. Keep the original icon's main subject as the focal point. Add summer accents: sun rays, tropical leaves, sunglasses on characters, wave patterns. Shift colors toward bright yellows, ocean blues, coral oranges. Fun and vibrant.`,

    newyear: `${ICON_EDIT_PREAMBLE}

Create a New Year variant. Keep the original icon's main subject as the focal point. Add celebratory accents: firework bursts, confetti, champagne bubbles, sparklers. Shift colors toward midnight blacks, rich golds, shimmering silvers. Sophisticated and glamorous.`,
  };

  return themePrompts[theme] || themePrompts.holiday;
}

export function buildCreatePrompt(
  appName: string,
  appDescription: string,
  genre: string,
  stylePreferences?: string
): string {
  // Resolve style preset: if stylePreferences matches a preset ID, use its promptFragment
  let resolvedStyle = stylePreferences;
  if (stylePreferences) {
    const preset = STYLE_PRESETS.find((p) => p.id === stylePreferences);
    if (preset) {
      resolvedStyle = preset.promptFragment;
    }
  }

  const genreGuidance = GENRE_GUIDANCE[genre] || "";
  const genreBlock = genreGuidance ? `\nGENRE-SPECIFIC GUIDANCE:\n${genreGuidance}\n` : "";

  return `${ICON_DESIGN_LANGUAGE}

YOUR TASK — CREATE A NEW APP ICON FROM SCRATCH:
Design a completely new app icon for the following app. The icon should communicate what the app does within a single glance and look like it belongs in the top 10 of the App Store charts — the kind of icon that catches your eye while scrolling and makes you want to tap it.

REFERENCE — WHAT MAKES ICONIC APP ICONS WORK:
Study the design logic of these top icons: Clash Royale uses a bold character close-up with rich depth and an instantly recognizable silhouette. Instagram distills its brand into a simple gradient behind clean line-art. Spotify is pure brand color with a single graphic element. Duolingo fills the frame with an expressive character face. Candy Crush combines vibrant colors with a clear, playful focal point. Each of these reads perfectly at 60px and is stunning at 1024px.

APP DETAILS:
Name: ${appName}
Description: ${appDescription}
Category: ${genre}${resolvedStyle ? `\nStyle direction: ${resolvedStyle}` : ""}
${genreBlock}
Design an icon that instantly communicates "${appName}" at a glance. Choose a single bold visual metaphor for what the app does — one hero element that captures the essence of the product. Make it vibrant, memorable, and unmistakably professional. The icon should feel like it was designed by a premium agency and polished to pixel perfection.

The icon must fill the entire square canvas with a complete design including a background — ready to ship to the App Store as-is.`;
}

// ---------------------------------------------------------------------------
// Variation axes — meaningful creative directions per mode
// ---------------------------------------------------------------------------

export const VARIATION_AXES: Record<string, string[]> = {
  create: [
    "Use a bold maximalist approach with rich depth, layered dimension, and vivid saturated colors that demand attention.",
    "Use a minimal clean approach with a restrained palette, generous whitespace, and simple geometric forms that communicate elegance through reduction.",
    "Use a playful expressive approach with dynamic shapes, energetic composition, and unexpected color combinations that feel fun and approachable."
  ],
  remix: [
    "Apply a subtle conservative touch — make small, refined adjustments that gently evolve the icon while keeping it very close to the original.",
    "Apply a bold dramatic interpretation — take creative liberties with the changes, making them striking and impactful while keeping the icon recognizable.",
    "Apply a modern contemporary shift — reimagine the icon through a current design lens with trendy aesthetics while honoring the original concept."
  ],
  liveops: [
    "Add subtle elegant accents — minimal, tasteful seasonal touches that whisper the theme rather than shout it.",
    "Add bold eye-catching elements — prominent seasonal decorations that make the theme unmistakable and exciting.",
    "Create an atmospheric color and mood shift — transform the overall color palette and lighting to evoke the seasonal feeling without heavy decorative elements."
  ]
};

export function buildReferenceInstruction(count: number): string {
  if (count <= 0) return "";
  return `\n\nREFERENCE IMAGES:\n${count} reference image${count > 1 ? "s are" : " is"} provided for visual inspiration. Draw from their color palettes, art styles, and compositional approaches while creating a completely original icon.`;
}

export function buildBrandColorInstruction(colors: string[]): string {
  if (!colors || colors.length === 0) return "";
  return `\n\nBRAND COLORS:\nUse these exact brand colors as the primary palette: ${colors.join(", ")}. Incorporate them prominently into the icon design.`;
}

export function getVariationInstruction(mode: string, index: number): string {
  const axes = VARIATION_AXES[mode];
  if (!axes || index >= axes.length) return "";
  return `\n\nCREATIVE DIRECTION FOR THIS VARIATION:\n${axes[index]}`;
}

// ---------------------------------------------------------------------------
// Genre-specific icon design guidance
// ---------------------------------------------------------------------------

export const GENRE_GUIDANCE: Record<string, string> = {
  "Games": "Game icons should feel exciting and action-packed. Use a bold character close-up, dramatic lighting, or an iconic game element as the hero. Think Clash Royale, Brawl Stars — faces and characters work exceptionally well. Rich depth and vibrant energy are essential.",
  "Health & Fitness": "Health and fitness icons should communicate energy, vitality, and positive transformation. Use dynamic human silhouettes, heartbeat motifs, or clean athletic imagery. Bright, energizing colors like greens, oranges, and teals work well. Keep it motivating and clean.",
  "Social Networking": "Social app icons should feel warm, inviting, and connected. Use speech bubbles, abstract human connections, or friendly geometric shapes. Gradient backgrounds (like Instagram's) or bold single-color designs (like Twitter) are proven patterns. The icon should feel approachable.",
  "Finance": "Finance icons should project trust, security, and sophistication. Use clean geometric shapes, abstract currency symbols, or shield/growth motifs. Stick to professional palettes — deep blues, greens, golds. Avoid clutter; convey reliability through simplicity.",
  "Productivity": "Productivity icons should feel efficient, organized, and empowering. Use checkmarks, abstract task representations, or clean geometric patterns that suggest order and progress. Bold, confident colors with clean lines. Think Notion, Todoist — clarity is everything.",
  "Photo & Video": "Photo and video icons should celebrate creativity and visual expression. Use camera/lens motifs, color wheels, film elements, or abstract light prisms. Vibrant, creative color palettes work well. The icon should feel like a creative tool.",
  "Music": "Music icons should pulse with rhythm and auditory energy. Use note symbols, sound waves, headphone motifs, or abstract audio visualizations. Bold, dynamic colors that feel energetic. Think Spotify's confident simplicity or Shazam's bold branding.",
  "Food & Drink": "Food and drink icons should feel appetizing, warm, and inviting. Use stylized food items, utensil motifs, or abstract culinary shapes. Warm colors — reds, oranges, yellows, rich browns. The icon should make you feel hungry or excited to discover.",
  "Education": "Education icons should feel enlightening, accessible, and trustworthy. Use book motifs, graduation caps, lightbulb moments, or abstract knowledge symbols. Clean, friendly colors — blues, greens, warm yellows. Balance authority with approachability.",
  "Utilities": "Utility icons should communicate function and reliability above all. Use the tool's primary metaphor — flashlight, calculator, compass — rendered with maximum clarity. Clean, high-contrast designs that read instantly. Less personality, more pure function."
};

// ---------------------------------------------------------------------------
// Style presets
// ---------------------------------------------------------------------------

export interface StylePreset {
  id: string;
  label: string;
  description: string;
  promptFragment: string;
}

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: "flat",
    label: "Flat",
    description: "Clean & modern",
    promptFragment: "Render in a clean flat design style with solid colors, sharp geometric shapes, and zero gradients or shadows. Think Google Material Design icons — bold, simple, immediately readable. Use a limited palette of 2-3 flat colors with strong contrast."
  },
  {
    id: "3d",
    label: "3D",
    description: "Rich & dimensional",
    promptFragment: "Render as a rich 3D illustration with soft volumetric lighting, smooth rounded forms, and subtle reflections. Think Pixar or Nintendo character quality — friendly, polished, and dimensional. Use soft shadows and highlights to create depth that pops off the screen."
  },
  {
    id: "glassmorphism",
    label: "Glass",
    description: "Frosted & translucent",
    promptFragment: "Render in a glassmorphism style with frosted translucent surfaces, subtle refraction effects, and luminous highlights. Think Apple's visionOS aesthetic — ethereal, premium, and modern. Use layered glass-like planes with soft blurred backgrounds visible through semi-transparent elements."
  },
  {
    id: "pixel-art",
    label: "Pixel",
    description: "Retro & nostalgic",
    promptFragment: "Render as crisp pixel art with a visible pixel grid, limited color palette (16-32 colors), and deliberate low-resolution charm. Think classic SNES/GBA era game icons — nostalgic, charming, and immediately recognizable. Each pixel should be intentional with clean anti-aliasing on the outer edges only."
  }
];
