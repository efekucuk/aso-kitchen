ALTER TABLE "generations" ADD COLUMN "parent_generation_id" text;--> statement-breakpoint
ALTER TABLE "generations" ADD COLUMN "parent_result_index" integer;--> statement-breakpoint
CREATE INDEX "generations_parent_idx" ON "generations" USING btree ("parent_generation_id");