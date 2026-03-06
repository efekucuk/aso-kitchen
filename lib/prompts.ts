// Shared design language for all icon generation modes.
// Written as natural-language scene descriptions (not keyword lists) — this is
// how Nano Banana 2 / Gemini Flash Image produces the best results.

// Full design language for Create mode (no source image — model needs detailed guidance)
const ICON_DESIGN_LANGUAGE = `You are a world-class mobile app icon designer. Your work is clean, bold, and unmistakably professional.

VISUAL STYLE:
Polished, high-fidelity icon that belongs in the top 10 of its App Store category. Smooth shapes with subtle depth (soft shadows, gentle highlights). Premium and contemporary. Match the aesthetic standard of the app's category — clean and minimal for productivity, rich and dimensional for games, warm and inviting for lifestyle.

COMPOSITION:
Output a single 1024x1024 opaque square. Artwork must extend to all four edges — no margins, no internal rounded rectangle. The OS applies corner masks. Fill 70-85% of canvas with a single bold focal point that reads at 60x60px. Avoid fine details that vanish at small sizes.

COLOR & LIGHTING:
Clean, confident palette with 2-3 dominant colors. Top-left lighting with soft depth. Let the app's category guide the palette intensity — bold and saturated for games (like Clash Royale), restrained and professional for finance (like Revolut), warm and approachable for lifestyle (like Headspace). Avoid neon glows or rainbow gradients unless the category calls for high energy.

PROHIBITIONS:
Avoid text, words, or letters in the icon unless specifically requested. No photographs or photorealistic rendering. No bezels, frames, device mockups. No internal rounded rectangle or app-icon shape — artwork goes edge-to-edge with sharp corners.

BACKGROUND:
Design an appropriate background as part of the icon (solid color, subtle gradient, or scene). Fully opaque, no transparency, no checkerboard. Ready to ship to Apple as-is.`;

// Compact preamble for Remix/LiveOps modes (source image present — keep prompt short
// so the model can focus on the image input instead of failing on token overload)
const ICON_EDIT_PREAMBLE = `Edit the attached app icon. Output a single 1024×1024 opaque square image. The artwork must extend fully to all four edges with sharp 90° corners — do NOT draw a rounded rectangle or app-icon shape inside the canvas. The OS applies the corner mask. Include a designed background as part of the icon, just like real App Store icons. No borders, no device mockups, no internal rounded frame. Keep the same art style and quality as the original. CRITICAL: only modify what the user explicitly asks to change. Every other element — text, colors, shapes, background, composition, characters — must remain exactly as it appears in the original.`;

export function buildRemixPrompt(userInstructions: string): string {
  return `${ICON_EDIT_PREAMBLE}

Only modify what the user explicitly asks to change — everything else must remain identical. Apply these changes: ${userInstructions}`;
}

