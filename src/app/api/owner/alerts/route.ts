import { activeAlerts, refreshAlerts } from "@/lib/alerts";
import { formatDateIST } from "@/lib/dates";
import { ownerRoute } from "@/lib/owner-route";
import { prisma } from "@/lib/prisma";

export async function GET() {
  return ownerRoute(async () => {
    const result = await prisma.$transaction(async tx => {
      await refreshAlerts(tx);
      const active = await activeAlerts(tx);
      const history = await tx.alert.findMany({
        where: { status: "ACKNOWLEDGED" }, orderBy: { acknowledgedAt: "desc" },
        include: { acknowledgedBy: { select: { name: true } } },
      });
      return {
        active: active.map(a => ({ ...a, date: formatDateIST(a.date) })),
        history: history.map(a => ({ ...a, date: formatDateIST(a.date) })),
      };
    });
    return Response.json(result);
  });
}

export async function POST(request: Request) {
  return ownerRoute(async session => {
    const body = await request.json().catch(() => null);
    if (typeof body?.id !== "string" || !body.id ||
      (body.note != null && (typeof body.note !== "string" || body.note.length > 500))) {
      return Response.json({ error: "Provide an alert and an optional note of up to 500 characters." }, { status: 400 });
    }
    const saved = await prisma.$transaction(async tx => {
      const before = await tx.alert.findUnique({ where: { id: body.id } });
      if (before?.status !== "ACTIVE") return null;
      const after = await tx.alert.update({
        where: { id: before.id, status: "ACTIVE" },
        data: { status: "ACKNOWLEDGED", acknowledgedById: session.userId,
          acknowledgedAt: new Date(), ackNote: body.note?.trim() || null },
      });
      await tx.auditLog.create({ data: {
        userId: session.userId, action: "ALERT_ACK", entity: "Alert", entityId: before.id,
        beforeJson: JSON.stringify(before), afterJson: JSON.stringify(after),
      } });
      return after;
    });
    return saved ? Response.json({ id: saved.id })
      : Response.json({ error: "This alert is no longer active. Refresh the list." }, { status: 409 });
  });
}
