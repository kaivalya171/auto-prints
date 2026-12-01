import { NextRequest } from 'next/server';
import { eventBus } from '@/lib/db';

export async function GET(req: NextRequest) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // Send initial heartbeat
      controller.enqueue(encoder.encode(`event: ping\ndata: ${JSON.stringify({ time: Date.now() })}\n\n`));

      // Subscribe to job events
      const unsubscribeJob = eventBus.subscribeJob((job) => {
        controller.enqueue(encoder.encode(`event: job_update\ndata: ${JSON.stringify(job)}\n\n`));
      });

      // Subscribe to agent status events
      const unsubscribeAgent = eventBus.subscribeAgent((status) => {
        controller.enqueue(encoder.encode(`event: agent_status\ndata: ${JSON.stringify(status)}\n\n`));
      });

      // Subscribe to supplies events
      const unsubscribeSupplies = eventBus.subscribeSupplies((data) => {
        controller.enqueue(encoder.encode(`event: supplies_update\ndata: ${JSON.stringify(data)}\n\n`));
      });

      // Send ping every 25 seconds to keep connection alive
      const interval = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`event: ping\ndata: ${JSON.stringify({ time: Date.now() })}\n\n`));
        } catch {
          clearInterval(interval);
        }
      }, 25000);

      req.signal.addEventListener('abort', () => {
        clearInterval(interval);
        unsubscribeJob();
        unsubscribeAgent();
        unsubscribeSupplies();
        try {
          controller.close();
        } catch {}
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
