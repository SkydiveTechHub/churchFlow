import { errorResponse, mutation } from "@/server/http";
import { listTasks } from "@/server/snapshot";
import { createTask, createTaskInput } from "@/server/tasks";
import { getViewer } from "@/server/viewer";

export async function GET() {
  try {
    return Response.json({ ok: true, data: await listTasks(await getViewer()) });
  } catch (e) {
    return errorResponse(e);
  }
}

export const POST = mutation(createTaskInput, (viewer, input) => createTask(viewer, input));
