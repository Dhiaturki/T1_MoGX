"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Trophy, Target, TrendingUp, CalendarDays, Zap, Users, UserCheck, UserPlus, Megaphone, DoorOpen,
  Plus, Minus, Trash2, FileSpreadsheet, Crown, Flame, Sparkles, LayoutDashboard, Table2, Check, X,
  Activity, Award, Lightbulb, ArrowUpRight, ArrowDownRight, Gauge, CircleCheck, Search, Medal,
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  BarChart, Bar, ReferenceLine,
} from "recharts";
import {
  ACTION_KEYS, ACTION_POINTS, pointsOf, fmt, fmtCompact, fmtDate, fmtDateShort, todayISO, addDaysISO, initials,
  type ActionKey, type Counts, type DayRow, type PersonRow,
} from "@/lib/points";

type Settings = { goalPoints: number };

const ACTIONS: { key: ActionKey; label: string; icon: LucideIcon; color: string; hint: string }[] = [
  { key: "signups", label: "Sign-up", icon: UserPlus, color: "#38bdf8", hint: "New person joined" },
  { key: "applicants", label: "Applicant", icon: Users, color: "#a78bfa", hint: "Applied to join" },
  { key: "approvals", label: "Approval", icon: UserCheck, color: "#34d399", hint: "Approved & onboarded" },
  { key: "classShouts", label: "Class Shout", icon: Megaphone, color: "#fbbf24", hint: "Shouted in a class" },
  { key: "opens", label: "OPEN", icon: DoorOpen, color: "#fb7185", hint: "OPEN session held" },
];

const AVATAR_GRADIENTS = [
  "from-amber-300 to-amber-600",
  "from-sky-300 to-blue-600",
  "from-violet-300 to-purple-700",
  "from-emerald-300 to-teal-600",
  "from-rose-300 to-pink-600",
  "from-orange-300 to-red-600",
];

const EMPTY: Counts = { signups: 0, applicants: 0, approvals: 0, classShouts: 0, opens: 0 };
const JSON_HEADERS = { "Content-Type": "application/json" };

function sumCounts(rows: Counts[]): Counts {
  const t: Counts = { ...EMPTY };
  for (const r of rows) for (const k of ACTION_KEYS) t[k] += r[k];
  return t;
}

function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const p = payload[0]?.payload;
  if (!p) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-[#0d1326]/95 px-3.5 py-3 shadow-2xl backdrop-blur">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">{label}</p>
      <p className="mt-1 text-lg font-extrabold text-amber-300">{fmt(p.points)} pts</p>
      <p className="mt-1 text-xs text-slate-400">
        {p.signups} sign-ups · {p.applicants} applicants · {p.approvals} approvals
      </p>
    </div>
  );
}

function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const idx = [...name].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR_GRADIENTS.length;
  const dim = size === "lg" ? "h-16 w-16 text-lg" : size === "md" ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs";
  return (
    <div className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br font-black text-[#1a1200] shadow-lg ring-2 ring-white/10 ${AVATAR_GRADIENTS[idx]} ${dim}`}>
      {initials(name) || "?"}
    </div>
  );
}

function StackBar({ counts }: { counts: Counts }) {
  const total = pointsOf(counts) || 1;
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/5">
      {ACTIONS.map((a) => {
        const pts = counts[a.key] * ACTION_POINTS[a.key];
        return (
          <div key={a.key} className="h-full transition-all duration-500" style={{ width: `${(pts / total) * 100}%`, background: a.color }}
            title={`${a.label}: ${fmt(pts)} pts`} />
        );
      })}
    </div>
  );
}

