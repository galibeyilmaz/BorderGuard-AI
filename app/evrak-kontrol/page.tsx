import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import Nav from "../components/Nav";
import DocChecker from "./DocChecker";

export const dynamic = "force-dynamic";

export default async function DocCheckPage() {
  const u = await currentUser();
  if (!u) redirect("/");
  const r = repo();
  const [company, recent] = await Promise.all([
    r.getCompanyName(u.companyId),
    r.listDocChecks(u.companyId, { userId: u.id, limit: 8 }),
  ]);
  return (
    <>
      <Nav name={u.name} role={u.role} company={company} />
      <DocChecker recent={recent} />
    </>
  );
}
