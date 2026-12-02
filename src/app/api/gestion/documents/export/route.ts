import { access } from "@/lib/gestion/access";
import { billing } from "@/lib/gestion/billing";
import { swissToday } from "@/lib/gestion/billing/model";
import { billingCsv, validReportYear } from "@/lib/gestion/billing/reports";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const {session,verified}=await access();
  if (!session || !verified) return new Response("Accès privé requis.",{status:session?403:401});
  const params=new URL(request.url).searchParams;
  const year=params.get("annee")||"all", type=params.get("type")||"factures", client=params.get("client")||undefined;
  if (!validReportYear(year) || !["factures","clients","paiements"].includes(type) || client && client.length>300) return new Response("Filtres invalides.",{status:400});
  const csv=billingCsv(await billing().list(),{year,client,type:type as "factures"|"clients"|"paiements"},swissToday());
  return new Response(csv,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":`attachment; filename="webbing-${type}-${year === "all" ? "toutes-annees" : year}.csv"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