function CountStepper({ value, color, onMinus, onPlus }: { value: number; color: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
      <button onClick={onMinus} aria-label="Remove one" className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white">
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="min-w-[2.25rem] text-center text-sm font-extrabold" style={{ color }}>{value}</span>
      <button onClick={onPlus} aria-label="Add one" className="grid h-7 w-7 place-items-center rounded-lg text-[#0b1020] transition hover:brightness-110" style={{ background: color }}>
        <Plus className="h-3.5 w-3.5" strokeWidth={3} />
      </button>
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  const medal =
    rank === 1 ? "bg-gradient-to-br from-amber-200 to-amber-500 text-[#1a1200]"
      : rank === 2 ? "bg-gradient-to-br from-slate-200 to-slate-400 text-[#0b1020]"
        : rank === 3 ? "bg-gradient-to-br from-orange-300 to-orange-600 text-[#1a0d00]"
          : "bg-white/5 text-slate-400";
  return <span className={`inline-grid h-8 w-8 place-items-center rounded-full text-xs font-black ${medal}`}>{rank}</span>;
}

export default function Home() {
  const [days, setDays] = useState<DayRow[]>([]);
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [settings, setSettings] = useState<Settings>({ goalPoints: 2500 });
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState("2500");
  const [chartMode, setChartMode] = useState<"points" | "volume">("points");
  const [query, setQuery] = useState("");
  const [personOpen, setPersonOpen] = useState(false);
  const [personDraft, setPersonDraft] = useState({ name: "", team: "Class A" });

  const load = useCallback(async () => {
    try {
      const [dRes, sRes, pRes] = await Promise.all([fetch("/api/days"), fetch("/api/settings"), fetch("/api/people")]);
      const dJson = await dRes.json();
      const sJson = await sRes.json();
      const pJson = await pRes.json();
      setDays(dJson.days || []);
      setPeople(pJson.people || []);
      if (sJson.settings) {
        setSettings({ goalPoints: sJson.settings.goalPoints });
        setGoalDraft(String(sJson.settings.goalPoints));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  // ---------- team totals (from daily log) ----------
  const totals = useMemo(() => sumCounts(days), [days]);
  const totalPoints = useMemo(() => pointsOf(totals), [totals]);
  const goal = settings.goalPoints;
  const progress = goal > 0 ? Math.min(100, (totalPoints / goal) * 100) : 0;
  const remaining = Math.max(0, goal - totalPoints);
  const daysLogged = days.length;
  const avgPerDay = daysLogged ? totalPoints / daysLogged : 0;

  const bestDay = useMemo(() => {
    if (!days.length) return null;
    let best = days[0];
    let bp = pointsOf(days[0]);
    for (const d of days) {
      const p = pointsOf(d);
      if (p > bp) { bp = p; best = d; }
    }
    return { row: best, points: bp };
  }, [days]);

  const applicantsPerSignup = totals.signups ? totals.applicants / totals.signups : 0;
  const approvalsPerApplicant = totals.applicants ? totals.approvals / totals.applicants : 0;
  const approvalRate = totals.signups ? totals.approvals / totals.signups : 0;

  const scoreboard = useMemo(() => ACTIONS.map((a) => {
    const count = totals[a.key];
    const pts = ACTION_POINTS[a.key];
    const earned = count * pts;
    const share = totalPoints ? (earned / totalPoints) * 100 : 0;
    return { ...a, pts, count, earned, share };
  }), [totals, totalPoints]);

  const chartData = useMemo(() => days.map((d) => ({
    date: d.date, label: fmtDateShort(d.date), points: pointsOf(d),
    signups: d.signups, applicants: d.applicants, approvals: d.approvals,
    classShouts: d.classShouts, opens: d.opens,
  })), [days]);

  const volumeData = useMemo(() => days.map((d) => ({
    label: fmtDateShort(d.date), signups: d.signups, applicants: d.applicants, approvals: d.approvals,
  })), [days]);

  const momentum = useMemo(() => {
    if (days.length < 2) return null;
    const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
    const last7 = sorted.slice(-7);
    const prev7 = sorted.slice(-14, -7);
    const avg = (arr: DayRow[]) => (arr.length ? arr.reduce((s, d) => s + pointsOf(d), 0) / arr.length : 0);
    const l = avg(last7);
    const p = avg(prev7);
    const diff = p ? ((l - p) / p) * 100 : 0;
    return { lastAvg: l, prevAvg: p, diff };
  }, [days]);

  const pace = useMemo(() => {
    if (!avgPerDay) return null;
    const daysNeeded = remaining / avgPerDay;
    const finish = addDaysISO(todayISO(), Math.ceil(daysNeeded));
    return { daysNeeded, finish };
  }, [avgPerDay, remaining]);

  const topAction = useMemo(() => [...scoreboard].sort((a, b) => b.earned - a.earned)[0], [scoreboard]);

  const streak = useMemo(() => {
    if (!days.length) return 0;
    const set = new Set(days.map((d) => d.date));
    let s = 0;
    let cur = todayISO();
    if (!set.has(cur)) cur = addDaysISO(cur, -1);
    while (set.has(cur)) { s++; cur = addDaysISO(cur, -1); }
    return s;
  }, [days]);

  // ---------- people ----------
  const ranked = useMemo(
    () => [...people].sort((a, b) => pointsOf(b) - pointsOf(a) || a.name.localeCompare(b.name)),
    [people],
  );
  const podium = ranked.slice(0, 3);
  const filteredPeople = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ranked;
    return ranked.filter((p) => `${p.name} ${p.team}`.toLowerCase().includes(q));
  }, [ranked, query]);
  const playerPoints = useMemo(() => pointsOf(sumCounts(people)), [people]);

  // ---------- daily log mutations ----------
  const updateLocal = (id: number, field: keyof DayRow, value: string | number) => {
    setDays((prev) => prev.map((d) => (d.id === id ? { ...d, [field]: value } : d)));
  };

  const persist = async (row: DayRow) => {
    setSavingId(row.id);
    try {
      await fetch(`/api/days/${row.id}`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify(row) });
      setToast("Saved");
    } finally {
      setSavingId(null);
    }
  };

  const addDay = async () => {
    const last = days.length ? [...days].sort((a, b) => a.date.localeCompare(b.date)).pop() : null;
    const date = last ? addDaysISO(last.date, 1) : todayISO();
    const res = await fetch("/api/days", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ date, signups: 0, applicants: 0, approvals: 0, classShouts: 0, opens: 0, notes: "" }),
    });
    const json = await res.json();
    if (json.day) {
      setDays((prev) => [...prev, json.day].sort((a, b) => a.date.localeCompare(b.date)));
      setToast(`Added ${fmtDate(date)}`);
    }
  };

  const removeDay = async (id: number) => {
    await fetch(`/api/days/${id}`, { method: "DELETE" });
    setDays((prev) => prev.filter((d) => d.id !== id));
    setToast("Row deleted");
  };

  const saveGoal = async () => {
    const g = Math.max(1, Math.floor(Number(goalDraft) || 2500));
    const res = await fetch("/api/settings", { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ goalPoints: g }) });
    const json = await res.json();
    if (json.settings) {
      setSettings({ goalPoints: json.settings.goalPoints });
      setGoalOpen(false);
      setToast("Goal updated");
    }
  };

  // ---------- people mutations ----------
  const bump = async (id: number, key: ActionKey, delta: number) => {
    const p = people.find((x) => x.id === id);
    if (!p) return;
    const next = Math.max(0, p[key] + delta);
    if (next === p[key]) return;
    setPeople((prev) => prev.map((x) => (x.id === id ? ({ ...x, [key]: next } as PersonRow) : x)));
    await fetch(`/api/people/${id}`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ [key]: next }) });
    if (delta > 0) setToast(`+${ACTION_POINTS[key]} pts · ${p.name}`);
  };

  const addPerson = async () => {
    const name = personDraft.name.trim();
    if (!name) return;
    const res = await fetch("/api/people", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(personDraft) });
    const json = await res.json();
    if (json.person) {
      setPeople((prev) => [...prev, json.person as PersonRow]);
      setPersonOpen(false);
      setPersonDraft({ name: "", team: "Class A" });
      setToast(`${name} joined the board`);
    }
  };

  const removePerson = async (id: number) => {
    await fetch(`/api/people/${id}`, { method: "DELETE" });
    setPeople((prev) => prev.filter((p) => p.id !== id));
    setToast("Player removed");
  };

  const ringR = 64;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC - (progress / 100) * ringC;

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#060913]">
        <div className="flex items-center gap-3 text-slate-300">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-400/30 border-t-amber-400" />
          <p className="text-sm font-medium tracking-wide">Loading your hackathon sheet…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100">
      {/* ambient glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[480px] w-[820px] -translate-x-1/2 rounded-full bg-amber-500/10 blur-[120px]" />
        <div className="absolute right-[-180px] top-[380px] h-[420px] w-[420px] rounded-full bg-violet-600/10 blur-[110px]" />
        <div className="absolute left-[-180px] top-[720px] h-[380px] w-[380px] rounded-full bg-emerald-500/10 blur-[110px]" />
      </div>

      {/* top bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#060913]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-600 shadow-lg shadow-amber-500/25">
              <Trophy className="h-5 w-5 text-[#1a1200]" strokeWidth={2.4} />
            </div>
            <div>
              <p className="text-base font-extrabold leading-tight tracking-tight">Back to Glory</p>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300/80">Hackathon Command Center</p>
            </div>
          </div>

          <nav className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1 text-xs font-bold lg:flex">
            {[
              { href: "#dashboard", label: "Dashboard" },
              { href: "#players", label: "Players" },
              { href: "#sheet", label: "Daily log" },
            ].map((n) => (
              <a key={n.href} href={n.href} className="rounded-full px-4 py-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white">{n.label}</a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href="/api/export/xlsx"
              onClick={() => setToast("Preparing your Excel file…")}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-400/20"
            >
              <FileSpreadsheet className="h-4 w-4" /> <span className="hidden sm:inline">Export XLSX</span>
            </a>
            <button onClick={addDay} className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3.5 py-2 text-xs font-extrabold text-[#1a1200] shadow-lg shadow-amber-500/25 transition hover:brightness-110">
              <Plus className="h-4 w-4" strokeWidth={3} /> Add day
            </button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        {/* HERO */}
        <section className="fade-up grid gap-6 pt-8 lg:grid-cols-[1.35fr_0.85fr]">
          <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.07] to-white/[0.02] p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-amber-300">
                <Sparkles className="h-3.5 w-3.5" /> Scoreboard live
              </span>
              <span className="flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-[11px] font-semibold text-slate-300">
                <CalendarDays className="h-3.5 w-3.5" /> {daysLogged} days logged
              </span>
              {streak > 1 && (
                <span className="flex items-center gap-1.5 rounded-full bg-orange-400/15 px-3 py-1 text-[11px] font-bold text-orange-300">
                  <Flame className="h-3.5 w-3.5" /> {streak}-day streak
                </span>
              )}
            </div>
            <h1 className="mt-5 text-4xl font-black leading-[1.05] tracking-tight sm:text-5xl">
              Turn every signup<br />into <span className="gold-text">glory.</span>
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400">
              Log sign-ups, applicants, approvals, class shouts and OPENs. Points, progress, pace and the
              individual leaderboard all update the moment you log an action.
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              {ACTIONS.map(({ key, label, icon: Icon, color }) => (
                <span key={key} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3 text-[11px] font-semibold text-slate-300">
                  <span className="grid h-6 w-6 place-items-center rounded-full text-[#0b1020]" style={{ background: color }}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {label} <b className="text-white">+{ACTION_POINTS[key]}</b>
                </span>
              ))}
            </div>

            <div className="mt-7 flex flex-wrap items-end gap-x-8 gap-y-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500">Total points</p>
                <p className="mt-1 text-5xl font-black tracking-tight text-white">{fmt(totalPoints)}</p>
                <p className="mt-1 text-xs text-slate-400">of {fmt(goal)} goal · {fmt(remaining)} to go</p>
              </div>
              <div className="min-w-[220px] flex-1">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-400">Progress to goal</span>
                  <span className="text-amber-300">{progress.toFixed(1)}%</span>
                </div>
                <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300 transition-all duration-700" style={{ width: `${progress}%` }} />
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
                  <span>Avg <b className="text-slate-200">{fmt(avgPerDay)} pts/day</b></span>
                  <span>Best <b className="text-slate-200">{bestDay ? `${fmt(bestDay.points)} pts` : "—"}</b></span>
                  {pace && <span>On pace to finish <b className="text-slate-200">{fmtDate(pace.finish)}</b></span>}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              <a href="#dashboard" className="rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-slate-900 transition hover:bg-slate-200">View dashboard</a>
              <a href="#players" className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-100 transition hover:bg-white/10">Player leaderboard</a>
              <button onClick={() => { setGoalDraft(String(goal)); setGoalOpen(true); }} className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-100 transition hover:bg-white/10">
                <Target className="h-4 w-4 text-amber-300" /> Edit goal
              </button>
            </div>
          </div>

          {/* Goal ring + conversion */}
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-5 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
              <div className="relative h-[150px] w-[150px] shrink-0">
                <svg viewBox="0 0 150 150" className="h-full w-full -rotate-90">
                  <defs>
                    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" />
                      <stop offset="100%" stopColor="#fde68a" />
                    </linearGradient>
                  </defs>
                  <circle cx="75" cy="75" r={ringR} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="12" />
                  <circle cx="75" cy="75" r={ringR} fill="none" stroke="url(#gold)" strokeWidth="12" strokeLinecap="round"
                    strokeDasharray={ringC} strokeDashoffset={ringOffset} className="transition-all duration-700" />
                </svg>
                <div className="absolute inset-0 grid place-items-center text-center">
                  <div>
                    <p className="text-2xl font-black text-white">{progress.toFixed(0)}%</p>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">of goal</p>
                  </div>
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400"><Gauge className="h-4 w-4 text-amber-300" /> Conversion</p>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between gap-2"><span className="text-slate-400">Applicants / sign-up</span><b className="text-white">{applicantsPerSignup.toFixed(2)}×</b></div>
                  <div className="flex justify-between gap-2"><span className="text-slate-400">Approvals / applicant</span><b className="text-white">{approvalsPerApplicant.toFixed(2)}×</b></div>
                  <div className="flex justify-between gap-2"><span className="text-slate-400">Sign-up → approval</span><b className="text-emerald-300">{(approvalRate * 100).toFixed(1)}%</b></div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Sign-ups", value: totals.signups, icon: UserPlus, color: "text-sky-300 bg-sky-400/10 border-sky-400/20" },
                { label: "Applicants", value: totals.applicants, icon: Users, color: "text-violet-300 bg-violet-400/10 border-violet-400/20" },
                { label: "Approvals", value: totals.approvals, icon: UserCheck, color: "text-emerald-300 bg-emerald-400/10 border-emerald-400/20" },
              ].map((c) => (
                <div key={c.label} className={`rounded-2xl border p-4 ${c.color}`}>
                  <c.icon className="h-5 w-5" />
                  <p className="mt-2 text-2xl font-black text-white">{fmt(c.value)}</p>
                  <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">{c.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* KPI strip */}
        <section className="fade-up fade-up-1 mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {[
            { label: "Goal (points)", value: fmt(goal), icon: Target, sub: "Target to beat" },
            { label: "Days logged", value: String(daysLogged), icon: CalendarDays, sub: `${streak}-day streak` },
            { label: "Avg points / day", value: fmt(avgPerDay), icon: TrendingUp, sub: "Across all days" },
            { label: "Best day", value: bestDay ? fmt(bestDay.points) : "—", icon: Crown, sub: bestDay ? fmtDate(bestDay.row.date) : "No data" },
            { label: "Applicants / sign-up", value: applicantsPerSignup.toFixed(2), icon: Users, sub: "Funnel efficiency" },
            { label: "Approvals / applicant", value: approvalsPerApplicant.toFixed(2), icon: Award, sub: "Close rate" },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-amber-400/30 hover:bg-white/[0.06]">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{k.label}</p>
                <k.icon className="h-4 w-4 text-amber-300" />
              </div>
              <p className="mt-2 text-2xl font-black tracking-tight text-white">{k.value}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">{k.sub}</p>
            </div>
          ))}
        </section>

        {/* DASHBOARD */}
        <section id="dashboard" className="fade-up fade-up-2 mt-10 scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-400/15 text-amber-300"><LayoutDashboard className="h-5 w-5" /></span>
              Dashboard
            </h2>
            <div className="flex rounded-xl border border-white/10 bg-white/5 p-1 text-xs font-bold">
              {(["points", "volume"] as const).map((m) => (
                <button key={m} onClick={() => setChartMode(m)}
                  className={`rounded-lg px-3.5 py-1.5 transition ${chartMode === m ? "bg-amber-400 text-[#1a1200]" : "text-slate-300 hover:text-white"}`}>
                  {m === "points" ? "Points trend" : "Volume"}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
            {/* Chart */}
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-white">{chartMode === "points" ? "Points per day" : "Daily volume"}</p>
                  <p className="text-xs text-slate-500">{chartMode === "points" ? "Daily points with the average line" : "Sign-ups vs applicants vs approvals"}</p>
                </div>
                {momentum && (
                  <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${momentum.diff >= 0 ? "bg-emerald-400/10 text-emerald-300" : "bg-rose-400/10 text-rose-300"}`}>
                    {momentum.diff >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                    {Math.abs(momentum.diff).toFixed(0)}% vs prev. 7 days
                  </span>
                )}
              </div>
              <div className="mt-4 h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  {chartMode === "points" ? (
                    <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                      <defs>
                        <linearGradient id="ptsFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#f5c518" stopOpacity={0.45} />
                          <stop offset="100%" stopColor="#f5c518" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
                      <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v: number) => fmtCompact(v)} width={48} />
                      <Tooltip content={<ChartTip />} cursor={{ stroke: "rgba(245,197,24,0.4)" }} />
                      {avgPerDay > 0 && <ReferenceLine y={avgPerDay} stroke="#38bdf8" strokeDasharray="6 6" />}
                      <Area type="monotone" dataKey="points" stroke="#f5c518" strokeWidth={2.5} fill="url(#ptsFill)" dot={false} activeDot={{ r: 5, fill: "#f5c518", stroke: "#0b1020", strokeWidth: 2 }} />
                    </AreaChart>
                  ) : (
                    <BarChart data={volumeData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barGap={3}>
                      <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
                      <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                      <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} contentStyle={{ background: "#0d1326", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, fontSize: 12 }} />
                      <Bar dataKey="signups" name="Sign-ups" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="applicants" name="Applicants" fill="#a78bfa" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="approvals" name="Approvals" fill="#34d399" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-slate-400">
                {chartMode === "points" ? (
                  <>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" /> Daily points</span>
                    <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-sky-400" /> Average ({fmt(avgPerDay)})</span>
                  </>
                ) : (
                  <>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded bg-sky-400" /> Sign-ups</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded bg-violet-400" /> Applicants</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded bg-emerald-400" /> Approvals</span>
                  </>
                )}
              </div>
            </div>

            {/* Scoreboard */}
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="flex items-center gap-2 text-sm font-extrabold text-white"><Trophy className="h-4 w-4 text-amber-300" /> Back to Glory — Scoreboard</p>
                  <p className="text-xs text-slate-500">Team points by action</p>
                </div>
                <span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-300">{fmt(totalPoints)} pts</span>
              </div>
              <div className="mt-4 overflow-hidden rounded-2xl border border-white/10">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-white/[0.06] text-left text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="px-3.5 py-2.5 font-bold">Action</th>
                      <th className="px-3.5 py-2.5 text-right font-bold">Pts each</th>
                      <th className="px-3.5 py-2.5 text-right font-bold">Count</th>
                      <th className="px-3.5 py-2.5 text-right font-bold">Earned</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scoreboard.map((s) => (
                      <tr key={s.key} className="border-t border-white/5 transition hover:bg-white/[0.03]">
                        <td className="px-3.5 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `${s.color}1f`, color: s.color }}>
                              <s.icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-bold text-white">{s.label}</p>
                              <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                                <div className="h-full rounded-full" style={{ width: `${Math.min(100, s.share)}%`, background: s.color }} />
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-right text-slate-300">{s.pts}</td>
                        <td className="px-3.5 py-3 text-right font-bold text-white">{fmt(s.count)}</td>
                        <td className="px-3.5 py-3 text-right font-extrabold text-amber-300">{fmt(s.earned)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-amber-400/20 bg-amber-400/[0.06]">
                      <td className="px-3.5 py-3 font-extrabold text-white">Total</td>
                      <td className="px-3.5 py-3 text-right text-slate-400">—</td>
                      <td className="px-3.5 py-3 text-right font-bold text-white">{fmt(Object.values(totals).reduce((a, b) => a + b, 0))}</td>
                      <td className="px-3.5 py-3 text-right font-black text-amber-300">{fmt(totalPoints)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {topAction && (
                <p className="mt-3 flex items-start gap-2 rounded-xl bg-white/5 p-3 text-xs leading-relaxed text-slate-400">
                  <Zap className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span><b className="text-slate-200">{topAction.label}s</b> drive <b className="text-amber-300">{topAction.share.toFixed(0)}%</b> of all points ({fmt(topAction.earned)} pts).</span>
                </p>
              )}
            </div>
          </div>

          {/* Funnel + Insights */}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 sm:p-6">
              <p className="flex items-center gap-2 text-sm font-extrabold text-white"><Activity className="h-4 w-4 text-emerald-300" /> Funnel: sign-up → applicant → approval</p>
              <div className="mt-5 space-y-3">
                {[
                  { label: "Sign-ups", value: totals.signups, color: "#38bdf8", pct: 100 },
                  { label: "Applicants", value: totals.applicants, color: "#a78bfa", pct: totals.signups ? (totals.applicants / totals.signups) * 100 : 0 },
                  { label: "Approvals", value: totals.approvals, color: "#34d399", pct: totals.signups ? (totals.approvals / totals.signups) * 100 : 0 },
                ].map((f, i, arr) => (
                  <div key={f.label}>
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-300">{f.label}</span>
                      <span className="text-slate-400"><b className="text-white">{fmt(f.value)}</b> · {f.pct.toFixed(0)}% of sign-ups</span>
                    </div>
                    <div className="mt-1.5 h-9 overflow-hidden rounded-xl bg-white/5">
                      <div className="flex h-full items-center rounded-xl px-3 text-xs font-extrabold text-[#0b1020] transition-all duration-700"
                        style={{ width: `${Math.max(8, f.pct)}%`, background: `linear-gradient(90deg, ${f.color}, ${f.color}cc)` }}>
                        {f.pct.toFixed(0)}%
                      </div>
                    </div>
                    {i < arr.length - 1 && (
                      <p className="mt-1.5 text-right text-[11px] text-slate-500">
                        {i === 0 ? `→ ${(applicantsPerSignup * 100).toFixed(0)}% convert to applicants` : `→ ${(approvalsPerApplicant * 100).toFixed(0)}% of applicants approved`}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-white/5 p-3"><p className="text-lg font-black text-white">{fmt(totals.classShouts)}</p><p className="text-[11px] text-slate-500">Class shouts</p></div>
                <div className="rounded-xl bg-white/5 p-3"><p className="text-lg font-black text-white">{fmt(totals.opens)}</p><p className="text-[11px] text-slate-500">OPENs held</p></div>
                <div className="rounded-xl bg-white/5 p-3"><p className="text-lg font-black text-white">{fmtCompact(totalPoints)}</p><p className="text-[11px] text-slate-500">Total points</p></div>
              </div>
            </div>

            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 sm:p-6">
              <p className="flex items-center gap-2 text-sm font-extrabold text-white"><Lightbulb className="h-4 w-4 text-amber-300" /> Coach insights</p>
              <div className="mt-4 space-y-3">
                <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300"><TrendingUp className="h-4 w-4" /></span>
                  <div>
                    <p className="text-sm font-bold text-white">Momentum {momentum ? (momentum.diff >= 0 ? "is climbing" : "needs a push") : ""}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                      {momentum ? `Last 7 days average ${fmt(momentum.lastAvg)} pts/day vs ${fmt(momentum.prevAvg)} before (${momentum.diff >= 0 ? "+" : ""}${momentum.diff.toFixed(0)}%).` : "Log more days to unlock momentum."}
                    </p>
                  </div>
                </div>
                <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-400/15 text-amber-300"><Target className="h-4 w-4" /></span>
                  <div>
                    <p className="text-sm font-bold text-white">Pace to goal</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                      {pace ? `${fmt(remaining)} pts left. At ${fmt(avgPerDay)} pts/day you finish around ${fmtDate(pace.finish)} (~${Math.ceil(pace.daysNeeded)} more days).` : "—"}
                    </p>
                  </div>
                </div>
                <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-400/15 text-violet-300"><Crown className="h-4 w-4" /></span>
                  <div>
                    <p className="text-sm font-bold text-white">Best day: {bestDay ? fmtDate(bestDay.row.date) : "—"}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                      {bestDay ? `${fmt(bestDay.points)} pts — ${bestDay.row.signups} sign-ups, ${bestDay.row.applicants} applicants, ${bestDay.row.approvals} approvals, ${bestDay.row.classShouts} shouts, ${bestDay.row.opens} OPENs.` : "—"}
                    </p>
                  </div>
                </div>
                <div className="flex gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-400 text-[#1a1200]"><Sparkles className="h-4 w-4" /></span>
                  <div>
                    <p className="text-sm font-bold text-white">Next best move</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                      {approvalsPerApplicant < 0.5
                        ? "Approvals lag applicants — run an OPEN review session to convert the backlog (approval = 5 pts)."
                        : applicantsPerSignup < 0.6
                          ? "Applications lag sign-ups — add a class shout with a clear apply CTA today (class shout = 3 pts)."
                          : "Funnel is healthy. Keep the streak alive with one more class shout + OPEN today."}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* PLAYERS */}
        <section id="players" className="fade-up fade-up-3 mt-10 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-400/15 text-violet-300"><Medal className="h-5 w-5" /></span>
                Players leaderboard
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Every player&apos;s points, live. Tap <b className="text-slate-200">+</b> / <b className="text-slate-200">−</b> to log actions.
                <span className="ml-2 text-amber-300">{fmt(playerPoints)} pts across {people.length} players</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or class"
                  className="w-52 rounded-xl border border-white/10 bg-white/5 py-2 pl-9 pr-3 text-xs text-slate-100 outline-none placeholder:text-slate-500 focus:border-amber-400/50" />
              </div>
              <button onClick={() => setPersonOpen(true)} className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-400 to-violet-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-lg shadow-violet-500/20 transition hover:brightness-110">
                <UserPlus className="h-4 w-4" /> Add player
              </button>
            </div>
          </div>

          {/* Podium */}
          {podium.length > 0 && (
            <div className="mt-6 grid items-end gap-4 md:grid-cols-3">
              {[1, 0, 2].map((i) => {
                const p = podium[i];
                if (!p) return <div key={`empty-${i}`} className="hidden md:block" />;
                const rank = i + 1;
                const pts = pointsOf(p);
                const style =
                  rank === 1 ? "border-amber-400/40 bg-gradient-to-b from-amber-400/20 via-amber-400/[0.04] to-white/[0.02] md:-mt-6 shadow-2xl shadow-amber-500/10"
                    : rank === 2 ? "border-slate-300/20 bg-gradient-to-b from-slate-300/10 to-white/[0.02]"
                      : "border-orange-400/20 bg-gradient-to-b from-orange-400/10 to-white/[0.02]";
                const medalColor = rank === 1 ? "text-amber-300" : rank === 2 ? "text-slate-300" : "text-orange-400";
                return (
                  <div key={p.id} className={`relative overflow-hidden rounded-3xl border p-6 text-center transition hover:-translate-y-1 ${style}`}>
                    <div className="absolute right-4 top-4 flex items-center gap-1 text-xs font-black">
                      <Medal className={`h-4 w-4 ${medalColor}`} />
                      <span className={medalColor}>#{rank}</span>
                    </div>
                    <div className="mx-auto flex justify-center">
                      <Avatar name={p.name} size="lg" />
                    </div>
                    <p className="mt-4 text-lg font-extrabold text-white">{p.name}</p>
                    <p className="text-xs text-slate-400">{p.team || "No team"}</p>
                    <p className={`mt-4 text-4xl font-black tracking-tight ${rank === 1 ? "gold-text" : "text-white"}`}>{fmt(pts)}</p>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">points</p>
                    <div className="mt-4"><StackBar counts={p} /></div>
                    <div className="mt-4 grid grid-cols-3 gap-2 text-[11px]">
                      <div className="rounded-lg bg-white/5 py-2"><b className="block text-sm text-white">{p.approvals}</b>approvals</div>
                      <div className="rounded-lg bg-white/5 py-2"><b className="block text-sm text-white">{p.applicants}</b>applicants</div>
                      <div className="rounded-lg bg-white/5 py-2"><b className="block text-sm text-white">{p.opens}</b>OPENs</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Table */}
          <div className="sheet-scroll mt-6 overflow-x-auto rounded-3xl border border-white/10 bg-[#0a0f1f]">
            <table className="w-full min-w-[1040px] text-sm">
              <thead>
                <tr className="bg-[#111830] text-left text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="w-16 px-4 py-3.5 text-center font-bold">Rank</th>
                  <th className="px-3 py-3.5 font-bold">Player</th>
                  {ACTIONS.map((a) => (
                    <th key={a.key} className="px-2 py-3.5 text-center font-bold">
                      <span className="block" style={{ color: a.color }}>{a.label}</span>
                      <span className="block text-[9px] normal-case tracking-normal text-slate-500">{ACTION_POINTS[a.key]} pt{ACTION_POINTS[a.key] > 1 ? "s" : ""} each</span>
                    </th>
                  ))}
                  <th className="min-w-[190px] px-4 py-3.5 text-right font-bold text-amber-300">Points</th>
                  <th className="w-12 px-2 py-3.5" />
                </tr>
              </thead>
              <tbody>
                {filteredPeople.map((p) => {
                  const rank = ranked.findIndex((x) => x.id === p.id) + 1;
                  const pts = pointsOf(p);
                  return (
                    <tr key={p.id} className="group border-t border-white/5 transition hover:bg-white/[0.03]">
                      <td className="px-4 py-3 text-center"><RankBadge rank={rank} /></td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={p.name} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-bold text-white">{p.name}</p>
                            <p className="text-[11px] text-slate-500">{p.team || "No team"}</p>
                          </div>
                        </div>
                      </td>
                      {ACTIONS.map((a) => (
                        <td key={a.key} className="px-2 py-3 text-center">
                          <CountStepper value={p[a.key]} color={a.color}
                            onMinus={() => bump(p.id, a.key, -1)} onPlus={() => bump(p.id, a.key, 1)} />
                        </td>
                      ))}
                      <td className="px-4 py-3">
                        <div className="flex items-baseline justify-end gap-2">
                          <span className="text-lg font-black text-amber-300">{fmt(pts)}</span>
                          <span className="text-[10px] font-bold uppercase text-slate-500">pts</span>
                        </div>
                        <div className="mt-1.5"><StackBar counts={p} /></div>
                      </td>
                      <td className="px-2 py-3 text-center">
                        <button onClick={() => removePerson(p.id)} title="Remove player"
                          className="rounded-lg p-1.5 text-slate-500 opacity-0 transition hover:bg-rose-400/10 hover:text-rose-300 group-hover:opacity-100">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredPeople.length === 0 && (
                  <tr><td colSpan={9} className="px-4 py-12 text-center text-sm text-slate-500">No players yet — click “Add player” to start the board.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* DAILY LOG */}
        <section id="sheet" className="fade-up fade-up-3 mt-10 scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300"><Table2 className="h-5 w-5" /></span>
              Daily log — your sheet
            </h2>
            <div className="flex items-center gap-2">
              <span className="hidden text-xs text-slate-500 sm:inline">Click any cell to edit · saves on blur</span>
              <button onClick={addDay} className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3.5 py-2 text-xs font-extrabold text-[#1a1200] shadow-lg shadow-amber-500/25 transition hover:brightness-110">
                <Plus className="h-4 w-4" strokeWidth={3} /> Add row
              </button>
            </div>
          </div>

          <div className="sheet-scroll mt-4 overflow-x-auto rounded-3xl border border-white/10 bg-[#0a0f1f]">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#111830] text-left text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3.5 font-bold">Date</th>
                  {ACTIONS.map((a) => (
                    <th key={a.key} className="px-3 py-3.5 text-center font-bold">
                      {a.label === "Class Shout" ? "Class Shouts" : a.label === "OPEN" ? "OPENs" : a.label === "Sign-up" ? "Sign-ups" : a.label + "s"}
                      <span className="block text-[9px] normal-case tracking-normal text-slate-500">{ACTION_POINTS[a.key]} pt{ACTION_POINTS[a.key] > 1 ? "s" : ""}</span>
                    </th>
                  ))}
                  <th className="px-4 py-3.5 text-right font-bold text-amber-300">Points</th>
                  <th className="px-4 py-3.5 font-bold">Notes</th>
                  <th className="w-12 px-2 py-3.5" />
                </tr>
              </thead>
              <tbody>
                {days.map((d) => {
                  const pts = pointsOf(d);
                  const isBest = bestDay?.row.id === d.id;
                  const isToday = d.date === todayISO();
                  return (
                    <tr key={d.id} className={`group border-t border-white/5 transition hover:bg-white/[0.03] ${isBest ? "bg-amber-400/[0.05]" : ""}`}>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          <input type="date" value={d.date} onChange={(e) => updateLocal(d.id, "date", e.target.value)} onBlur={() => persist(d)}
                            className="w-[138px] rounded-lg bg-transparent px-2 py-1.5 text-xs font-semibold text-slate-200 outline-none transition focus:bg-white/10 focus:ring-1 focus:ring-amber-400/50" />
                          {isBest && <span className="flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase text-[#1a1200]"><Crown className="h-3 w-3" /> Best</span>}
                          {isToday && <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">Today</span>}
                        </div>
                      </td>
                      {ACTION_KEYS.map((f) => (
                        <td key={f} className="px-2 py-2 text-center">
                          <input type="number" min={0} value={d[f]}
                            onChange={(e) => updateLocal(d.id, f, Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                            onBlur={() => persist(d)}
                            className="w-16 rounded-lg bg-transparent px-2 py-1.5 text-center text-sm font-semibold text-slate-100 outline-none transition focus:bg-white/10 focus:ring-1 focus:ring-amber-400/50" />
                        </td>
                      ))}
                      <td className="px-4 py-2 text-right">
                        <span className="inline-block min-w-[76px] rounded-lg bg-amber-400/10 px-2.5 py-1.5 text-right text-sm font-black text-amber-300">{fmt(pts)}</span>
                      </td>
                      <td className="px-4 py-2">
                        <input value={d.notes} placeholder="Add a note…"
                          onChange={(e) => updateLocal(d.id, "notes", e.target.value)} onBlur={() => persist(d)}
                          className="w-full min-w-[180px] rounded-lg bg-transparent px-2 py-1.5 text-xs text-slate-300 outline-none transition placeholder:text-slate-600 focus:bg-white/10 focus:ring-1 focus:ring-amber-400/50" />
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button onClick={() => removeDay(d.id)} title="Delete row"
                          className="rounded-lg p-1.5 text-slate-500 opacity-0 transition hover:bg-rose-400/10 hover:text-rose-300 group-hover:opacity-100">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {days.length === 0 && (
                  <tr><td colSpan={9} className="px-4 py-12 text-center text-sm text-slate-500">No rows yet — click “Add row” to start logging.</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-amber-400/30 bg-[#111830] font-bold">
                  <td className="px-4 py-3.5 text-xs uppercase tracking-widest text-slate-400">Total</td>
                  {ACTION_KEYS.map((k) => (
                    <td key={k} className="px-3 py-3.5 text-center text-white">{fmt(totals[k])}</td>
                  ))}
                  <td className="px-4 py-3.5 text-right text-base font-black text-amber-300">{fmt(totalPoints)}</td>
                  <td className="px-4 py-3.5 text-xs font-semibold text-slate-400">{daysLogged} days · avg {fmt(avgPerDay)}/day</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <CircleCheck className="h-4 w-4 text-emerald-400" />
            Points formula: Sign-up ×1 + Applicant ×5 + Approval ×5 + Class Shout ×3 + OPEN ×3. Everything recalculates live.
            {savingId && <span className="text-amber-300">Saving…</span>}
          </p>
        </section>

        <footer className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row">
          <p className="flex items-center gap-2"><Trophy className="h-4 w-4 text-amber-400" /> Back to Glory — Hackathon Command Center</p>
          <p>Goal {fmt(goal)} pts · {progress.toFixed(1)}% there · Keep the streak alive 🔥</p>
        </footer>
      </main>

      {/* Goal modal */}
      {goalOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setGoalOpen(false)}>
          <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0d1326] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold"><Target className="h-5 w-5 text-amber-300" /> Set points goal</h3>
              <button onClick={() => setGoalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">How many points should the team earn to win? Progress, pace and the ring update instantly.</p>
            <label className="mt-4 block text-xs font-bold uppercase tracking-widest text-slate-400">Goal (points)</label>
            <input type="number" min={1} value={goalDraft} onChange={(e) => setGoalDraft(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-lg font-extrabold text-white outline-none focus:border-amber-400/60 focus:ring-2 focus:ring-amber-400/20" />
            <div className="mt-3 flex flex-wrap gap-2">
              {[1000, 2500, 5000, 10000].map((g) => (
                <button key={g} onClick={() => setGoalDraft(String(g))} className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-300 transition hover:border-amber-400/40 hover:text-amber-300">
                  {fmt(g)}
                </button>
              ))}
            </div>
            <button onClick={saveGoal} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 py-3 text-sm font-extrabold text-[#1a1200] transition hover:brightness-110">
              <Check className="h-4 w-4" strokeWidth={3} /> Save goal
            </button>
          </div>
        </div>
      )}

      {/* Add player modal */}
      {personOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setPersonOpen(false)}>
          <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0d1326] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold"><UserPlus className="h-5 w-5 text-violet-300" /> Add player</h3>
              <button onClick={() => setPersonOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
            <label className="mt-4 block text-xs font-bold uppercase tracking-widest text-slate-400">Name</label>
            <input autoFocus value={personDraft.name} onChange={(e) => setPersonDraft({ ...personDraft, name: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && addPerson()} placeholder="e.g. Jordan Lee"
              className="mt-1.5 w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm font-semibold text-white outline-none placeholder:text-slate-600 focus:border-violet-400/60 focus:ring-2 focus:ring-violet-400/20" />
            <label className="mt-4 block text-xs font-bold uppercase tracking-widest text-slate-400">Team / class</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {["Class A", "Class B", "Class C", "Class D"].map((t) => (
                <button key={t} onClick={() => setPersonDraft({ ...personDraft, team: t })}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${personDraft.team === t ? "border-violet-400/60 bg-violet-400/15 text-violet-200" : "border-white/10 bg-white/5 text-slate-300 hover:text-white"}`}>
                  {t}
                </button>
              ))}
            </div>
            <button onClick={addPerson} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-400 to-violet-500 py-3 text-sm font-extrabold text-white transition hover:brightness-110">
              <Check className="h-4 w-4" strokeWidth={3} /> Add to leaderboard
            </button>
          </div>
        </div>
      )}

      {/* toast */}
      {(toast || savingId) && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-emerald-400/30 bg-[#0d1326]/95 px-4 py-2.5 text-xs font-bold text-emerald-300 shadow-2xl backdrop-blur">
          {toast || "Saving…"}
        </div>
      )}
    </div>
  );
}
