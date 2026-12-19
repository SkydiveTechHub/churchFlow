import "server-only";
import { z } from "zod";
import { HttpError } from "./errors";
import { getViewer, type Viewer } from "./viewer";

/** Authenticated, same-origin, schema-validated JSON mutation. Internal errors are never echoed to the client. */
export function mutation<S extends z.ZodType, C>(schema: S, run: (viewer: Viewer, input: z.infer<S>, ctx: C) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    try {
      // CSRF defence in depth (cookies are already SameSite=Lax).
      const origin = req.headers.get("origin");
      const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
      if (origin && new URL(origin).host !== host) throw new HttpError(403, "Cross-origin request refused.");
      if (!req.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(400, "Expected JSON.");

      const viewer = await getViewer();
      const body = schema.safeParse(await req.json().catch(() => undefined));
      if (!body.success) {
        const issue = body.error.issues[0];
        throw new HttpError(400, `${issue.path.join(".") || "request"}: ${issue.message}`);
      }
      return Response.json({ ok: true, data: (await run(viewer, body.data, ctx)) ?? null });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return Response.json({ ok: false, error: e.message }, { status: e.status });
  console.error("[api] unhandled error", e);
  return Response.json({ ok: false, error: "Something went wrong. Please try again." }, { status: 500 });
}
