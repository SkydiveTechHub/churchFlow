CREATE TABLE "template_links" (
	"id" text PRIMARY KEY NOT NULL,
	"master_id" text NOT NULL,
	"from_step_id" text NOT NULL,
	"to_step_id" text NOT NULL,
	"deliverable" text NOT NULL,
	CONSTRAINT "template_links_pair_uq" UNIQUE("from_step_id","to_step_id")
);
--> statement-breakpoint
CREATE TABLE "template_parts" (
	"master_id" text NOT NULL,
	"part_id" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "template_parts_master_id_part_id_pk" PRIMARY KEY("master_id","part_id"),
	CONSTRAINT "template_parts_not_self" CHECK ("template_parts"."master_id" <> "template_parts"."part_id")
);
--> statement-breakpoint
CREATE TABLE "workflow_links" (
	"id" text PRIMARY KEY NOT NULL,
	"workflow_id" text NOT NULL,
	"from_task_id" text NOT NULL,
	"to_task_id" text NOT NULL,
	"deliverable" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "template_steps" DROP CONSTRAINT "template_steps_pos_uq";--> statement-breakpoint
ALTER TABLE "workflows" ADD COLUMN "parent_id" text;--> statement-breakpoint
ALTER TABLE "template_links" ADD CONSTRAINT "template_links_master_id_workflow_templates_id_fk" FOREIGN KEY ("master_id") REFERENCES "public"."workflow_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_links" ADD CONSTRAINT "template_links_from_step_id_template_steps_id_fk" FOREIGN KEY ("from_step_id") REFERENCES "public"."template_steps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_links" ADD CONSTRAINT "template_links_to_step_id_template_steps_id_fk" FOREIGN KEY ("to_step_id") REFERENCES "public"."template_steps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_parts" ADD CONSTRAINT "template_parts_master_id_workflow_templates_id_fk" FOREIGN KEY ("master_id") REFERENCES "public"."workflow_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_parts" ADD CONSTRAINT "template_parts_part_id_workflow_templates_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."workflow_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_links" ADD CONSTRAINT "workflow_links_workflow_id_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."workflows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_links" ADD CONSTRAINT "workflow_links_from_task_id_tasks_id_fk" FOREIGN KEY ("from_task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_links" ADD CONSTRAINT "workflow_links_to_task_id_tasks_id_fk" FOREIGN KEY ("to_task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "template_links_master_idx" ON "template_links" USING btree ("master_id");--> statement-breakpoint
CREATE INDEX "workflow_links_workflow_idx" ON "workflow_links" USING btree ("workflow_id");--> statement-breakpoint
CREATE INDEX "workflow_links_to_idx" ON "workflow_links" USING btree ("to_task_id");--> statement-breakpoint
ALTER TABLE "workflows" ADD CONSTRAINT "workflows_parent_id_workflows_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."workflows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "template_steps_template_idx" ON "template_steps" USING btree ("template_id");
--> statement-breakpoint
ALTER TABLE "template_parts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "template_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "workflow_links" ENABLE ROW LEVEL SECURITY;
