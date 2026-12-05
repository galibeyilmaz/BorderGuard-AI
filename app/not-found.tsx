import Link from "next/link";
export default function NotFound() {
  return <main className="band"><div className="wrap"><h1 style={{ fontSize: 40 }}>Sayfa bulunamadı</h1><p><Link href="/">Ana sayfaya dön</Link></p></div></main>;
}
