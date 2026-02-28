"use client";

import { useState, useRef, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Plus, Link, Upload, Loader2, X, Clock } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useSession } from "next-auth/react";
import { addToRefCache, loadRefCache } from "@/lib/ref-image-cache";

export interface ReferenceImage {
  url: string;
  label?: string;
}

interface ReferenceImagesProps {
  images: ReferenceImage[];
  onChange: (images: ReferenceImage[]) => void;
}

const MAX_REFERENCES = 3;

export function ReferenceImages({ images, onChange }: ReferenceImagesProps) {
  const { data: session } = useSession();
  const [addMode, setAddMode] = useState<"url" | "upload" | "recent" | null>(null);
  const [urlInput, setUrlInput] = useState("");
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFetchUrl = async () => {
    if (!urlInput.trim()) return;
    setFetching(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/lookup?url=${encodeURIComponent(urlInput)}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch");

      const newRef = { url: data.icon, label: data.name };
      onChange([...images, newRef]);
      addToRefCache(newRef, session?.user?.id);
      setUrlInput("");
      setAddMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch app");
    } finally {
      setFetching(false);
    }
  };

  const handleFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith("image/")) {
        setError("Please upload an image file");
        return;
      }
      setError(null);
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        const newRef = { url: dataUrl, label: file.name };
        onChange([...images, newRef]);
        addToRefCache(newRef, session?.user?.id);
        setAddMode(null);
      };
      reader.readAsDataURL(file);
    },
    [images, onChange]
  );

  const removeImage = (index: number) => {
    onChange(images.filter((_, i) => i !== index));
  };

  const canAdd = images.length < MAX_REFERENCES;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-foreground">
          Style References
          <span className="text-muted-foreground font-normal ml-1.5">
            (optional, for style inspiration)
          </span>
        </label>
        {canAdd && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <Plus className="h-3 w-3" />
                Add
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => { setAddMode("url"); setError(null); }}>
                <Link className="h-3.5 w-3.5 mr-2" />
                App Store Link
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => { setAddMode("upload"); setError(null); fileRef.current?.click(); }}>
                <Upload className="h-3.5 w-3.5 mr-2" />
                Upload Image
              </DropdownMenuItem>
              {loadRefCache(session?.user?.id).length > 0 && (
                <DropdownMenuItem onClick={() => { setAddMode("recent"); setError(null); }}>
                  <Clock className="h-3.5 w-3.5 mr-2" />
                  Recent
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <AnimatePresence>
        {addMode === "url" && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="flex gap-2">
              <Input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://apps.apple.com/app/..."
                className="flex-1 text-sm"
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleFetchUrl();
                  if (e.key === "Escape") { setAddMode(null); setError(null); }
                }}
                autoFocus
              />
              <Button
                onClick={handleFetchUrl}
                disabled={fetching || !urlInput.trim()}
                size="sm"
                className="px-4 shrink-0"
              >
                {fetching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  "Fetch"
                )}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {addMode === "recent" && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              {loadRefCache(session?.user?.id).map((cached, i) => (
                <button
                  key={`cached-${i}`}
                  type="button"
                  onClick={() => {
                    onChange([...images, { url: cached.url, label: cached.label }]);
                    setAddMode(null);
                  }}
                  className="h-10 w-10 rounded-lg border border-border overflow-hidden hover:ring-2 hover:ring-ring transition-shadow"
                  title={cached.label || "Recent image"}
                >
                  <img src={cached.url} alt={cached.label || ""} className="h-full w-full object-cover" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAddMode(null)}
                className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <p className="text-xs text-destructive">{error}</p>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          // Reset so the same file can be re-selected
          e.target.value = "";
        }}
      />

      <AnimatePresence>
        {images.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2 flex-wrap"
          >
            <TooltipProvider delayDuration={300}>
              {images.map((img, i) => (
                <motion.div
                  key={`${img.url.slice(0, 40)}-${i}`}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="relative group"
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <img
                        src={img.url}
                        alt={img.label || `Reference ${i + 1}`}
                        className="h-12 w-12 rounded-lg object-cover border border-border"
                      />
                    </TooltipTrigger>
                    {img.label && (
                      <TooltipContent side="bottom" className="text-xs">
                        {img.label}
                      </TooltipContent>
                    )}
                  </Tooltip>
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-muted border border-border text-muted-foreground hover:text-foreground transition-colors opacity-0 group-hover:opacity-100"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </motion.div>
              ))}
            </TooltipProvider>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
