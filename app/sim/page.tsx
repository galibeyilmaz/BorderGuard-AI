import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import { publicScenario } from "@/lib/scenarios";
import { scenariosFor } from "@/lib/catalog";
import Nav from "../components/Nav";
import Simulator from "./Simulator";

export const dynamic = "force-dynamic";

export default async function SimPage() {
  const u = await currentUser();
  if (!u) redirect("/");
  const r = repo();
  const [company, mine, all] = await Promise.all([r.getCompanyName(u.companyId), r.listSessionSummaries(u.companyId, { userId: u.id, limit: 6 }), scenariosFor(u.companyId)]);
  const recent = mine.map((s) => ({ id: s.id, scenarioId: s.scenarioId, total: s.total, verdict: s.verdict, createdAt: s.createdAt, mode: s.mode }));
  return (
    <>
      <Nav name={u.name} role={u.role} company={company} />
      <Simulator scenarios={all.map(publicScenario)} recent={recent} defaultMode={u.role === "manager" ? "ops" : "driver"} />
    </>
  );
}
