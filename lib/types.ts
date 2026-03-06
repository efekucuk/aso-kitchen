export type Mode = "remix" | "liveops" | "create";

export type Theme =
  | "halloween"
  | "holiday"
  | "newyear"
  | "valentines"
  | "stpatricks"
  | "easter"
  | "summer"
  | "backtoschool"
  | "thanksgiving"
  | "worldcup"
  | "lunar"
  | "blackfriday"
  | "anniversary";

export type BatchSize = 1 | 2 | 3;

export type IconSource = "upload" | "url";

export type CreateSource = "url" | "manual";

export type Resolution = "1K" | "2K" | "4K";

export type ASOTool = "icons" | "screenshots" | "description";

export interface AppData {
  name: string;
  icon: string;
  iconThumb: string;
  description: string;
  genre: string;
  genres?: string[];
  developer?: string | null;
  rating?: number | null;
  ratingCount?: number | null;
}

export interface GenerationResult {
  imageUrl?: string;
  predictionId?: string;
  status: "succeeded" | "processing" | "starting" | "failed";
  error?: string;
  resolution?: Resolution;
}

export interface HistoryResult {
  imageUrl: string;
  thumbnailDataUrl?: string;
  resolution: Resolution;
}

export interface HistoryItem {
  id: string;
  createdAt: number;
  mode: Mode;
  tool?: ASOTool;
  input: {
    batchSize: BatchSize;
    resolution: Resolution;
    prompt?: string;
    sourceImageUrl?: string;
    theme?: Theme;
    appName?: string;
    appDescription?: string;
    genre?: string;
    stylePreferences?: string;
    brandColors?: string[];
    referenceImages?: string[];
    refinedFromImageUrl?: string;
  };
  results: HistoryResult[];
  label: string;
  pinned: boolean;
  tree?: TreeNodeSnapshot[];
}

export const APP_CATEGORIES = [
  "Games",
  "Health & Fitness",
  "Social Networking",
  "Finance",
  "Productivity",
  "Photo & Video",
  "Music",
  "Food & Drink",
  "Education",
  "Utilities",
  "Entertainment",
  "Shopping",
  "Travel",
  "Weather",
  "News",
  "Sports",
  "Lifestyle",
  "Business",
  "Medical",
  "Reference",
] as const;

export interface StylePreset {
  id: string;
  label: string;
  description: string;
  promptFragment: string;
}

export interface TreeNode {
  id: string;
  parentId: string | null;
  parentResultIndex: number | null;
  input: {
    prompt?: string;
    sourceImageUrl?: string;
    theme?: Theme;
    mode: Mode;
    batchSize: BatchSize;
  };
  results: GenerationResult[];
  createdAt: number;
  generating: boolean;
  error: string | null;
}

export interface TreeNodeSnapshot {
  id: string;
  parentId: string | null;
  parentResultIndex: number | null;
  input: TreeNode["input"];
  results: HistoryResult[];
  createdAt: number;
}

export interface GenerateParams {
  mode: Mode;
  batchSize: BatchSize;
  resolution?: Resolution;
  prompt?: string;
  imageUrl?: string;
  theme?: string;
  appName?: string;
  appDescription?: string;
  genre?: string;
  stylePreferences?: string;
  stylePreset?: string;
  brandColors?: string[];
  referenceImages?: string[];
  parentGenerationId?: string;
  parentResultIndex?: number;
}
