ALTER TABLE "transaction" ADD COLUMN "reminder_note" text;--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "reminder_due" date;--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "reminder_done_at" timestamp;--> statement-breakpoint
ALTER TABLE "transaction" ADD COLUMN "reminder_resolved_by" uuid;