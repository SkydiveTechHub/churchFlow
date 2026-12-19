import { mutation } from "@/server/http";
import { actOnTask, taskActionInput } from "@/server/tasks";

export const POST = mutation(taskActionInput, async (viewer, input, ctx: { params: Promise<{ id: string }> }) => {
  await actOnTask(viewer, (await ctx.params).id, input);
});
