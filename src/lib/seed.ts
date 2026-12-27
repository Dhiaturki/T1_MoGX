import { db } from "@/db";
import { hackathonDays, people, appSettings } from "@/db/schema";
import { eq, count } from "drizzle-orm";
import { todayISO, addDaysISO } from "./points";

const EXAMPLE_DAYS = [
  { offset: -13, signups: 4, applicants: 2, approvals: 1, classShouts: 1, opens: 2, notes: "Kickoff — opened waitlist, first shout in #announcements" },
  { offset: -12, signups: 6, applicants: 3, approvals: 1, classShouts: 2, opens: 3, notes: "Class shout + office hours Q&A" },
  { offset: -11, signups: 5, applicants: 4, approvals: 2, classShouts: 1, opens: 4, notes: "First OPEN session — live walkthrough" },
  { offset: -10, signups: 8, applicants: 5, approvals: 2, classShouts: 3, opens: 5, notes: "Demo day teaser posted" },
  { offset: -9, signups: 7, applicants: 4, approvals: 3, classShouts: 2, opens: 6, notes: "Partner shout — 2 classes" },
  { offset: -8, signups: 10, applicants: 6, approvals: 3, classShouts: 4, opens: 7, notes: "Best signup day so far" },
  { offset: -7, signups: 9, applicants: 7, approvals: 4, classShouts: 3, opens: 8, notes: "OPEN #2 — project ideas wall" },
  { offset: -6, signups: 12, applicants: 8, approvals: 5, classShouts: 5, opens: 9, notes: "Weekend sprint — hackathon teams forming" },
  { offset: -5, signups: 11, applicants: 9, approvals: 5, classShouts: 4, opens: 10, notes: "Mentor shoutouts + pairing" },
  { offset: -4, signups: 14, applicants: 10, approvals: 6, classShouts: 6, opens: 11, notes: "Midpoint push — leaderboard shared" },
  { offset: -3, signups: 13, applicants: 11, approvals: 7, classShouts: 5, opens: 12, notes: "Approval surge after demo feedback" },
  { offset: -2, signups: 16, applicants: 12, approvals: 8, classShouts: 7, opens: 13, notes: "Class shouts in 3 new classrooms" },
  { offset: -1, signups: 15, applicants: 13, approvals: 9, classShouts: 6, opens: 14, notes: "Final OPEN — showcase prep" },
  { offset: 0, signups: 18, applicants: 14, approvals: 10, classShouts: 8, opens: 15, notes: "Final push — record day! Showcase tonight" },
];

const EXAMPLE_PEOPLE = [
  { name: "Amara Osei", team: "Class A", signups: 24, applicants: 18, approvals: 12, classShouts: 11, opens: 22 },
  { name: "Liam Chen", team: "Class B", signups: 21, applicants: 16, approvals: 10, classShouts: 9, opens: 18 },
  { name: "Sofia Rossi", team: "Class A", signups: 19, applicants: 14, approvals: 9, classShouts: 8, opens: 16 },
  { name: "Kenji Tanaka", team: "Class C", signups: 17, applicants: 12, approvals: 8, classShouts: 7, opens: 14 },
  { name: "Priya Shah", team: "Class B", signups: 16, applicants: 11, approvals: 7, classShouts: 6, opens: 12 },
  { name: "Mateo Garcia", team: "Class C", signups: 14, applicants: 10, approvals: 5, classShouts: 5, opens: 10 },
  { name: "Aisha Bello", team: "Class A", signups: 13, applicants: 9, approvals: 4, classShouts: 4, opens: 9 },
  { name: "Noah Müller", team: "Class B", signups: 10, applicants: 7, approvals: 4, classShouts: 3, opens: 7 },
  { name: "Chloe Dubois", team: "Class C", signups: 8, applicants: 6, approvals: 4, classShouts: 2, opens: 6 },
  { name: "Ravi Kumar", team: "Class A", signups: 6, applicants: 5, approvals: 3, classShouts: 2, opens: 5 },
];

export async function ensureSeeded() {
  const [dayCount] = await db.select({ value: count() }).from(hackathonDays);
  if (dayCount.value === 0) {
    const today = todayISO();
    for (const e of EXAMPLE_DAYS) {
      await db.insert(hackathonDays).values({
        date: addDaysISO(today, e.offset),
        signups: e.signups,
        applicants: e.applicants,
        approvals: e.approvals,
        classShouts: e.classShouts,
        opens: e.opens,
        notes: e.notes,
      });
    }
  }

  const [peopleCount] = await db.select({ value: count() }).from(people);
  if (peopleCount.value === 0) {
    for (const p of EXAMPLE_PEOPLE) {
      await db.insert(people).values(p);
    }
  }

  const existing = await db.select().from(appSettings).where(eq(appSettings.id, 1));
  if (existing.length === 0) {
    await db.insert(appSettings).values({ id: 1, goalPoints: 2500, hackathonName: "Back to Glory" });
  }
}
