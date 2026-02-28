export const COST_PER_RESOLUTION: Record<string, number> = {
  "0.5K": 0.001,
  "1K": 0.003,
  "2K": 0.01,
  "4K": 0.03,
};

export const COST_REMOVE_BG = 0.005;

/** Credit cost for upscaling to a given resolution (proportional to Replicate cost) */
export const UPSCALE_CREDITS: Record<string, number> = {
  "2K": 3,
  "4K": 10,
};

export function estimateCost(
  resultsByResolution: Record<string, number>
): number {
  let total = 0;
  for (const [resolution, count] of Object.entries(resultsByResolution)) {
    const costPer = COST_PER_RESOLUTION[resolution] ?? COST_PER_RESOLUTION["1K"];
    total += costPer * count;
  }
  return total;
}

export const PLAN_PRICES: Record<string, number> = {
  pro_monthly: 19,
  pro_yearly: 190, // ~$15.83/mo
  studio_monthly: 39,
  studio_yearly: 390, // ~$32.50/mo
};

export const PLAN_DISPLAY = {
  free: {
    name: "Free",
    credits: 10,
    features: [
      "10 credits/month",
      "1 seasonal theme",
      "24-hour history",
    ],
  },
  pro: {
    name: "Pro",
    monthly: 19,
    yearly: 190,
    yearlyPerMonth: 15.83,
    credits: 75,
    features: [
      "75 credits/month",
      "All seasonal themes",
      "Unlimited history",
      "Credit top-ups from $5",
    ],
  },
  studio: {
    name: "Studio",
    monthly: 39,
    yearly: 390,
    yearlyPerMonth: 32.5,
    credits: 200,
    features: [
      "200 credits/month",
      "All seasonal themes",
      "Unlimited history",
      "Credit top-ups from $5",
      "API access (coming soon)",
    ],
    extraVsPro: ["+125 more credits/month", "API access (coming soon)"],
  },
} as const;

export const TOPUP_TIERS = [
  { tier: "topup_25" as const, credits: 25, price: 5, perCredit: 0.20 },
  { tier: "topup_60" as const, credits: 60, price: 10, perCredit: 0.17, badge: "Save 17%" as const },
  { tier: "topup_150" as const, credits: 150, price: 20, perCredit: 0.13, badge: "Best Value" as const },
];
