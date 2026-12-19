-- Tenant boundary: every unit records the church (root unit) it belongs to.
ALTER TABLE "org_units" ADD COLUMN "organization_id" text;--> statement-breakpoint
WITH RECURSIVE tree AS (
	SELECT id, id AS root FROM "org_units" WHERE parent_id IS NULL
	UNION ALL
	SELECT o.id, t.root FROM "org_units" o JOIN tree t ON o.parent_id = t.id
)
UPDATE "org_units" SET "organization_id" = tree.root FROM tree WHERE "org_units".id = tree.id;--> statement-breakpoint
ALTER TABLE "org_units" ALTER COLUMN "organization_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "org_units" ADD CONSTRAINT "org_units_organization_id_org_units_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."org_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "org_units_org_idx" ON "org_units" USING btree ("organization_id");
