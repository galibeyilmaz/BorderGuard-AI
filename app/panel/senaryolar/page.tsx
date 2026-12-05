import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { repo } from "@/lib/db";
import { SCENARIOS } from "@/lib/scenarios";
import Nav from "../../components/Nav";
import DeleteScenario from "./DeleteScenario";

export const dynamic = "force-dynamic";

export default async function ScenarioList() {
  const u = await currentUser();
  if (!u) redirect("/");
  if (u.role !== "manager") redirect("/sim");
  const r = repo();
  const [company, own, sessions] = await Promise.all([r.getCompanyName(u.companyId), r.listScenarios(u.companyId), r.listSessions(u.companyId)]);
  const count = (id: string) => sessions.filter((s) => s.scenarioId === id).length;
  const Row = ({ s, mine }: { s: (typeof SCENARIOS)[number]; mine: boolean }) => (
    <tr>
      <td data-l="Senaryo"><b>{s.name}</b><br /><span className="small">{s.tag}</span></td>
      <td data-l="Belge" className="n">{s.docs.length}</td>
      <td data-l="Tutarsızlık" className="n">{s.issues.length}</td>
      <td data-l="Oynanma" className="n">{count(s.id)}</td>
      <td data-l="İşlem">
        <span className="acts">
          {mine && <Link className="ghost sm" href={`/panel/senaryolar/${s.id}`}>Düzenle</Link>}
          <Link className="ghost sm" href={`/panel/senaryolar/yeni?kaynak=${s.id}`}>Kopyala</Link>
          {mine && <DeleteScenario id={s.id} name={s.name} />}
        </span>
      </td>
    </tr>
  );
  return (
    <>
      <Nav name={u.name} role={u.role} company={company} />
      <main className="band">
        <div className="wrap">
          <div className="top">
            <div>
              <h1 className="pt">Senaryo kütüphanesi</h1>
              <p className="small">Kendi sınır vakalarınızı kod yazmadan ekleyin. Kaydettiğiniz senaryo şoförlerinizin tatbikat ekranında hemen görünür.</p>
            </div>
            <Link className="go" href="/panel/senaryolar/yeni">Yeni senaryo</Link>
          </div>
          <h2 className="h">Şirketinize özel ({own.length})</h2>
          {own.length ? (
            <div className="scroll"><table className="stack"><thead><tr><th>Senaryo</th><th className="n">Belge</th><th className="n">Tutarsızlık</th><th className="n">Oynanma</th><th>İşlem</th></tr></thead>
              <tbody>{own.map((s) => <Row key={s.id} s={s} mine />)}</tbody></table></div>
          ) : (
            <p className="empty">Henüz kendi senaryonuz yok. Filonuzda yaşanmış bir sınır gecikmesini “Yeni senaryo” ile ekleyin ya da aşağıdaki hazır vakalardan birini kopyalayıp uyarlayın.</p>
          )}
          <h2 className="h">Hazır senaryolar ({SCENARIOS.length})</h2>
          <div className="scroll"><table className="stack"><thead><tr><th>Senaryo</th><th className="n">Belge</th><th className="n">Tutarsızlık</th><th className="n">Oynanma</th><th>İşlem</th></tr></thead>
            <tbody>{SCENARIOS.map((s) => <Row key={s.id} s={s} mine={false} />)}</tbody></table></div>
          <p className="small" style={{ marginTop: 16 }}>Her senaryonun doğru çözümünü bir gümrük müşavirine onaylatın: yapay zekâ memur, puanlamayı bu metne göre yapar.</p>
        </div>
      </main>
      <style>{`
.pt{font-size:clamp(30px,4.4vw,46px);font-weight:700}
.top{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:12px}
.top .go{text-decoration:none;display:inline-flex;align-items:center}
.h{font-size:24px;font-weight:600;margin:28px 0 6px}
.acts{display:flex;gap:6px;flex-wrap:wrap}
.ghost.sm{border-color:var(--line);padding:6px 12px;min-height:38px;text-decoration:none;color:var(--ink);display:inline-flex;align-items:center;font-size:15px}
.empty{border:1px dashed var(--line);border-radius:10px;padding:16px;background:var(--paper);max-width:70ch}
`}</style>
    </>
  );
}
