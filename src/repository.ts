import { join } from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import type { CrushInfo, Event, Persona, UserInfo, RelationshipStats } from "./types.js";

const CRUSH_INFO_PATH = join(process.cwd(), "crush-info.json");
const STATS_DATA_PATH = join(process.cwd(), "stats-data.json");
const EVENTS_PATH = join(process.cwd(), "events.json");
const PERSONA_PATH = join(process.cwd(), "persona.json");
const USER_INFO_PATH = join(process.cwd(), "user-info.json");

export async function readCrushInfo(): Promise<CrushInfo | null> {
    if (!existsSync(CRUSH_INFO_PATH)) return null;
    const data = await readFile(CRUSH_INFO_PATH, "utf-8");
    return JSON.parse(data);
}

export async function writeCrushInfo(info: CrushInfo): Promise<void> {
    await writeFile(CRUSH_INFO_PATH, JSON.stringify(info, null, 2));
}

export async function readStatsData(): Promise<Record<string, unknown>> {
    if (!existsSync(STATS_DATA_PATH)) return {};
    const data = await readFile(STATS_DATA_PATH, "utf-8");
    return JSON.parse(data);
}

export async function readEvents(): Promise<Event[]> {
    if (!existsSync(EVENTS_PATH)) return [];
    const data = await readFile(EVENTS_PATH, "utf-8");
    return JSON.parse(data);
}

export async function writeEvents(events: Event[]): Promise<void> {
    await writeFile(EVENTS_PATH, JSON.stringify(events, null, 2));
}

export async function addEvent(event: Event): Promise<void> {
    const events = await readEvents();
    events.push(event);
    await writeEvents(events);
}

// Persona
export async function readPersona(): Promise<Persona | null> {
    if (!existsSync(PERSONA_PATH)) return null;
    const data = await readFile(PERSONA_PATH, "utf-8");
    return JSON.parse(data);
}

export async function writePersona(persona: Persona): Promise<void> {
    await writeFile(PERSONA_PATH, JSON.stringify(persona, null, 2));
}

// User Info
export async function readUserInfo(): Promise<UserInfo | null> {
    if (!existsSync(USER_INFO_PATH)) return null;
    const data = await readFile(USER_INFO_PATH, "utf-8");
    return JSON.parse(data);
}

export async function writeUserInfo(info: UserInfo): Promise<void> {
    await writeFile(USER_INFO_PATH, JSON.stringify(info, null, 2));
}

// Stats calculation from events
export async function calculateStats(): Promise<RelationshipStats> {
    const events = await readEvents();
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

    const recentEvents = events.filter(e => new Date(e.date) >= weekAgo);
    const olderEvents = events.filter(e => {
        const d = new Date(e.date);
        return d >= twoWeeksAgo && d < weekAgo;
    });

    // Calculate sentiment scores
    const calcScore = (evts: Event[]) => {
        if (evts.length === 0) return 0;
        let score = 0;
        for (const e of evts) {
            if (e.sentiment === "positive") score += 1;
            else if (e.sentiment === "negative") score -= 1;
        }
        return score / evts.length;
    };

    const recentScore = calcScore(recentEvents);
    const olderScore = calcScore(olderEvents);

    // Determine momentum
    let momentum: "rising" | "stable" | "falling" = "stable";
    if (recentScore > olderScore + 0.2) momentum = "rising";
    else if (recentScore < olderScore - 0.2) momentum = "falling";

    // Calculate base stats from all events
    const totalEvents = events.length;
    const positiveEvents = events.filter(e => e.sentiment === "positive").length;
    const milestones = events.filter(e => e.category === "milestone").length;
    const dates = events.filter(e => e.category === "date").length;
    const conflicts = events.filter(e => e.category === "conflict").length;

    // Closeness: based on total interactions and milestones
    const closeness = Math.min(100, Math.round(
        (totalEvents * 3) + (milestones * 10) + (dates * 8) - (conflicts * 5)
    ));

    // Trust: based on positive ratio and consistency
    const positiveRatio = totalEvents > 0 ? positiveEvents / totalEvents : 0;
    const trust = Math.min(100, Math.round(positiveRatio * 70 + milestones * 10));

    // Romantic Interest: based on dates, milestones, positive interactions
    const romanticInterest = Math.min(100, Math.round(
        (dates * 15) + (milestones * 10) + (positiveRatio * 30)
    ));

    // Stage estimation
    let stage = 0;
    if (totalEvents >= 1) stage = 1;
    if (totalEvents >= 5 && positiveRatio > 0.5) stage = 2;
    if (dates >= 1 || milestones >= 2) stage = 3;
    if (dates >= 3 && trust > 50) stage = 4;
    if (milestones >= 5 && romanticInterest > 70) stage = 5;

    return {
        closeness: Math.max(0, closeness),
        trust: Math.max(0, trust),
        romanticInterest: Math.max(0, romanticInterest),
        momentum,
        stage,
        lastUpdated: now.toISOString()
    };
}

export async function writeStatsData(stats: RelationshipStats): Promise<void> {
    await writeFile(STATS_DATA_PATH, JSON.stringify(stats, null, 2));
}