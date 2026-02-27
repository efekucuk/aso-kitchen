"use client";

import { Textarea } from "@/components/ui/textarea";
import { IconInput } from "@/components/icon-input";
import { motion } from "motion/react";

interface RemixFormProps {
  imageUrl: string | null;
  onImageChange: (url: string | null) => void;
  prompt: string;
  onPromptChange: (prompt: string) => void;
}

export function RemixMode({
  imageUrl,
  onImageChange,
  prompt,
  onPromptChange,
}: RemixFormProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.15 }}
      className="space-y-5"
    >
      <IconInput imageUrl={imageUrl} onImageChange={onImageChange} />

      <div className="space-y-2">
        <label className="text-sm font-medium text-foreground">
          Edit Instructions
        </label>
        <Textarea
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder="Make it more minimalist, add a golden gradient..."
          rows={3}
          className="resize-none text-sm"
        />
      </div>
    </motion.div>
  );
}
