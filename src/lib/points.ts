// Points system (Back to Glory)
// Action        Pts each
// Sign-up       1
// Applicant     5
// Approval      5
// Class Shout   3
// OPEN          3
export const POINTS = {
  signup: 1,
  applicant: 5,
  approval: 5,
  classShout: 3,
  open: 3,
} as const;

export type ActionKey = "signups" | "applicants" | "approvals" | "classShouts" | "opens";

export const ACTION_KEYS: ActionKey[] = ["signups", "applicants", "approvals", "classShouts", "opens"];

export const ACTION_POINTS: Record<ActionKey, number> = {
  signups: POINTS.signup,
  applicants: POINTS.applicant,
  approvals: POINTS.approval,
  classShouts: POINTS.classShout,
  opens: POINTS.open,
};

export type Counts = Record<ActionKey, number>;

export type DayRow = Counts & {
  id: number;
  date: string;
  notes: string;
};

export type PersonRow = Counts & {
  id: number;
  name: string;
  team: string;
};

export function pointsOf(c: Counts): number {
  return ACTION_KEYS.reduce((sum, k) => sum + c[k] * ACTION_POINTS[k], 0);
}

export const dayPoints = pointsOf;

export function fmt(n: number) {
  return new Intl.NumberFormat("en-US").format(Math.round(n));
}

export function fmtCompact(n: number) {
  if (n >= 1000000) return (n / 1000000).toFixed(2) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  return String(Math.round(n));
}

export function fmtDate(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function fmtDateShort(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDaysISO(base: string, delta: number) {
  const d = new Date(base + "T00:00:00");
  d.setDate(d.getDate() + delta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}
