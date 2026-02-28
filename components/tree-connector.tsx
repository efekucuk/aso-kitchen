"use client";

import { motion } from "motion/react";

interface TreeConnectorProps {
  generating?: boolean;
}

export function TreeConnector({ generating }: TreeConnectorProps) {
  return (
    <div className="flex justify-center">
      <motion.div
        initial={{ height: 0 }}
        animate={{ height: 24 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className={`w-px ${
          generating
            ? "bg-gradient-to-b from-primary/60 to-transparent animate-pulse"
            : "bg-border"
        }`}
      />
    </div>
  );
}
