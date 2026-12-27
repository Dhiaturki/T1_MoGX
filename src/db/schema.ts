import { pgTable, serial, integer, text, timestamp, date } from "drizzle-orm/pg-core";

// Daily team log (the main sheet)
export const hackathonDays = pgTable("hackathon_days", {
  id: serial("id").primaryKey(),
  date: date("date").notNull(),
  signups: integer("signups").notNull().default(0),
  applicants: integer("applicants").notNull().default(0),
  approvals: integer("approvals").notNull().default(0),
  classShouts: integer("class_shouts").notNull().default(0),
  opens: integer("opens").notNull().default(0),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Individual players and their action counts
export const people = pgTable("people", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  team: text("team").notNull().default(""),
  signups: integer("signups").notNull().default(0),
  applicants: integer("applicants").notNull().default(0),
  approvals: integer("approvals").notNull().default(0),
  classShouts: integer("class_shouts").notNull().default(0),
  opens: integer("opens").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const appSettings = pgTable("app_settings", {
  id: integer("id").primaryKey(),
  goalPoints: integer("goal_points").notNull().default(2500),
  hackathonName: text("hackathon_name").notNull().default("Back to Glory"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type HackathonDay = typeof hackathonDays.$inferSelect;
export type Person = typeof people.$inferSelect;
export type AppSettings = typeof appSettings.$inferSelect;
