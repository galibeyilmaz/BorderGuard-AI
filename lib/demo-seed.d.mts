import type { Mode } from "./scenarios";
import type { Feedback, Role } from "./db";

export declare const DEMO: {
  readonly managerEmail: string;
  readonly driverEmail: string;
  readonly password: string;
};

export declare const SCORE_WEIGHTS: Record<Mode, readonly [number, number, number, number]>;

export type DemoPerson = { name: string; email: string; role: Role; skill: number; daysAgo: number };
export type DemoSession = {
  email: string;
  scenarioId: string;
  mode: Mode;
  lang: "tr" | "en";
  verdict: string;
  total: number;
  ikna: number;
  evrak: number;
  mevzuat: number;
  sure: number;
  minutes: number;
  turns: number;
  delayHours: number;
  feedback: Feedback;
  createdAt: string;
};

export declare function buildDemoSeed(now?: number): {
  companyName: string;
  people: DemoPerson[];
  sessions: DemoSession[];
};
