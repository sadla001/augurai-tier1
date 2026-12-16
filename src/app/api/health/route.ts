import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  // Check the migrated database without exposing account or farm details.
  const ready = await prisma.user.findFirst({
    where: { role: "OWNER", active: true }, select: { id: true },
  }).catch(() => null);
  return Response.json({ ok: !!ready }, {
    status: ready ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
