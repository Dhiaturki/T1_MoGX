import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { people } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const COUNT_FIELDS = ["signups", "applicants", "approvals", "classShouts", "opens"] as const;

export async function PUT(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim();
  if (typeof body.team === "string") patch.team = body.team.trim();
  for (const f of COUNT_FIELDS) {
    if (body[f] !== undefined) patch[f] = Math.max(0, Math.floor(Number(body[f]) || 0));
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  const [row] = await db.update(people).set(patch).where(eq(people.id, Number(id))).returning();
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ person: row });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  await db.delete(people).where(eq(people.id, Number(id)));
  return NextResponse.json({ ok: true });
}
