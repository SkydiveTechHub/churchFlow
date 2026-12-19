ALTER TABLE "workflow_templates" DROP CONSTRAINT "workflow_templates_name_version_uq";--> statement-breakpoint
ALTER TABLE "workflows" ALTER COLUMN "template_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "workflows" ALTER COLUMN "template_version" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "workflow_templates" ADD COLUMN "organization_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "workflow_templates" ADD COLUMN "created_by_id" text;--> statement-breakpoint
ALTER TABLE "workflow_templates" ADD COLUMN "created_by_admin" boolean NOT NULL;--> statement-breakpoint
ALTER TABLE "workflow_templates" ADD COLUMN "stages" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "workflows" ADD COLUMN "organization_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "workflows" ADD COLUMN "created_by_id" text;--> statement-breakpoint
ALTER TABLE "workflows" ADD COLUMN "created_by_admin" boolean NOT NULL;--> statement-breakpoint
ALTER TABLE "workflows" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "workflow_templates" ADD CONSTRAINT "workflow_templates_organization_id_org_units_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."org_units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_templates" ADD CONSTRAINT "workflow_templates_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflows" ADD CONSTRAINT "workflows_organization_id_org_units_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."org_units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflows" ADD CONSTRAINT "workflows_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_templates_org_name_uq" ON "workflow_templates" USING btree ("organization_id",lower("name"));--> statement-breakpoint
CREATE INDEX "workflows_org_idx" ON "workflows" USING btree ("organization_id");