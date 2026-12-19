import { mutation } from "@/server/http";
import { changeTemplate, templateInput } from "@/server/plans";

export const POST = mutation(templateInput, (viewer, input) => changeTemplate(viewer, input));
