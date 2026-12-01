ALTER TABLE "orders" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "auto_discount_percent_snapshot" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "auto_discount_threshold_snapshot" integer DEFAULT 700 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "cod_direct_max_snapshot" integer DEFAULT 850 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "courier_name" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "tracking_number" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "source" text DEFAULT 'web' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "utm_source" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "utm_medium" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "utm_campaign" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "gallery_urls" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "orders_idempotency_idx" ON "orders" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "orders_phone_idx" ON "orders" USING btree ("phone");--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "variants_stock_non_negative" CHECK ("product_variants"."stock" >= 0);--> statement-breakpoint
ALTER TABLE "promo_codes" ADD CONSTRAINT "promo_used_count_non_negative" CHECK ("promo_codes"."used_count" >= 0);--> statement-breakpoint
UPDATE "settings" SET "data" = jsonb_set("data", '{codDirectMax}', '850'::jsonb), "updated_at" = now() WHERE ("data"->>'codDirectMax') IS NULL OR ("data"->>'codDirectMax')::int = 700;
