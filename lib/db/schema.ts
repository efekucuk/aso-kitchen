import {
  pgTable,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  pgEnum,
  primaryKey,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";

// ─── Enums ───────────────────────────────────────────────

export const planEnum = pgEnum("plan", ["free", "pro", "studio"]);
export const billingIntervalEnum = pgEnum("billing_interval", ["monthly", "yearly"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "active",
  "past_due",
  "canceled",
  "canceling",
  "trialing",
  "incomplete",
]);
export const creditTransactionTypeEnum = pgEnum("credit_transaction_type", [
  "generation",
  "topup",
  "reset",
  "refund",
]);
export const generationStatusEnum = pgEnum("generation_status", [
  "pending",
  "processing",
  "succeeded",
  "failed",
  "canceled",
]);
export const resultStatusEnum = pgEnum("result_status", [
  "starting",
  "processing",
  "succeeded",
  "failed",
]);

// ─── Auth.js tables ──────────────────────────────────────

export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique().notNull(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  image: text("image"),
  plan: planEnum("plan").default("free").notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
});

export const accounts = pgTable(
  "accounts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [
    primaryKey({ columns: [account.provider, account.providerAccountId] }),
  ]
);

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (vt) => [primaryKey({ columns: [vt.identifier, vt.token] })]
);

// ─── Subscriptions ───────────────────────────────────────

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" })
      .unique(),
    plan: planEnum("plan").notNull(),
    billingInterval: billingIntervalEnum("billing_interval").notNull(),
    status: subscriptionStatusEnum("status").default("active").notNull(),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id").unique(),
    currentPeriodStart: timestamp("current_period_start", { mode: "date" }),
    currentPeriodEnd: timestamp("current_period_end", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull(),
  },
  (sub) => [index("sub_stripe_id_idx").on(sub.stripeSubscriptionId)]
);

// ─── Credits ─────────────────────────────────────────────

export const creditBalances = pgTable("credit_balances", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" })
    .unique(),
  monthlyCredits: integer("monthly_credits").default(10).notNull(),
  monthlyUsed: integer("monthly_used").default(0).notNull(),
  bonusCredits: integer("bonus_credits").default(0).notNull(),
  cycleResetAt: timestamp("cycle_reset_at", { mode: "date" }).notNull(),
});

export const creditTransactions = pgTable(
  "credit_transactions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(),
    type: creditTransactionTypeEnum("type").notNull(),
    generationId: text("generation_id"),
    description: text("description"),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (tx) => [
    index("credit_tx_user_idx").on(tx.userId),
    index("credit_tx_user_created_idx").on(tx.userId, tx.createdAt),
  ]
);

// ─── Generations ─────────────────────────────────────────

export const generations = pgTable(
  "generations",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mode: text("mode").notNull(), // create | remix | liveops
    tool: text("tool").default("icons").notNull(),
    status: generationStatusEnum("status").default("pending").notNull(),
    creditsCost: integer("credits_cost").default(0).notNull(),
    input: jsonb("input"),
    label: text("label"),
    favorite: boolean("favorite").default(false).notNull(),
    parentGenerationId: text("parent_generation_id"),
    parentResultIndex: integer("parent_result_index"),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (gen) => [
    index("generations_user_idx").on(gen.userId),
    index("generations_created_idx").on(gen.createdAt),
    index("generations_parent_idx").on(gen.parentGenerationId),
    index("gen_user_created_idx").on(gen.userId, gen.createdAt),
  ]
);

export const generationResults = pgTable(
  "generation_results",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    generationId: text("generation_id")
      .notNull()
      .references(() => generations.id, { onDelete: "cascade" }),
    predictionId: text("prediction_id"),
    status: resultStatusEnum("status").default("starting").notNull(),
    imageUrl: text("image_url"),
    replicateUrl: text("replicate_url"),
    resolution: text("resolution").default("1K").notNull(),
    completedAt: timestamp("completed_at", { mode: "date" }),
    replicateMetrics: jsonb("replicate_metrics"),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (result) => [
    index("gen_results_gen_idx").on(result.generationId),
    index("gen_results_status_completed_idx").on(result.status, result.completedAt),
    index("gen_results_prediction_idx").on(result.predictionId),
    index("gen_results_image_url_idx").on(result.imageUrl),
  ]
);

// ─── User Settings ───────────────────────────────────────

export const userSettings = pgTable("user_settings", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" })
    .unique(),
  defaultBatchSize: integer("default_batch_size").default(2).notNull(),
  defaultStylePreset: text("default_style_preset").default("").notNull(),
});

// ─── API Keys (Studio only) ─────────────────────────────

export const apiKeys = pgTable(
  "api_keys",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    hashedKey: text("hashed_key").notNull(),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(), // e.g. "ask_abc1" — first 8 chars shown in UI
    lastUsedAt: timestamp("last_used_at", { mode: "date" }),
    revoked: boolean("revoked").default(false).notNull(),
    expiresAt: timestamp("expires_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (key) => [
    index("api_keys_user_idx").on(key.userId),
    uniqueIndex("api_keys_hash_idx").on(key.hashedKey),
  ]
);

// ─── Webhook Idempotency ────────────────────────────────

export const processedWebhookEvents = pgTable(
  "processed_webhook_events",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    stripeEventId: text("stripe_event_id").notNull().unique(),
    eventType: text("event_type").notNull(),
    processedAt: timestamp("processed_at", { mode: "date" }).defaultNow().notNull(),
  },
  () => []
);

// ─── Admin Audit Log ────────────────────────────────────

export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    adminUserId: text("admin_user_id").notNull(),
    adminEmail: text("admin_email").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    details: jsonb("details"),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (log) => [index("audit_log_created_idx").on(log.createdAt)]
);

// ─── Type Exports ────────────────────────────────────────

export type User = typeof users.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
export type CreditBalance = typeof creditBalances.$inferSelect;
export type CreditTransaction = typeof creditTransactions.$inferSelect;
export type Generation = typeof generations.$inferSelect;
export type GenerationResult = typeof generationResults.$inferSelect;
export type UserSettings = typeof userSettings.$inferSelect;
export type ApiKey = typeof apiKeys.$inferSelect;
export type ProcessedWebhookEvent = typeof processedWebhookEvents.$inferSelect;
export type AdminAuditLog = typeof adminAuditLog.$inferSelect;
