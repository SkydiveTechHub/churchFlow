import { mutation } from "@/server/http";
import { acceptInvitation, acceptInvitationInput } from "@/server/org";

export const POST = mutation(acceptInvitationInput, (viewer, input) => acceptInvitation(viewer, input));
