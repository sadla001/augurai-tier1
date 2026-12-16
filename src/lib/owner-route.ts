import { getSession, type SessionPayload } from "./auth";

export async function ownerRoute(handler: (session: SessionPayload) => Promise<Response>) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Sign in again." }, { status: 401 });
  if (session.role !== "OWNER") return Response.json({ error: "Forbidden" }, { status: 403 });
  return handler(session);
}
