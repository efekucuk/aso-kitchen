DROP INDEX "webhook_event_stripe_id_idx";--> statement-breakpoint
CREATE INDEX "credit_tx_user_created_idx" ON "credit_transactions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "gen_results_status_completed_idx" ON "generation_results" USING btree ("status","completed_at");--> statement-breakpoint
CREATE INDEX "gen_results_prediction_idx" ON "generation_results" USING btree ("prediction_id");--> statement-breakpoint
CREATE INDEX "gen_results_image_url_idx" ON "generation_results" USING btree ("image_url");--> statement-breakpoint
CREATE INDEX "gen_user_created_idx" ON "generations" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "sub_stripe_id_idx" ON "subscriptions" USING btree ("stripe_subscription_id");