import { formatDateIST } from "@/lib/dates";
import { ownerRoute } from "@/lib/owner-route";
import { prisma } from "@/lib/prisma";
import { dailyCsv, dailyRows, reportRange, reportSummary, salesCsv, saleRows } from "@/lib/reports";

export async function GET(request: Request) {
  return ownerRoute(async () => {
    const params = new URL(request.url).searchParams;
    const range = reportRange(params.get("from") ?? undefined, params.get("to") ?? undefined);
    const view = params.get("view") ?? "daily";
    const file = params.get("csv");
    if (!range || !["daily", "weekly"].includes(view) || (file !== null && !["daily", "sales"].includes(file))) {
      return Response.json({ error: "Invalid report dates, view or export." }, { status: 400 });
    }
    if (!file) {
      const data = await prisma.$transaction(tx => reportSummary(tx, range, view === "weekly"));
      return Response.json(data);
    }
    const csv = file === "daily" ? dailyCsv(await dailyRows(prisma, range)) : salesCsv(await saleRows(prisma, range));
    const name = `augurai-${file}-${formatDateIST(range.gte)}-${formatDateIST(range.lte)}.csv`;
    return new Response(csv, { headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    } });
  });
}
