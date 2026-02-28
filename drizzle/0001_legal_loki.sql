CREATE TABLE "admin_audit_log" (
	"id" text PRIMARY KEY NOT NULL,
	"admin_user_id" text NOT NULL,
	"admin_email" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text,
	"target_id" text,
	"details" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "generation_results" ADD COLUMN "completed_at" timestamp;--> statement-breakpoint
ALTER TABLE "generation_results" ADD COLUMN "replicate_metrics" jsonb;--> statement-breakpoint
CREATE INDEX "audit_log_created_idx" ON "admin_audit_log" USING btree ("created_at");