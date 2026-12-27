import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { hackathonDays } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const num = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (body.date) patch.date = String(body.date);
  if (body.signups !== undefined) patch.signups = num(body.signups);
  if (body.applicants !== undefined) patch.applicants = num(body.applicants);
  if (body.approvals !== undefined) patch.approvals = num(body.approvals);
  if (body.classShouts !== undefined) patch.classShouts = num(body.classShouts);
  if (body.opens !== undefined) patch.opens = num(body.opens);
  if (body.notes !== undefined) patch.notes = String(body.notes);
  const [row] = await db
    .update(hackathonDays)
    .set(patch)
    .where(eq(hackathonDays.id, Number(id)))
    .returning();
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ day: row });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  await db.delete(hackathonDays).where(eq(hackathonDays.id, Number(id)));
  return NextResponse.json({ ok: true });
}
