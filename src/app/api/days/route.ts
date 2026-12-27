import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { hackathonDays } from "@/db/schema";
import { asc } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const rows = await db.select().from(hackathonDays).orderBy(asc(hackathonDays.date));
  return NextResponse.json({ days: rows });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const date = String(body.date || new Date().toISOString().slice(0, 10));
  const num = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  const [row] = await db
    .insert(hackathonDays)
    .values({
      date,
      signups: num(body.signups),
      applicants: num(body.applicants),
      approvals: num(body.approvals),
      classShouts: num(body.classShouts),
      opens: num(body.opens),
      notes: String(body.notes || ""),
    })
    .returning();
  return NextResponse.json({ day: row }, { status: 201 });
}
