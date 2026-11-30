import { staffSession } from "@/lib/auth";
import { onDbChange } from "@/lib/db";

export const dynamic = "force-dynamic";

// Live order updates for the dashboard. Every database mutation notifies the
// stream, so the table refreshes within milliseconds of a change instead of
// waiting for the next polling tick.
export async function GET(request: Request) {
  if (!staffSession(request)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | undefined;

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let pending: ReturnType<typeof setTimeout> | undefined;

      const send = (event: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${Date.now()}\n\n`));
        } catch {
          closed = true;
        }
      };

      // Tell the client we are live right away.
      send("sync");

      // Collapse bursts of writes (e.g. a 3-glass checkout) into one event.
      const unsubscribe = onDbChange(() => {
        if (pending) clearTimeout(pending);
        pending = setTimeout(() => send("sync"), 50);
      });

      // Keep proxies from closing an idle connection.
      const heartbeat = setInterval(() => send("ping"), 25000);

      cleanup = () => {
        closed = true;
        if (pending) clearTimeout(pending);
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      };

      request.signal.addEventListener("abort", () => cleanup?.());
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
