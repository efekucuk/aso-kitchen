"use client";

import { motion } from "motion/react";

const SQUARES = [0, 1, 2, 3, 4, 5, 6, 7, 8];

export function GeneratingOverlay() {
  return (
    <div className="flex flex-col items-center justify-center h-full w-full px-6">
      {/* Animated grid of morphing rounded-squares */}
      <div className="relative">
        {/* Glow backdrop */}
        <motion.div
          className="absolute inset-0 -m-8 rounded-3xl bg-primary/5 blur-3xl"
          animate={{ opacity: [0.3, 0.6, 0.3] }}
          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
        />

        <div className="grid grid-cols-3 gap-3 relative">
          {SQUARES.map((i) => (
            <motion.div
              key={i}
              className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl border border-border/50 bg-muted/20"
              initial={{ opacity: 0, scale: 0.5, borderRadius: "1rem" }}
              animate={{
                opacity: [0.15, 0.4, 0.15],
                scale: [0.92, 1, 0.92],
                borderRadius: ["1rem", "1.5rem", "1rem"],
              }}
              transition={{
                duration: 2.5,
                repeat: Infinity,
                ease: "easeInOut",
                delay: i * 0.15,
              }}
            >
              {/* Inner shimmer */}
              <motion.div
                className="h-full w-full rounded-[inherit] bg-gradient-to-br from-white/[0.04] to-transparent"
                animate={{ opacity: [0.3, 0.8, 0.3] }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: i * 0.15 + 0.5,
                }}
              />
            </motion.div>
          ))}

          {/* Scanning line */}
          <motion.div
            className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent"
            animate={{ top: ["0%", "100%", "0%"] }}
            transition={{
              duration: 3,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        </div>
      </div>

      {/* Text + dots */}
      <motion.div
        className="mt-8 flex flex-col items-center gap-2"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <div className="flex items-center gap-1">
          <span className="text-sm font-medium text-muted-foreground">
            Crafting your icons
          </span>
          <span className="flex gap-0.5">
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="inline-block h-1 w-1 rounded-full bg-muted-foreground"
                animate={{ opacity: [0.2, 1, 0.2] }}
                transition={{
                  duration: 1.2,
                  repeat: Infinity,
                  delay: i * 0.2,
                }}
              />
            ))}
          </span>
        </div>
        <p className="text-xs text-muted-foreground/60">
          This usually takes 10–20 seconds
        </p>
      </motion.div>
    </div>
  );
}
