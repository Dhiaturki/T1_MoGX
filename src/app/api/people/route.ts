import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { people } from "@/db/schema";
import { asc } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const rows = await db.select().from(people).orderBy(asc(people.name));
  return NextResponse.json({ people: rows });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });
  const [row] = await db
    .insert(people)
    .values({ name, team: String(body.team || "").trim() })
    .returning();
  return NextResponse.json({ person: row }, { status: 201 });
}
