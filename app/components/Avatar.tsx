"use client";
import { useEffect, useRef, type RefObject } from "react";

export type Phase = "idle" | "connecting" | "speaking" | "listening" | "thinking" | "tap" | "done";

type Props = {
  phase: Phase;
  mood: number; // 0 sakin … 100 çok şüpheli
  levelRef?: RefObject<number>; // 0..1 ses şiddeti (ağız hareketi)
  videoRef?: RefObject<HTMLVideoElement | null>;
  audioRef?: RefObject<HTMLAudioElement | null>;
  live?: boolean; // Simli video yayında mı
  caption?: { officer?: string; user?: string };
};

const LAMP: Partial<Record<Phase, string>> = { speaking: "#7ea2ff", listening: "#ff5a4e", thinking: "#f2c200", tap: "#5fd197", connecting: "#f2c200" };

export default function Avatar({ phase, mood, levelRef, videoRef, audioRef, live, caption }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const st = useRef({ phase, mood });
  st.current = { phase, mood };

  useEffect(() => {
    const root = svg.current; if (!root) return;
    const q = (id: string) => root.querySelector<SVGElement>("#" + id)!;
    const eL = q("eyeL"), eR = q("eyeR"), pL = q("pL"), pR = q("pR"), bL = q("brL"), bR = q("brR"), mO = q("mO"), mL = q("mL"), head = q("head");
    let raf = 0, mouth = 0, nextBlink = performance.now() + 2500, blinkUntil = 0, look = { x: 0, y: 0 };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = (t: number) => {
      const { phase: ph, mood: md } = st.current;
      if (t > nextBlink) { blinkUntil = t + 130; nextBlink = t + 2200 + Math.random() * 3500; }
      const eyeS = t < blinkUntil ? 0.12 : 1;
      if (Math.random() < 0.006) look = { x: (Math.random() - 0.5) * 4, y: (Math.random() - 0.5) * 2 };
      const tx = ph === "thinking" ? -3.5 : ph === "listening" ? Math.sin(t / 900) * 1.2 : look.x;
      const ty = ph === "thinking" ? 3 : ph === "listening" ? 0 : look.y;
      eL.setAttribute("transform", `translate(178 166) scale(1 ${eyeS})`);
      eR.setAttribute("transform", `translate(222 166) scale(1 ${eyeS})`);
      for (const p of [pL, pR]) { p.setAttribute("cx", String(tx)); p.setAttribute("cy", String(ty)); }
      const a = ((md - 45) / 55) * 16, dy = md > 70 ? 3 : 0;
      bL.setAttribute("transform", `translate(0 ${dy}) rotate(${a} 178 150)`);
      bR.setAttribute("transform", `translate(0 ${dy}) rotate(${-a} 222 150)`);
      const lvl = ph === "speaking" ? Math.min(1, (levelRef?.current ?? 0) * 1.6) : 0;
      mouth += (lvl - mouth) * 0.4;
      mO.setAttribute("ry", (1 + mouth * 9).toFixed(2));
      mO.setAttribute("rx", (11 - mouth * 2).toFixed(2));
      const c = md < 35 ? 5 : md > 70 ? -6 : 0;
      mL.setAttribute("d", `M-13 0 Q0 ${ph === "speaking" ? c * 0.4 : c} 13 0`);
      mL.setAttribute("opacity", mouth > 0.3 ? "0.3" : "1");
      const bob = reduce ? 0 : ph === "speaking" ? Math.sin(t / 260) * 1.4 : Math.sin(t / 1400) * 0.5;
      head.setAttribute("transform", `rotate(${bob.toFixed(2)} 200 210)`);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [levelRef]);

  return (
    <div className="avw">
    <div className="stage">
      <span className="aibadge">Yapay zekâ karakteri</span>
      <span className="lamp" style={{ background: LAMP[phase] ?? "#3a414b" }} aria-hidden />
      {videoRef && (
        <video ref={videoRef} autoPlay playsInline muted className="vid" style={{ display: live ? "block" : "none" }} />
      )}
      {audioRef && <audio ref={audioRef} autoPlay />}
      <svg ref={svg} viewBox="0 0 400 340" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Kadın gümrük memuru avatarı" style={{ display: live ? "none" : "block" }}>
        <defs>
          <linearGradient id="gBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2c3644" /><stop offset="1" stopColor="#141920" /></linearGradient>
          <linearGradient id="gSkin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d7a985" /><stop offset="1" stopColor="#b5825f" /></linearGradient>
          <linearGradient id="gUni" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a3d63" /><stop offset="1" stopColor="#172238" /></linearGradient>
          <pattern id="pBl" width="10" height="16" patternUnits="userSpaceOnUse"><rect width="10" height="7" fill="#9fb3cc" opacity=".14" /></pattern>
        </defs>
        <rect width="400" height="340" fill="url(#gBg)" />
        <rect x="0" y="0" width="400" height="140" fill="url(#pBl)" />
        <rect x="24" y="40" width="70" height="46" rx="3" fill="#0e1218" opacity=".7" /><rect x="30" y="46" width="58" height="6" fill="#4e6a99" /><rect x="30" y="56" width="40" height="4" fill="#3a4659" /><rect x="30" y="64" width="48" height="4" fill="#3a4659" />
        <path d="M58 340 C70 262 136 236 200 233 C264 236 330 262 342 340Z" fill="url(#gUni)" />
        <path d="M98 262 l46 -12 l4 12 l-46 12Z" fill="#c9a227" /><path d="M302 262 l-46 -12 l-4 12 l46 12Z" fill="#c9a227" />
        <path d="M170 236 L200 292 L230 236 Z" fill="#dfe5ee" />
        <path d="M194 248 L206 248 L211 302 L200 314 L189 302Z" fill="#0f1626" />
        <rect x="250" y="280" width="34" height="22" rx="2" fill="#d8b43a" opacity=".85" />
        <rect x="185" y="196" width="30" height="46" rx="10" fill="#b88464" />
        <g id="head">
          <path d="M134 118C122 172 124 220 146 242Q170 254 188 238L212 238Q230 254 254 242C276 220 278 172 266 118Z" fill="#3a2418" />
          <ellipse cx="200" cy="162" rx="53" ry="64" fill="url(#gSkin)" />
          <ellipse cx="170" cy="190" rx="11" ry="6" fill="#e07a7a" opacity=".28" /><ellipse cx="230" cy="190" rx="11" ry="6" fill="#e07a7a" opacity=".28" />
          <path d="M146 122C150 150 148 176 140 200C132 172 134 146 140 122Z" fill="#3a2418" /><path d="M254 122C250 150 252 176 260 200C268 172 266 146 260 122Z" fill="#3a2418" />
          <path d="M150 124C168 140 196 138 214 128C200 146 172 150 150 142Z" fill="#3a2418" />
          <g id="eyeL" transform="translate(178 166)"><ellipse rx="10" ry="6.5" fill="#f4f1ea" /><circle id="pL" r="4.2" fill="#2a1d15" /><path d="M-12-4Q0-12 12-4" stroke="#1c120c" strokeWidth="2.6" fill="none" strokeLinecap="round" /><path d="M-12-4L-15-7" stroke="#1c120c" strokeWidth="2" strokeLinecap="round" /></g>
          <g id="eyeR" transform="translate(222 166)"><ellipse rx="10" ry="6.5" fill="#f4f1ea" /><circle id="pR" r="4.2" fill="#2a1d15" /><path d="M-12-4Q0-12 12-4" stroke="#1c120c" strokeWidth="2.6" fill="none" strokeLinecap="round" /><path d="M12-4L15-7" stroke="#1c120c" strokeWidth="2" strokeLinecap="round" /></g>
          <line id="brL" x1="167" y1="150" x2="189" y2="148" stroke="#3a2418" strokeWidth="4" strokeLinecap="round" />
          <line id="brR" x1="211" y1="148" x2="233" y2="150" stroke="#3a2418" strokeWidth="4" strokeLinecap="round" />
          <path d="M200 168Q197 182 204 185" stroke="#a8765a" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <g transform="translate(200 205)">
            <ellipse id="mO" rx="11" ry="1" fill="#6e1f2c" />
            <path id="mL" d="M-13 0Q0 0 13 0" stroke="#b5485a" strokeWidth="4" fill="none" strokeLinecap="round" />
          </g>
          <path d="M126 106 C148 60 252 60 274 106 L265 124 L135 124Z" fill="#1f2f4f" />
          <rect x="135" y="112" width="130" height="16" fill="#0d1422" />
          <circle cx="200" cy="98" r="11" fill="#d8b43a" /><circle cx="200" cy="98" r="5" fill="#1f2f4f" />
          <path d="M137 127 Q200 147 263 127 L259 121 Q200 137 141 121Z" fill="#090d14" />
        </g>
        <rect x="0" y="298" width="400" height="42" fill="#3a3f46" /><rect x="0" y="294" width="400" height="6" fill="#5b626b" />
        <rect x="138" y="306" width="124" height="24" rx="3" fill="#e9e6dc" />
        <text x="200" y="322" textAnchor="middle" fontFamily="sans-serif" fontSize="13" fontWeight="600" fill="#14171b">GÜMRÜK · CUSTOMS</text>
        <path d="M0 0 L120 0 L20 340 L0 340Z" fill="#fff" opacity=".04" /><path d="M300 0 L330 0 L230 340 L200 340Z" fill="#fff" opacity=".035" />
      </svg>
    </div>
      {caption && (caption.officer || caption.user) ? (
        <div className="cap">
          {caption.officer ? <p>{caption.officer}</p> : null}
          {caption.user ? <p className="u">{caption.user}</p> : null}
        </div>
      ) : null}
      <style>{`
.avw{display:grid;gap:8px}
.stage{position:relative;border-radius:10px;overflow:hidden;border:6px solid #3a414b;background:#151a21;aspect-ratio:400/340;max-height:var(--stage-max,none);width:100%}
.stage svg,.stage .vid{display:block;width:100%;height:100%;object-fit:cover}
.aibadge{position:absolute;left:10px;top:10px;z-index:2;background:rgba(0,0,0,.6);color:#eef0f2;font-size:12px;padding:3px 8px;border-radius:5px}
.lamp{position:absolute;right:12px;top:12px;z-index:2;width:16px;height:16px;border-radius:50%;box-shadow:0 0 12px currentColor;transition:background .3s}
.cap{display:grid;gap:6px;min-height:3.2em}
.cap p{margin:0;background:#0f1216;color:#fff;padding:8px 12px;border-radius:8px;font-size:16px;line-height:1.4;border-left:4px solid #7ea2ff}
.cap p.u{color:#ffd66b;border-left-color:#f2c200}
`}</style>
    </div>
  );
}