export function buildLiveOpsPrompt(theme: string): string {
  const themePrompts: Record<string, string> = {
    halloween: `${ICON_EDIT_PREAMBLE}

Create a Halloween variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add spooky accents around the subject: a witch hat or devil horns on the character, jack-o-lantern glow emanating from behind, spider web strands in one corner, ghostly fog at the base, or tiny bat silhouettes in the background. Shift the overall color temperature toward deep purples, midnight blacks, and vibrant oranges while keeping the subject's core colors recognizable. The mood should be dark and atmospheric like a premium mobile game Halloween event — think Clash Royale or Candy Crush Halloween editions. Not childish or cartoonish.`,

    holiday: `${ICON_EDIT_PREAMBLE}

Create a Christmas/Holiday variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add festive accents around the subject: a Santa hat on the main character or element, soft snow accumulation on top edges, a few delicate snowflakes falling in the background, tiny string lights or holly berries as border decoration. CRITICAL COLOR GUIDANCE: Do NOT turn the entire icon green. Keep the subject's original core colors intact. Only add red and gold as accent colors through the decorative elements — a red Santa hat, gold string lights, red holly berries. The background can shift slightly warmer but should not drastically change hue. Think of how Spotify, Duolingo, or Clash Royale do holiday icons — the brand is still instantly recognizable, just decorated.`,

    newyear: `${ICON_EDIT_PREAMBLE}

Create a New Year's Eve variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add celebratory accents: golden firework bursts or sparkler trails in the background, a few pieces of metallic confetti scattered around, tiny champagne bubble particles rising, or a subtle glitter/shimmer overlay on the subject. Shift the color temperature toward a rich midnight palette — deep navy or black background tones with shimmering golds, silvers, and occasional pops of champagne rose. The vibe should feel like a premium countdown event — glamorous and sophisticated, like a luxury brand New Year's campaign.`,

    valentines: `${ICON_EDIT_PREAMBLE}

Create a Valentine's Day variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add romantic accents: small floating heart shapes around the subject, a few rose petal silhouettes drifting in the background, a soft warm glow or bokeh effect behind the subject, or a subtle cupid's arrow motif. Shift the color palette toward warm tones — rich pinks, deep reds, and rose gold highlights — but keep the subject's core identity colors. Think elegant and tasteful like a premium dating app or luxury brand Valentine's campaign, not a cheap greeting card. No excessive hearts everywhere.`,

    stpatricks: `${ICON_EDIT_PREAMBLE}

Create a St. Patrick's Day variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add lucky Irish accents: a small shamrock or four-leaf clover tucked near the subject, a subtle rainbow arc in the background, tiny gold coin accents, or a leprechaun hat on the character. CRITICAL: Do NOT flood the icon with green — keep the subject's original colors. Use emerald green and gold only as accent colors in the decorative elements. The background can pick up a slight warm green tint but should not become a green wash. Think festive pub energy, not "everything is green."`,

    easter: `${ICON_EDIT_PREAMBLE}

Create an Easter/Spring variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add spring accents: tiny decorated Easter eggs tucked around the edges, small flower blossoms or cherry blossom petals floating in the background, soft pastel light rays, or a pair of bunny ears on the character. Shift the color temperature toward fresh spring pastels — soft lavender, mint green, warm yellow, and petal pink — but as a gentle tint, not a total recolor. The vibe should feel fresh and cheerful like a Candy Crush spring event — playful but polished, not childish.`,

    summer: `${ICON_EDIT_PREAMBLE}

Create a Summer variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add tropical summer accents: sunglasses on the character, a small palm tree or tropical leaf in the background, sun rays or lens flare emanating from a corner, a subtle wave pattern at the base, or a surfboard leaning nearby. Shift colors toward vibrant warm tones — bright sunshine yellows, ocean blues, coral oranges, and tropical teals — while keeping the subject recognizable. The energy should feel like a summer beach party event in a top mobile game — fun, energetic, and sun-drenched. Think Supercell summer skins or Fortnite summer events.`,

    backtoschool: `${ICON_EDIT_PREAMBLE}

Create a Back to School variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add academic accents: a graduation cap or pencil on the character, notebook paper texture in the background, small floating elements like rulers, stars, or ABC letters around the edges, or a subtle chalkboard/blackboard texture behind the subject. Use a palette of classic school colors — warm yellows (pencil/bus yellow), red (apple red), navy blue, and forest green — as accents only, keeping the subject's core identity. The vibe should feel exciting and fresh like the first day of school — think Duolingo's education events or a premium kids' app seasonal update.`,

    thanksgiving: `${ICON_EDIT_PREAMBLE}

Create a Thanksgiving/Harvest variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add autumn harvest accents: a few falling maple leaves in warm oranges and reds around the edges, a small cornucopia or pumpkin accent near the base, a pilgrim hat on the character, or soft warm golden-hour lighting washing over the scene. Shift the color temperature toward rich autumnal warmth — burnt orange, deep amber, burgundy red, and harvest gold — while keeping the subject's core colors visible. The mood should feel cozy and abundant, like a premium food delivery app's Thanksgiving campaign. Not cartoonish.`,

    worldcup: `${ICON_EDIT_PREAMBLE}

Create a World Cup / Sports Event variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add athletic event accents: a small trophy or medal near the subject, stadium floodlight beams in the background, confetti or ticker tape falling, a subtle grass field texture at the base, or tiny flag bunting in the background. Keep the color palette energetic with stadium greens, championship golds, and bold primary colors as accents — but do not recolor the subject. The vibe should feel like a global sports celebration — electrifying and competitive, like FIFA or ESPN event branding. Think premium sports app seasonal events.`,

    lunar: `${ICON_EDIT_PREAMBLE}

Create a Lunar New Year variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add festive Chinese/Lunar New Year accents: a red lantern hanging in the background, subtle gold cloud motifs or auspicious patterns at the edges, a few red and gold firecrackers, or a zodiac animal silhouette in the background. CRITICAL: Use rich imperial red and gold as accent colors — these should frame and decorate around the subject, not replace its original colors. Add subtle golden sparkle or bokeh effects for a prosperous feel. The mood should feel auspicious and premium — think luxury brand Lunar New Year campaigns or Genshin Impact festival events. Elegant, not cluttered.`,

    blackfriday: `${ICON_EDIT_PREAMBLE}

Create a Black Friday / Cyber Sale variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add deal-event accents: a bold diagonal sale banner or tag in one corner, neon glow effects (electric cyan, hot magenta, or laser green) outlining the subject, subtle circuit-board or digital grid lines in the background, or a "flash" starburst behind the subject. Shift the background toward deep blacks or very dark navy to create contrast, with neon/electric accents that pop. Keep the subject's core colors but add a subtle neon rim light. The vibe should feel like a high-energy tech sale event — premium urgency without looking cheap. Think Amazon or Apple event aesthetics.`,

    anniversary: `${ICON_EDIT_PREAMBLE}

Create an Anniversary / Celebration variant. Keep the original icon's main subject as the absolute focal point — it must remain the dominant element. Add milestone celebration accents: a small party hat or crown on the character, metallic confetti and streamers around the edges, a subtle spotlight or golden glow behind the subject, or a small "celebration" ribbon/banner. Use a luxurious palette of golds, silvers, and the app's brand colors enhanced with metallic sheen and sparkle effects. The vibe should feel like a milestone worth celebrating — premium and festive, like an app celebrating 100M downloads. Think how major apps like TikTok or Instagram celebrate anniversaries.`,
  };

  return themePrompts[theme] || themePrompts.holiday;
}

