import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const [row] = await db.select().from(appSettings).where(eq(appSettings.id, 1));
  return NextResponse.json({ settings: row });
}

export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const goalPoints = Math.max(1, Math.floor(Number(body.goalPoints) || 2500));
  const [row] = await db
    .update(appSettings)
    .set({ goalPoints, updatedAt: new Date() })
    .where(eq(appSettings.id, 1))
    .returning();
  return NextResponse.json({ settings: row });
}
