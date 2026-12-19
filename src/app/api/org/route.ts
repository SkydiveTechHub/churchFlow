import { mutation } from "@/server/http";
import { changeOrg, orgActionInput } from "@/server/org";

export const POST = mutation(orgActionInput, (viewer, input) => changeOrg(viewer, input));