/**
 * Detect if the user explicitly requested text in the icon.
 * Returns a TEXT IN ICON instruction block if found, empty string otherwise.
 */
function detectTextRequest(description: string): string {
  const patterns = [
    /with\s+["']?(\w[\w\s]*?)["']?\s+text/i,
    /text\s+(?:that\s+)?(?:says?|reading|showing)\s+["']?(.+?)["']?(?:\s+on|\s*$)/i,
    /include\s+(?:the\s+)?(?:text|word|name)\s+["']?(.+?)["']?(?:\s+on|\s+in|\s*$)/i,
    /["'](\w[\w\s]*?)["']\s+(?:text|written|displayed)/i,
  ];

  for (const pattern of patterns) {
    const match = description.match(pattern);
    if (match && match[1]) {
      const extractedText = match[1].trim();
      return `

TEXT IN ICON:
The user has specifically requested text in this icon. Include the text "${extractedText}" prominently and legibly in the icon design. Make it an integral part of the composition — clean, well-kerned typography that looks intentionally designed, not slapped on. The text should be readable even at 60x60 pixels.`;
    }
  }

  return "";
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

  // Detect if user explicitly requested text in the icon
  const textInstruction = detectTextRequest(appDescription);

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

The output must be a fully opaque 1024×1024 square image with artwork extending to all four edges — no internal rounded rectangle, no transparency. Ready to ship to the App Store as-is.${textInstruction}`;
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
  "Games": "Study Clash Royale (bold character close-up, rich depth), Brawl Stars (expressive face filling the frame), Candy Crush (vibrant playful focal point), Subway Surfers (dynamic action pose), Monument Valley (geometric beauty), Among Us (iconic character silhouette). Game icons are maximalist — rich dimensional lighting, saturated vibrant colors, and bold hero elements. Characters and faces work best. This is the one category where complex, layered, high-energy designs outperform minimalism.",
  "Health & Fitness": "Study Strava (bold orange, simple running figure), Nike Run Club (swoosh on black), Calm (serene nature scene), Headspace (warm orange dot character), MyFitnessPal (clean blue, simple fork/flame), Peloton (bold red P). Use a single strong athletic or wellness symbol. Energizing but clean palettes — oranges, teals, greens. Motivating without clutter.",
  "Social Networking": "Study Instagram (iconic rainbow gradient behind camera glyph), WhatsApp (green with white phone), Discord (indigo with simple mascot), Snapchat (yellow with ghost), Threads (black with @ symbol), BeReal (black with bold period). Either a bold gradient behind a simple glyph, or a single strong color with one recognizable symbol. The icon must feel inviting and approachable.",
  "Finance": "Study Revolut (dark with geometric R), Cash App (green with dollar sign), Robinhood (green feather on dark), Wise (bright green flag), Coinbase (blue with C), Stripe (purple with S). Project trust through simplicity — clean geometric shapes, single letter or abstract symbol. Professional palettes: deep blues, greens, blacks with gold or white accents. Zero clutter.",
  "Productivity": "Study Notion (black and white, simple N), Linear (purple gradient, clean logo), Todoist (red checkmark), Slack (colorful hashtag on neutral), Figma (multicolor diamond), Things 3 (blue checkbox). Ultra-clean with one unmistakable symbol. Restrained palettes — these icons are tools, not toys. Clarity and confidence over decoration.",
  "Photo & Video": "Study VSCO (minimal black and white), Lightroom (blue camera aperture), CapCut (vibrant teal play button), Snapseed (leaf on dark), Halide (yellow viewfinder), Lensa (prismatic sparkle). Camera lenses, color prisms, aperture motifs, or abstract light elements. Creative but polished palettes — the icon should feel like a premium creative tool.",
  "Music": "Study Spotify (green with sound waves), Shazam (blue with bold S), SoundCloud (orange cloud), Apple Music (red with note), GarageBand (orange guitar), Tidal (black with minimal wave). Bold single brand color with one clean audio symbol. Confident simplicity — these icons prove less is more.",
  "Food & Drink": "Study Uber Eats (green with plate), DoorDash (red with D), Yelp (red burst), Vivino (wine red with V), Yummly (orange with Y), Deliveroo (teal kangaroo). Warm, appetizing colors — reds, oranges, warm yellows, rich browns. Stylized food items or friendly utensil motifs. The icon should feel inviting and make you hungry.",
  "Education": "Study Duolingo (green owl character filling frame), Khan Academy (green leaf), Quizlet (blue with Q), Photomath (red camera), Brilliant (green with star), Coursera (blue with open book). Friendly character or symbol, approachable bright colors — greens, blues, warm yellows. Balance educational authority with fun accessibility. Duolingo's expressive mascot is the gold standard.",
  "Utilities": "Study Apple's Calculator (orange equals on black), 1Password (blue keyhole), Compass (clean dial), Shazam (bold S), Flighty (blue plane), Dark Sky (weather icon). Pure function, maximum clarity. The tool's primary metaphor rendered with zero decoration. High contrast, reads instantly at any size. Less personality, more pure purpose.",
  "Travel": "Study Airbnb (coral A symbol), Google Maps (pin on green), Hopper (purple bunny), Booking (blue B), Tripadvisor (green owl), Flighty (blue plane). Adventure and discovery through bold, warm colors. Clean map pins, compass motifs, or iconic travel symbols. Inviting and aspirational.",
  "Shopping": "Study Amazon (orange smile arrow), Shopify (green shopping bag), Etsy (orange on white), Nike (swoosh on black), GOAT (bold black text), StockX (green check). Clean product/bag/cart motifs or bold brand letters. Confident commercial energy — the icon should feel trustworthy and shoppable.",
  "News": "Study NYT (black and white gothic T), Reddit (orange alien), Flipboard (red flip square), Medium (black M), Substack (orange inbox), The Athletic (dark A). Typography-forward or bold single symbols. Clean, authoritative palettes — blacks, whites, oranges, reds. The icon should feel credible and current.",
  "Kids": "Study Toca Boca (colorful character face), Sago Mini (bright friendly animal), PBS Kids (green heads), LEGO (red brick), YouTube Kids (bright play button), Dr. Panda (cute panda). Bright primary colors, friendly rounded shapes, expressive character faces. Playful, safe, and joyful — parents should feel comfortable, kids should feel excited."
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
