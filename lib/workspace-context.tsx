"use client";

import { createContext, useContext, useReducer, type Dispatch } from "react";
import type { AppData, BatchSize, Theme, GenerationResult } from "@/lib/types";
import type { ReferenceImage } from "@/components/reference-images";

export interface WorkspaceState {
  activeTool: "icons" | "screenshots" | "description";
  activeHistoryId: string | null;
  // Composer
  inputText: string;
  attachedImage: { url: string; source: "upload" | "appstore"; thumbUrl?: string } | null;
  attachedAppData: AppData | null;
  // Options
  batchSize: BatchSize;
  brandColors: string[];
  referenceImages: ReferenceImage[];
  stylePreset: string;
  seasonalTheme: Theme | null;
  // Generation
  results: GenerationResult[];
  generating: boolean;
  error: string | null;
  removingBgIndex: number | null;
  refiningIndex: number | null;
  // UI
  compareSource: { imageUrl: string; label: string } | null;
  showPreview: boolean;
}

const initialState: WorkspaceState = {
  activeTool: "icons",
  activeHistoryId: null,
  inputText: "",
  attachedImage: null,
  attachedAppData: null,
  batchSize: 2,
  brandColors: [],
  referenceImages: [],
  stylePreset: "",
  seasonalTheme: null,
  results: [],
  generating: false,
  error: null,
  removingBgIndex: null,
  refiningIndex: null,
  compareSource: null,
  showPreview: false,
};

type Action =
  | { type: "NEW_SESSION" }
  | { type: "SET_INPUT_TEXT"; payload: string }
  | { type: "ATTACH_IMAGE"; payload: { url: string; source: "upload" | "appstore"; thumbUrl?: string } }
  | { type: "CLEAR_ATTACHMENT" }
  | { type: "SET_ATTACHED_APP_DATA"; payload: AppData | null }
  | { type: "SET_TOOL"; payload: "icons" | "screenshots" | "description" }
  | { type: "SET_BATCH_SIZE"; payload: BatchSize }
  | { type: "SET_BRAND_COLORS"; payload: string[] }
  | { type: "SET_REFERENCE_IMAGES"; payload: ReferenceImage[] }
  | { type: "SET_STYLE_PRESET"; payload: string }
  | { type: "SET_SEASONAL_THEME"; payload: Theme | null }
  | { type: "SET_ACTIVE_HISTORY_ID"; payload: string | null }
  | { type: "SET_RESULTS"; payload: GenerationResult[] }
  | { type: "UPDATE_RESULT"; payload: { index: number; result: GenerationResult } }
  | { type: "SET_GENERATING"; payload: boolean }
  | { type: "SET_ERROR"; payload: string | null }
  | { type: "SET_REMOVING_BG_INDEX"; payload: number | null }
  | { type: "SET_REFINING_INDEX"; payload: number | null }
  | { type: "SET_COMPARE_SOURCE"; payload: { imageUrl: string; label: string } | null }
  | { type: "SET_SHOW_PREVIEW"; payload: boolean }
  | { type: "CANCEL_GENERATION" };

export type WorkspaceAction = Action;

function workspaceReducer(state: WorkspaceState, action: Action): WorkspaceState {
  switch (action.type) {
    case "NEW_SESSION":
      return {
        ...initialState,
        activeTool: state.activeTool,
      };
    case "SET_INPUT_TEXT":
      return { ...state, inputText: action.payload };
    case "ATTACH_IMAGE":
      return { ...state, attachedImage: action.payload };
    case "CLEAR_ATTACHMENT":
      return { ...state, attachedImage: null, attachedAppData: null };
    case "SET_ATTACHED_APP_DATA":
      return { ...state, attachedAppData: action.payload };
    case "SET_TOOL":
      return { ...state, activeTool: action.payload };
    case "SET_BATCH_SIZE":
      return { ...state, batchSize: action.payload };
    case "SET_BRAND_COLORS":
      return { ...state, brandColors: action.payload };
    case "SET_REFERENCE_IMAGES":
      return { ...state, referenceImages: action.payload };
    case "SET_STYLE_PRESET":
      return { ...state, stylePreset: action.payload };
    case "SET_SEASONAL_THEME":
      return { ...state, seasonalTheme: action.payload };
    case "SET_ACTIVE_HISTORY_ID":
      return { ...state, activeHistoryId: action.payload };
    case "SET_RESULTS":
      return { ...state, results: action.payload };
    case "UPDATE_RESULT":
      return {
        ...state,
        results: state.results.map((r, i) =>
          i === action.payload.index ? action.payload.result : r
        ),
      };
    case "SET_GENERATING":
      return { ...state, generating: action.payload };
    case "SET_ERROR":
      return { ...state, error: action.payload };
    case "SET_REMOVING_BG_INDEX":
      return { ...state, removingBgIndex: action.payload };
    case "SET_REFINING_INDEX":
      return { ...state, refiningIndex: action.payload };
    case "SET_COMPARE_SOURCE":
      return { ...state, compareSource: action.payload };
    case "SET_SHOW_PREVIEW":
      return { ...state, showPreview: action.payload };
    case "CANCEL_GENERATION":
      return { ...state, generating: false };
    default:
      return state;
  }
}

const WorkspaceContext = createContext<[WorkspaceState, Dispatch<Action>] | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const value = useReducer(workspaceReducer, initialState);
  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): [WorkspaceState, Dispatch<Action>] {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used within WorkspaceProvider");
  return ctx;
}
