CREATE TABLE "priced_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" varchar(1000),
	"kind" varchar(20) NOT NULL,
	"token_price" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"app_tag" varchar(50) DEFAULT 'healthlms' NOT NULL,
	"updated_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone,
	CONSTRAINT "priced_items_token_price_positive" CHECK ("priced_items"."token_price" >= 1)
);
--> statement-breakpoint
CREATE TABLE "pricing_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"aud_per_token" integer DEFAULT 1 NOT NULL,
	"updated_by" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pricing_settings_single_row" CHECK ("pricing_settings"."id" = 1),
	CONSTRAINT "pricing_settings_aud_per_token_positive" CHECK ("pricing_settings"."aud_per_token" >= 1)
);
--> statement-breakpoint
CREATE TABLE "superadmin_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"sender_id" integer,
	"sender_email" varchar(255) NOT NULL,
	"sender_name" varchar(255) NOT NULL,
	"category" varchar(30) NOT NULL,
	"subject" varchar(200) NOT NULL,
	"body" text NOT NULL,
	"status" varchar(20) DEFAULT 'open' NOT NULL,
	"app_tag" varchar(50) DEFAULT 'healthlms' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" integer
);
--> statement-breakpoint
ALTER TABLE "priced_items" ADD CONSTRAINT "priced_items_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_settings" ADD CONSTRAINT "pricing_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "superadmin_messages" ADD CONSTRAINT "superadmin_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "superadmin_messages" ADD CONSTRAINT "superadmin_messages_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "superadmin_messages_status_idx" ON "superadmin_messages" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "superadmin_messages_sender_idx" ON "superadmin_messages" USING btree ("sender_id");