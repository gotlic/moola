CREATE TYPE "public"."alert_reason" AS ENUM('manual', 'duplicate', 'unusual', 'new_large');--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "alert_reason" "alert_reason";--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "alert_note" text;--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "alert_dismissed" boolean DEFAULT false NOT NULL;