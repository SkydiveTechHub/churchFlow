import { mutation } from "@/server/http";
import { createOrganization, createOrganizationInput } from "@/server/org";

export const POST = mutation(createOrganizationInput, (viewer, input) => createOrganization(viewer, input));
