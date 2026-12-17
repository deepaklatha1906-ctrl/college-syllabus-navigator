/**
 * Liveness endpoint. Also verifies the app is serving requests in deployments.
 * Route handlers are not cached by default in Next.js.
 */
export function GET() {
  return Response.json({ status: "ok", service: "web" });
}
