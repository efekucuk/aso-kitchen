"use client";

import { useState, useRef, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Upload, Link, Loader2, X } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { IconSource, AppData } from "@/lib/types";

interface IconInputProps {
  imageUrl: string | null;
  onImageChange: (url: string | null) => void;
  onAppDataFetched?: (data: AppData) => void;
}

export function IconInput({
  imageUrl,
  onImageChange,
  onAppDataFetched,
}: IconInputProps) {
  const [source, setSource] = useState<IconSource>("url");
  const [urlInput, setUrlInput] = useState("");
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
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

      onImageChange(data.icon);
      onAppDataFetched?.(data);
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
        onImageChange(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    },
    [onImageChange]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragActive(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const clearImage = () => {
    onImageChange(null);
    setUrlInput("");
    setError(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-1 rounded-lg bg-muted p-1">
        <button
          onClick={() => setSource("url")}
          className={`flex-1 flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            source === "url"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Link className="h-3.5 w-3.5" />
          App Store URL
        </button>
        <button
          onClick={() => setSource("upload")}
          className={`flex-1 flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            source === "upload"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Upload className="h-3.5 w-3.5" />
          Upload
        </button>
      </div>

      <AnimatePresence mode="wait">
        {source === "url" ? (
          <motion.div
            key="url"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="flex gap-2"
          >
            <Input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://apps.apple.com/app/..."
              className="flex-1 text-sm"
              onKeyDown={(e) => e.key === "Enter" && handleFetchUrl()}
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
          </motion.div>
        ) : (
          <motion.div
            key="upload"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
          >
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              className={`relative cursor-pointer rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors ${
                dragActive
                  ? "border-foreground/30 bg-accent"
                  : "border-border hover:border-muted-foreground/40 hover:bg-accent/50"
              }`}
            >
              <Upload className="mx-auto h-5 w-5 text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground">
                Drop an image here or{" "}
                <span className="text-foreground font-medium underline underline-offset-2">browse</span>
              </p>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-sm text-destructive"
        >
          {error}
        </motion.p>
      )}

      <AnimatePresence>
        {imageUrl && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="relative inline-block"
          >
            <div className="relative group">
              <img
                src={imageUrl}
                alt="Icon preview"
                className="h-16 w-16 rounded-xl object-cover border border-border shadow-lg"
              />
              <button
                onClick={clearImage}
                className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-muted border border-border text-muted-foreground hover:text-foreground transition-colors opacity-0 group-hover:opacity-100"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
