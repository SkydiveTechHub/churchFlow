CREATE TABLE "template_step_dependencies" (
	"step_id" text NOT NULL,
	"depends_on_id" text NOT NULL,
	CONSTRAINT "template_step_dependencies_step_id_depends_on_id_pk" PRIMARY KEY("step_id","depends_on_id"),
	CONSTRAINT "template_step_deps_not_self" CHECK ("template_step_dependencies"."step_id" <> "template_step_dependencies"."depends_on_id")
);
--> statement-breakpoint
CREATE TABLE "template_steps" (
	"id" text PRIMARY KEY NOT NULL,
	"template_id" text NOT NULL,
	"position" integer NOT NULL,
	"stage" integer DEFAULT 0 NOT NULL,
	"title" text NOT NULL,
	"instructions" text DEFAULT '' NOT NULL,
	"unit_id" text,
	"due_offset_hours" integer DEFAULT 0 NOT NULL,
	"priority" "priority" DEFAULT 'medium' NOT NULL,
	"evidence_policy" "evidence_policy" DEFAULT 'none' NOT NULL,
	"requires_verification" boolean DEFAULT false NOT NULL,
	"critical" boolean DEFAULT false NOT NULL,
	"checklist" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "template_steps_pos_uq" UNIQUE("template_id","position")
);
--> statement-breakpoint
ALTER TABLE "template_step_dependencies" ADD CONSTRAINT "template_step_dependencies_step_id_template_steps_id_fk" FOREIGN KEY ("step_id") REFERENCES "public"."template_steps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_step_dependencies" ADD CONSTRAINT "template_step_dependencies_depends_on_id_template_steps_id_fk" FOREIGN KEY ("depends_on_id") REFERENCES "public"."template_steps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_steps" ADD CONSTRAINT "template_steps_template_id_workflow_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."workflow_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_steps" ADD CONSTRAINT "template_steps_unit_id_org_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."org_units"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "template_step_deps_dep_idx" ON "template_step_dependencies" USING btree ("depends_on_id");
--> statement-breakpoint
ALTER TABLE "template_steps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "template_step_dependencies" ENABLE ROW LEVEL SECURITY;
