import { mutation } from "@/server/http";
import { changeWorkflow, workflowInput } from "@/server/plans";

export const POST = mutation(workflowInput, (viewer, input) => changeWorkflow(viewer, input));
