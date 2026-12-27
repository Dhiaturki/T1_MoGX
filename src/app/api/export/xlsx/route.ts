import ExcelJS from "exceljs";
import { db } from "@/db";
import { hackathonDays, people, appSettings } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { ACTION_POINTS, pointsOf, type Counts, type ActionKey } from "@/lib/points";

export const dynamic = "force-dynamic";

// Palette (matches the web app)
const C = {
  navy: "FF0B1020",
  card: "FF131B33",
  gold: "FFF5C518",
  goldDark: "FFB45309",
  goldSoft: "FFFFF6D1",
  ink: "FF0F172A",
  muted: "FF64748B",
  label: "FF94A3B8",
  line: "FFE2E8F0",
  zebra: "FFF8FAFC",
  white: "FFFFFFFF",
};

const LAST = 500; // formulas look at rows 2..500 so new rows are picked up automatically
const DAY_COL: Record<ActionKey, string> = { signups: "B", applicants: "C", approvals: "D", classShouts: "E", opens: "F" };
const PERSON_COL: Record<ActionKey, string> = { signups: "D", applicants: "E", approvals: "F", classShouts: "G", opens: "H" };
const ACTION_ORDER: ActionKey[] = ["signups", "applicants", "approvals", "classShouts", "opens"];
const ACTION_LABEL: Record<ActionKey, string> = {
  signups: "Sign-up",
  applicants: "Applicant",
  approvals: "Approval",
  classShouts: "Class Shout",
  opens: "OPEN",
};

function styleHeader(cell: ExcelJS.Cell) {
  cell.font = { name: "Calibri", bold: true, size: 11, color: { argb: C.gold } };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.navy } };
  cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  cell.border = { bottom: { style: "medium", color: { argb: C.gold } } };
}

function styleBody(cell: ExcelJS.Cell, zebra: boolean, horizontal: "left" | "center" | "right" = "center") {
  cell.font = { name: "Calibri", size: 11, color: { argb: C.ink } };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra ? C.zebra : C.white } };
  cell.alignment = { vertical: "middle", horizontal };
  cell.border = { bottom: { style: "thin", color: { argb: C.line } } };
}

function toExcelDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export async function GET() {
  await ensureSeeded();

  const [days, ppl, settingsRows] = await Promise.all([
    db.select().from(hackathonDays).orderBy(asc(hackathonDays.date)),
    db.select().from(people),
    db.select().from(appSettings).where(eq(appSettings.id, 1)),
  ]);
  const goal = settingsRows[0]?.goalPoints ?? 2500;

  const totals: Counts = { signups: 0, applicants: 0, approvals: 0, classShouts: 0, opens: 0 };
  for (const d of days) for (const k of ACTION_ORDER) totals[k] += d[k];
  const totalPoints = pointsOf(totals);
  const dayPts = days.map((d) => pointsOf(d));
  const avg = days.length ? totalPoints / days.length : 0;
  const best = dayPts.length ? Math.max(...dayPts) : 0;
  const aps = totals.signups ? totals.applicants / totals.signups : 0;
  const apa = totals.applicants ? totals.approvals / totals.applicants : 0;
  const progress = goal ? totalPoints / goal : 0;

  const rankedPeople = [...ppl].sort((a, b) => pointsOf(b) - pointsOf(a) || a.name.localeCompare(b.name));
  const topPerson = rankedPeople[0];

  const wb = new ExcelJS.Workbook();
  wb.creator = "Back to Glory";
  wb.created = new Date();
  wb.title = "Back to Glory – Hackathon Tracker";

  const dash = wb.addWorksheet("Dashboard", { views: [{ showGridLines: false }] });
  const board = wb.addWorksheet("Scoreboard", { views: [{ showGridLines: false }] });
  const log = wb.addWorksheet("Daily Log", { views: [{ state: "frozen", ySplit: 1 }] });
  const pl = wb.addWorksheet("People", { views: [{ state: "frozen", ySplit: 1 }] });

  // ---------------- DAILY LOG ----------------
  log.columns = [
    { header: "Date", key: "date", width: 16 },
    { header: "Sign-ups", key: "signups", width: 12 },
    { header: "Applicants", key: "applicants", width: 13 },
    { header: "Approvals", key: "approvals", width: 13 },
    { header: "Class Shouts", key: "classShouts", width: 14 },
    { header: "OPENs", key: "opens", width: 12 },
    { header: "Points", key: "points", width: 12 },
    { header: "Notes", key: "notes", width: 58 },
  ];
  log.getRow(1).height = 26;
  log.getRow(1).eachCell((c) => styleHeader(c));

  days.forEach((d, i) => {
    const n = i + 2;
    const row = log.addRow([
      toExcelDate(d.date),
      d.signups,
      d.applicants,
      d.approvals,
      d.classShouts,
      d.opens,
      {
        formula: `B${n}*Scoreboard!$B$5+C${n}*Scoreboard!$B$6+D${n}*Scoreboard!$B$7+E${n}*Scoreboard!$B$8+F${n}*Scoreboard!$B$9`,
        result: dayPts[i],
      },
      d.notes,
    ]);
    row.height = 22;
    const zebra = i % 2 === 1;
    row.eachCell((cell, col) => {
      styleBody(cell, zebra, col === 8 ? "left" : "center");
    });
    row.getCell(1).numFmt = "dd mmm yyyy";
    row.getCell(1).alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    row.getCell(7).numFmt = "#,##0";
    row.getCell(7).font = { name: "Calibri", bold: true, color: { argb: C.goldDark } };
  });
  log.views = [{ state: "frozen", ySplit: 1 }];

  // ---------------- SCOREBOARD ----------------
  board.getColumn(1).width = 30;
  board.getColumn(2).width = 16;
  board.getColumn(3).width = 16;
  board.getColumn(4).width = 20;

  board.mergeCells("A1:D1");
  board.getCell("A1").value = "Back to Glory – Scoreboard";
  board.getCell("A1").font = { name: "Calibri", bold: true, size: 18, color: { argb: C.gold } };
  board.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.navy } };
  board.getCell("A1").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  board.getRow(1).height = 40;

  board.mergeCells("A2:D2");
  board.getCell("A2").value = "Points system · yellow cells are editable rules — every total recalculates";
  board.getCell("A2").font = { name: "Calibri", italic: true, size: 10, color: { argb: C.muted } };
  board.getCell("A2").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  board.getRow(2).height = 22;

  const headerRow = board.getRow(4);
  headerRow.values = ["Action", "Pts each", "Count", "Points earned"];
  headerRow.height = 24;
  headerRow.eachCell((c) => styleHeader(c));

  ACTION_ORDER.forEach((k, i) => {
    const r = 5 + i;
    const row = board.getRow(r);
    row.values = [
      ACTION_LABEL[k],
      ACTION_POINTS[k],
      { formula: `SUM('Daily Log'!${DAY_COL[k]}2:${DAY_COL[k]}${LAST})`, result: totals[k] },
      { formula: `B${r}*C${r}`, result: totals[k] * ACTION_POINTS[k] },
    ];
    row.height = 22;
    row.eachCell((cell, col) => {
      styleBody(cell, i % 2 === 1, col === 1 ? "left" : "center");
    });
    const rule = row.getCell(2);
    rule.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.goldSoft } };
    rule.font = { name: "Calibri", bold: true, color: { argb: C.ink } };
    row.getCell(3).numFmt = "#,##0";
    row.getCell(4).numFmt = "#,##0";
    row.getCell(4).font = { name: "Calibri", bold: true, color: { argb: C.goldDark } };
    row.getCell(1).alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  });

  const totalRow = board.getRow(10);
  totalRow.values = ["Total", "", "", { formula: "SUM(D5:D9)", result: totalPoints }];
  totalRow.height = 26;
  totalRow.eachCell((cell, col) => {
    cell.font = { name: "Calibri", bold: true, size: 12, color: { argb: C.white } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.navy } };
    cell.alignment = { vertical: "middle", horizontal: col === 1 ? "left" : "center", indent: col === 1 ? 1 : 0 };
  });
  totalRow.getCell(4).numFmt = "#,##0";
  totalRow.getCell(4).font = { name: "Calibri", bold: true, size: 13, color: { argb: C.gold } };

  const metrics: Array<[string, number | { formula: string; result: number }, string]> = [
    ["Goal (points)", goal, "#,##0"],
    ["Progress to goal", { formula: "IFERROR(D10/B12,0)", result: progress }, "0.0%"],
    ["Days logged", { formula: `COUNT('Daily Log'!A2:A${LAST})`, result: days.length }, "0"],
    ["Avg points / day", { formula: "IFERROR(D10/B14,0)", result: avg }, "#,##0.0"],
    ["Best day (points)", { formula: `MAX('Daily Log'!G2:G${LAST})`, result: best }, "#,##0"],
    ["Applicants per sign-up", { formula: "IFERROR(C6/C5,0)", result: aps }, "0.00"],
    ["Approvals per applicant", { formula: "IFERROR(C7/C6,0)", result: apa }, "0.00"],
  ];
  metrics.forEach(([label, value, fmtStr], i) => {
    const r = 12 + i;
    const row = board.getRow(r);
    row.values = [label, value as ExcelJS.CellValue];
    row.height = 22;
    styleBody(row.getCell(1), i % 2 === 1, "left");
    row.getCell(1).alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    styleBody(row.getCell(2), i % 2 === 1, "center");
    row.getCell(2).numFmt = fmtStr;
    row.getCell(2).font = { name: "Calibri", bold: true, color: { argb: C.ink } };
    if (i === 0) row.getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.goldSoft } };
  });

  // ---------------- PEOPLE ----------------
  pl.columns = [
    { header: "Rank", key: "rank", width: 9 },
    { header: "Name", key: "name", width: 24 },
    { header: "Team", key: "team", width: 14 },
    { header: "Sign-ups", key: "signups", width: 12 },
    { header: "Applicants", key: "applicants", width: 13 },
    { header: "Approvals", key: "approvals", width: 13 },
    { header: "Class Shouts", key: "classShouts", width: 14 },
    { header: "OPENs", key: "opens", width: 12 },
    { header: "Points", key: "points", width: 13 },
    { header: "Share of team", key: "share", width: 15 },
  ];
  pl.getRow(1).height = 26;
  pl.getRow(1).eachCell((c) => styleHeader(c));

  rankedPeople.forEach((p, i) => {
    const n = i + 2;
    const pts = pointsOf(p);
    const row = pl.addRow([
      { formula: `RANK(I${n},$I$2:$I$${LAST})`, result: i + 1 },
      p.name,
      p.team,
      p.signups,
      p.applicants,
      p.approvals,
      p.classShouts,
      p.opens,
      {
        formula: `D${n}*Scoreboard!$B$5+E${n}*Scoreboard!$B$6+F${n}*Scoreboard!$B$7+G${n}*Scoreboard!$B$8+H${n}*Scoreboard!$B$9`,
        result: pts,
      },
      { formula: `IFERROR(I${n}/Scoreboard!$D$10,0)`, result: totalPoints ? pts / totalPoints : 0 },
    ]);
    row.height = 22;
    row.eachCell((cell, col) => styleBody(cell, i % 2 === 1, col === 2 ? "left" : "center"));
    row.getCell(2).alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    row.getCell(9).numFmt = "#,##0";
    row.getCell(9).font = { name: "Calibri", bold: true, color: { argb: C.goldDark } };
    row.getCell(10).numFmt = "0.0%";
  });
  pl.views = [{ state: "frozen", ySplit: 1 }];

  // ---------------- DASHBOARD ----------------
  dash.getColumn(1).width = 3;
  for (let c = 2; c <= 7; c++) dash.getColumn(c).width = 21;
  dash.getColumn(8).width = 3;

  // full navy background
  for (let r = 1; r <= 26; r++) {
    for (let c = 1; c <= 8; c++) {
      dash.getCell(r, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.navy } };
    }
  }

  dash.mergeCells("B1:G1");
  dash.getCell("B1").value = "BACK TO GLORY";
  dash.getCell("B1").font = { name: "Calibri", bold: true, size: 24, color: { argb: C.gold } };
  dash.getCell("B1").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  dash.getRow(1).height = 44;

  dash.mergeCells("B2:G2");
  dash.getCell("B2").value = "Hackathon Command Center · live dashboard";
  dash.getCell("B2").font = { name: "Calibri", size: 11, color: { argb: C.label } };
  dash.getCell("B2").alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  type Tile = { label: string; f: string; r: number | string; fmt: string; sub: string; subF?: { f: string; r: string } };
  const tiles: Tile[] = [
    { label: "TOTAL POINTS", f: "Scoreboard!D10", r: totalPoints, fmt: "#,##0", sub: "Points earned to date" },
    { label: "GOAL (POINTS)", f: "Scoreboard!B12", r: goal, fmt: "#,##0", sub: "Target to win" },
    { label: "PROGRESS", f: "Scoreboard!B13", r: progress, fmt: "0.0%", sub: "of goal reached" },
    { label: "DAYS LOGGED", f: "Scoreboard!B14", r: days.length, fmt: "0", sub: "Daily entries" },
    { label: "AVG POINTS / DAY", f: "Scoreboard!B15", r: avg, fmt: "#,##0", sub: "Across all days" },
    { label: "BEST DAY (POINTS)", f: "Scoreboard!B16", r: best, fmt: "#,##0", sub: "Highest single day" },
    { label: "APPLICANTS / SIGN-UP", f: "Scoreboard!B17", r: aps, fmt: "0.00", sub: "Funnel efficiency" },
    { label: "APPROVALS / APPLICANT", f: "Scoreboard!B18", r: apa, fmt: "0.00", sub: "Close rate" },
    {
      label: "TOP PLAYER",
      f: `IFERROR(INDEX(People!B2:B${LAST},MATCH(MAX(People!I2:I${LAST}),People!I2:I${LAST},0)),"—")`,
      r: topPerson ? topPerson.name : "—",
      fmt: "@",
      sub: topPerson ? `${pointsOf(topPerson)} points` : "No players yet",
      subF: {
        f: `MAX(People!I2:I${LAST})&" points"`,
        r: topPerson ? `${pointsOf(topPerson)} points` : "No players yet",
      },
    },
  ];

  tiles.forEach((t, idx) => {
    const block = Math.floor(idx / 3);
    const col = idx % 3;
    const r0 = 4 + block * 4;
    const c1 = 2 + col * 2;
    const c2 = c1 + 1;
    for (let r = r0; r <= r0 + 2; r++) {
      for (let c = c1; c <= c2; c++) {
        dash.getCell(r, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.card } };
      }
    }
    const L = (r: number) => `${String.fromCharCode(64 + c1)}${r}`;
    const R = (r: number) => `${String.fromCharCode(64 + c2)}${r}`;
    dash.mergeCells(`${L(r0)}:${R(r0)}`);
    dash.mergeCells(`${L(r0 + 1)}:${R(r0 + 1)}`);
    dash.mergeCells(`${L(r0 + 2)}:${R(r0 + 2)}`);

    const labelCell = dash.getCell(L(r0));
    labelCell.value = t.label;
    labelCell.font = { name: "Calibri", bold: true, size: 9, color: { argb: C.label } };
    labelCell.alignment = { vertical: "bottom", horizontal: "left", indent: 1 };

    const valueCell = dash.getCell(L(r0 + 1));
    valueCell.value = { formula: t.f, result: t.r } as ExcelJS.CellValue;
    valueCell.numFmt = t.fmt;
    const isGold = idx === 0 || idx === 8;
    valueCell.font = { name: "Calibri", bold: true, size: t.label === "TOP PLAYER" ? 16 : 22, color: { argb: isGold ? C.gold : C.white } };
    valueCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    const subCell = dash.getCell(L(r0 + 2));
    subCell.value = t.subF ? ({ formula: t.subF.f, result: t.subF.r } as ExcelJS.CellValue) : t.sub;
    subCell.font = { name: "Calibri", size: 9, color: { argb: C.muted } };
    subCell.alignment = { vertical: "top", horizontal: "left", indent: 1 };

    dash.getRow(r0).height = 22;
    dash.getRow(r0 + 1).height = 34;
    dash.getRow(r0 + 2).height = 20;
  });

  // Points system summary table
  dash.mergeCells("B17:G17");
  dash.getCell("B17").value = "POINTS SYSTEM";
  dash.getCell("B17").font = { name: "Calibri", bold: true, size: 12, color: { argb: C.gold } };
  dash.getCell("B17").alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  dash.getRow(17).height = 28;

  const dHeaders = ["Action", "Pts each", "Count", "Points earned", "Share of total"];
  dHeaders.forEach((h, i) => {
    const cell = dash.getCell(18, 2 + i);
    cell.value = h;
    cell.font = { name: "Calibri", bold: true, size: 10, color: { argb: C.gold } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.card } };
    cell.alignment = { vertical: "middle", horizontal: i === 0 ? "left" : "center", indent: i === 0 ? 1 : 0 };
    cell.border = { bottom: { style: "medium", color: { argb: C.gold } } };
  });
  dash.getRow(18).height = 24;

  ACTION_ORDER.forEach((k, i) => {
    const r = 19 + i;
    const sr = 5 + i;
    const values: ExcelJS.CellValue[] = [
      { formula: `Scoreboard!A${sr}`, result: ACTION_LABEL[k] },
      { formula: `Scoreboard!B${sr}`, result: ACTION_POINTS[k] },
      { formula: `Scoreboard!C${sr}`, result: totals[k] },
      { formula: `Scoreboard!D${sr}`, result: totals[k] * ACTION_POINTS[k] },
      { formula: `IFERROR(E${r}/Scoreboard!$D$10,0)`, result: totalPoints ? (totals[k] * ACTION_POINTS[k]) / totalPoints : 0 },
    ];
    values.forEach((v, j) => {
      const cell = dash.getCell(r, 2 + j);
      cell.value = v;
      cell.font = { name: "Calibri", size: 11, color: { argb: C.white }, bold: j === 3 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: i % 2 === 0 ? C.card : C.navy } };
      cell.alignment = { vertical: "middle", horizontal: j === 0 ? "left" : "center", indent: j === 0 ? 1 : 0 };
      if (j === 3) cell.numFmt = "#,##0";
      if (j === 4) cell.numFmt = "0.0%";
      if (j === 3) cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: C.gold } };
    });
    dash.getRow(r).height = 22;
  });

  const tRow = 24;
  dash.getCell(tRow, 2).value = "Total";
  dash.getCell(tRow, 2).font = { name: "Calibri", bold: true, color: { argb: C.white } };
  dash.getCell(tRow, 2).alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  dash.getCell(tRow, 5).value = { formula: "SUM(E19:E23)", result: totalPoints } as ExcelJS.CellValue;
  dash.getCell(tRow, 5).numFmt = "#,##0";
  dash.getCell(tRow, 5).font = { name: "Calibri", bold: true, size: 12, color: { argb: C.gold } };
  dash.getCell(tRow, 5).alignment = { vertical: "middle", horizontal: "center" };
  for (let c = 2; c <= 6; c++) {
    dash.getCell(tRow, c).border = { top: { style: "medium", color: { argb: C.gold } } };
    dash.getCell(tRow, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.navy } };
  }
  dash.getRow(tRow).height = 26;

  dash.getCell("B26").value = "Points: Sign-up 1 · Applicant 5 · Approval 5 · Class Shout 3 · OPEN 3";
  dash.getCell("B26").font = { name: "Calibri", italic: true, size: 9, color: { argb: C.muted } };

  // Active sheet on open = Dashboard
  wb.views = [{ x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, activeTab: 0, visibility: "visible" }];

  const buffer = await wb.xlsx.writeBuffer();
  const bytes = new Uint8Array(buffer as ArrayBuffer);

  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="Back-to-Glory-Hackathon.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
