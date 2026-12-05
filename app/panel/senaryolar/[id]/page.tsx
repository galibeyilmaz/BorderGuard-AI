import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import { SCENARIOS, type Scenario } from "@/lib/scenarios";
import Nav from "../../../components/Nav";
import ScenarioEditor from "./ScenarioEditor";

export const dynamic = "force-dynamic";

const BLANK: Scenario = {
  id: "", name: "", tag: "", route: "", officer: "", offShort: "",
  open: { tr: "", en: "" },
  docs: [
    { id: "d1", t: "Ticari fatura", no: "", f: [["f1", "Mal tanımı", ""], ["f2", "Brüt ağırlık", ""]] },
    { id: "d2", t: "CMR hamule senedi", no: "", f: [["f1", "Mal tanımı", ""], ["f2", "Brüt ağırlık", ""]] },
  ],
  issues: [{ fields: [], title: "", explain: "" }],
  truth: "", driverFocus: "", script: { tr: [], en: [] },
};

export default async function EditPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kaynak?: string }> }) {
  const [{ id }, { kaynak }] = await Promise.all([params, searchParams]);
  const u = await currentUser();
  if (!u) redirect("/");
  if (u.role !== "manager") redirect("/sim");
  const r = repo();
  const [company, own] = await Promise.all([r.getCompanyName(u.companyId), r.listScenarios(u.companyId)]);
  let initial: Scenario;
  let isNew = false;
  if (id === "yeni") {
    isNew = true;
    const src = kaynak ? [...own, ...SCENARIOS].find((s) => s.id === kaynak) : undefined;
    initial = src ? { ...structuredClone(src), id: "", name: src.name + " (kopya)", builtin: false } : structuredClone(BLANK);
  } else {
    if (SCENARIOS.some((s) => s.id === id)) redirect(`/panel/senaryolar/yeni?kaynak=${id}`);
    const found = own.find((s) => s.id === id);
    if (!found) notFound();
    initial = found;
  }
  return (
    <>
      <Nav name={u.name} role={u.role} company={company} />
      <ScenarioEditor initial={initial} isNew={isNew} />
    </>
  );
}
