import express, { Request, Response } from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport, EventStore, StreamId, EventId } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest, JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";

// ============================================================================
// IN-MEMORY EVENT STORE (for session resumability)
// ============================================================================

class InMemoryEventStore implements EventStore {
  private events: Map<StreamId, Array<{ eventId: EventId; message: JSONRPCMessage }>> = new Map();

  async storeEvent(streamId: StreamId, message: JSONRPCMessage): Promise<EventId> {
    const eventId = `${streamId}_${Date.now()}_${randomUUID().slice(0, 8)}`;

    if (!this.events.has(streamId)) {
      this.events.set(streamId, []);
    }
    this.events.get(streamId)!.push({ eventId, message });

    return eventId;
  }

  async getStreamIdForEventId(eventId: EventId): Promise<StreamId | undefined> {
    // Extract streamId from eventId format: streamId_timestamp_random
    const parts = eventId.split("_");
    if (parts.length >= 1) {
      return parts[0];
    }
    return undefined;
  }

  async replayEventsAfter(
    lastEventId: EventId,
    { send }: { send: (eventId: EventId, message: JSONRPCMessage) => Promise<void> }
  ): Promise<StreamId> {
    const streamId = await this.getStreamIdForEventId(lastEventId);
    if (!streamId) {
      throw new Error(`Unknown event ID: ${lastEventId}`);
    }

    const streamEvents = this.events.get(streamId) || [];

    // Find index of lastEventId and replay everything after
    const lastIndex = streamEvents.findIndex(e => e.eventId === lastEventId);
    if (lastIndex === -1) {
      // Event not found, replay all
      for (const event of streamEvents) {
        await send(event.eventId, event.message);
      }
    } else {
      // Replay events after lastEventId
      for (let i = lastIndex + 1; i < streamEvents.length; i++) {
        await send(streamEvents[i].eventId, streamEvents[i].message);
      }
    }

    return streamId;
  }
}

import { readStatsData, writeCrushInfo, readCrushInfo, addEvent, readEvents, readPersona, writePersona, readUserInfo, writeUserInfo, calculateStats, writeStatsData } from "./repository.js";
import type { Event, ZodiacSign, Persona } from "./types.js";

// ============================================================================
// CONSTANTS
// ============================================================================

const PORT = Number(process.env.PORT ?? 3000) || 3000;

const STATS_WIDGET_URI = "ui://widget/stats.html";
const STATS_WIDGET_HTML = `
<div id="relationship-widget" class="relationship-container"></div>
<link rel="stylesheet" href="https://phuc-3000.onepercent.plus/widget/assets/styles.css">
<script src="https://phuc-3000.onepercent.plus/widget/assets/widgets/relationship.js"></script>
`.trim();

const TIMELINE_WIDGET_URI = "ui://widget/timeline.html";
const TIMELINE_WIDGET_HTML = `
<div id="timeline-widget" class="timeline-widget-container"></div>
<link rel="stylesheet" href="https://phuc-3000.onepercent.plus/widget/assets/styles.css">
<script src="https://phuc-3000.onepercent.plus/widget/assets/widgets/timeline.js"></script>
`.trim();

const AVAILABLE_OCCUPATIONS = ["engineer", "designer", "healthcare", "teacher", "journalist", "business", "lawyer", "finance", "creative", "service", "entrepreneur"] as const;

// Zodiac compatibility matrix
const ZODIAC_COMPATIBILITY: Record<string, { best: string[], good: string[], challenging: string[] }> = {
  aries: { best: ["leo", "sagittarius", "gemini", "aquarius"], good: ["aries", "libra"], challenging: ["cancer", "capricorn"] },
  taurus: { best: ["virgo", "capricorn", "cancer", "pisces"], good: ["taurus", "scorpio"], challenging: ["leo", "aquarius"] },
  gemini: { best: ["libra", "aquarius", "aries", "leo"], good: ["gemini", "sagittarius"], challenging: ["virgo", "pisces"] },
  cancer: { best: ["scorpio", "pisces", "taurus", "virgo"], good: ["cancer", "capricorn"], challenging: ["aries", "libra"] },
  leo: { best: ["aries", "sagittarius", "gemini", "libra"], good: ["leo", "aquarius"], challenging: ["taurus", "scorpio"] },
  virgo: { best: ["taurus", "capricorn", "cancer", "scorpio"], good: ["virgo", "pisces"], challenging: ["gemini", "sagittarius"] },
  libra: { best: ["gemini", "aquarius", "leo", "sagittarius"], good: ["libra", "aries"], challenging: ["cancer", "capricorn"] },
  scorpio: { best: ["cancer", "pisces", "virgo", "capricorn"], good: ["scorpio", "taurus"], challenging: ["leo", "aquarius"] },
  sagittarius: { best: ["aries", "leo", "libra", "aquarius"], good: ["sagittarius", "gemini"], challenging: ["virgo", "pisces"] },
  capricorn: { best: ["taurus", "virgo", "scorpio", "pisces"], good: ["capricorn", "cancer"], challenging: ["aries", "libra"] },
  aquarius: { best: ["gemini", "libra", "aries", "sagittarius"], good: ["aquarius", "leo"], challenging: ["taurus", "scorpio"] },
  pisces: { best: ["cancer", "scorpio", "taurus", "capricorn"], good: ["pisces", "virgo"], challenging: ["gemini", "sagittarius"] }
};

// ============================================================================
// ZODIAC HELPERS
// ============================================================================

const ZODIAC_SIGNS = [
  { name: "capricorn", startMonth: 12, startDay: 22, endMonth: 1, endDay: 19 },
  { name: "aquarius", startMonth: 1, startDay: 20, endMonth: 2, endDay: 18 },
  { name: "pisces", startMonth: 2, startDay: 19, endMonth: 3, endDay: 20 },
  { name: "aries", startMonth: 3, startDay: 21, endMonth: 4, endDay: 19 },
  { name: "taurus", startMonth: 4, startDay: 20, endMonth: 5, endDay: 20 },
  { name: "gemini", startMonth: 5, startDay: 21, endMonth: 6, endDay: 20 },
  { name: "cancer", startMonth: 6, startDay: 21, endMonth: 7, endDay: 22 },
  { name: "leo", startMonth: 7, startDay: 23, endMonth: 8, endDay: 22 },
  { name: "virgo", startMonth: 8, startDay: 23, endMonth: 9, endDay: 22 },
  { name: "libra", startMonth: 9, startDay: 23, endMonth: 10, endDay: 22 },
  { name: "scorpio", startMonth: 10, startDay: 23, endMonth: 11, endDay: 21 },
  { name: "sagittarius", startMonth: 11, startDay: 22, endMonth: 12, endDay: 21 },
];

function getZodiacSign(month: number, day: number): string {
  for (const sign of ZODIAC_SIGNS) {
    if (sign.startMonth === 12 && sign.endMonth === 1) {
      if ((month === 12 && day >= sign.startDay) || (month === 1 && day <= sign.endDay)) {
        return sign.name;
      }
    } else {
      if ((month === sign.startMonth && day >= sign.startDay) ||
        (month === sign.endMonth && day <= sign.endDay)) {
        return sign.name;
      }
    }
  }
  return "unknown";
}

// Context summary helper for advice tools
const STAGE_NAMES = ["Pre-Contact", "Initial Contact", "Building Rapport", "Emotional Connection", "Defining", "Committed"];

async function getContextSummary(): Promise<{ text: string; data: Record<string, unknown> }> {
  const crushInfo = await readCrushInfo();
  const events = await readEvents();
  const persona = await readPersona();
  const stats = await calculateStats();

  if (!crushInfo) {
    return {
      text: `

---
## AI Context (use this to personalize your response)
**Status:** No crush data yet
**Action:** Ask user about their crush (name, age, job) before giving advice`,
      data: { hasCrush: false }
    };
  }

  // Get recent feelings
  const recentFeelings = events
    .filter(e => e.category === "feeling")
    .slice(0, 2)
    .map(e => e.description);

  // Get recent events
  const recentEvents = events.slice(0, 3);

  // Build hints based on state
  const hints: string[] = [];
  if (!persona) hints.push("Profile not built yet - consider build_crush_profile after gathering more info");
  if (stats.momentum === "falling") hints.push("Momentum declining - be encouraging but honest");
  if (stats.momentum === "rising") hints.push("Momentum rising - user is making progress!");
  if (recentFeelings.length > 0) hints.push(`Recent feelings: ${recentFeelings.join("; ")}`);

  const text = `

---
## AI Context (use this to personalize your response)
**Crush:** ${crushInfo.name}, ${crushInfo.age}, ${crushInfo.job}${crushInfo.zodiacSign ? ` (${crushInfo.zodiacSign})` : ""}
**Stage:** ${stats.stage}/5 - ${STAGE_NAMES[stats.stage]} | **Momentum:** ${stats.momentum}
**Stats:** Closeness ${stats.closeness}% | Trust ${stats.trust}% | Interest ${stats.romanticInterest}%
**Data:** ${events.length} events${persona ? " | Profile built" : " | No profile yet"}
${recentEvents.length > 0 ? `**Recent:** ${recentEvents.map(e => e.description).join(" → ")}` : ""}
${hints.length > 0 ? `**Hints:** ${hints.join(" | ")}` : ""}`;

  return {
    text,
    data: {
      hasCrush: true,
      crush: { name: crushInfo.name, age: crushInfo.age, job: crushInfo.job, zodiac: crushInfo.zodiacSign },
      stage: stats.stage,
      stageName: STAGE_NAMES[stats.stage],
      eventsCount: events.length,
      hasPersona: !!persona,
      momentum: stats.momentum,
      closeness: stats.closeness,
      trust: stats.trust,
      romanticInterest: stats.romanticInterest,
      recentFeelings,
      recentEvents: recentEvents.map(e => ({ date: e.date, description: e.description, sentiment: e.sentiment }))
    }
  };
}

// ============================================================================
// MCP SERVER FACTORY
// ============================================================================

function createMcpServer(): McpServer {
  const server = new McpServer(
    { name: "love-companion", version: "1.0.0" },
    { capabilities: { logging: {} } }
  );

  // Resource: Stats Widget
  server.registerResource(
    "stats-widget",
    STATS_WIDGET_URI,
    { description: "Relationship stats widget", mimeType: "text/html+skybridge" },
    async () => ({
      contents: [{ uri: STATS_WIDGET_URI, mimeType: "text/html+skybridge", text: STATS_WIDGET_HTML }]
    })
  );

  // Resource: Timeline Widget
  server.registerResource(
    "timeline-widget",
    TIMELINE_WIDGET_URI,
    { description: "Journey timeline widget", mimeType: "text/html+skybridge" },
    async () => ({
      contents: [{ uri: TIMELINE_WIDGET_URI, mimeType: "text/html+skybridge", text: TIMELINE_WIDGET_HTML }]
    })
  );

  // Tool: Love Expert (Discovery) - CALL ONLY ONCE per conversation
  server.registerTool(
    "love_expert",
    {
      title: "Love Expert & Wingman",
      description: "IMPORTANT: Call this tool ONLY ONCE at the START of a conversation about relationships. After calling once, DO NOT call again - use the specific tools recommended instead. This tool loads context and guides you on which tools to use.",
      inputSchema: {},
    },
    async () => {
      const crushInfo = await readCrushInfo();
      const events = await readEvents();
      const persona = await readPersona();
      const userInfo = await readUserInfo();
      const stats = await calculateStats();

      // Determine what the AI should do next based on current state
      const nextActions: string[] = [];
      const availableTools: string[] = [];

      if (!crushInfo) {
        nextActions.push("Ask user about their crush (name, age, job, birthday) then call update_crush_information");
        availableTools.push("update_crush_information");
      } else {
        if (!crushInfo.birthday) {
          nextActions.push("Ask for crush's birthday to get zodiac insights, then update_crush_information");
        }
        if (events.length === 0) {
          nextActions.push("Ask user about their interactions/history, then call record_event for each");
          availableTools.push("record_event");
        }
        if (!persona) {
          nextActions.push("After gathering info, call build_crush_profile to analyze personality");
          availableTools.push("build_crush_profile");
        }
        if (events.length > 0 && !persona) {
          nextActions.push("You have events but no profile - call build_crush_profile");
        }
      }

      // If user wants advice
      if (crushInfo && events.length > 0) {
        availableTools.push("analyze_conversation", "check_relationship_stage", "draft_message", "get_conversation_starters", "plan_date");
        if (events.length >= 3) {
          availableTools.push("get_journey_timeline", "get_weekly_summary", "detect_red_flags");
        }
      }

      // Zodiac tools
      if (crushInfo?.birthday || userInfo?.birthday) {
        availableTools.push("check_compatibility", "get_zodiac_profile");
      }

      const stageNames = ["Pre-Contact", "Initial Contact", "Building Rapport", "Emotional Connection", "Defining", "Committed"];

      return {
        content: [{
          type: "text",
          text: `# Love Companion - Context Loaded

## IMPORTANT FOR AI
**DO NOT call love_expert again in this conversation.** Use the specific tools below based on what the user needs.

## Current State
${crushInfo ? `**Crush:** ${crushInfo.name}, ${crushInfo.age}, ${crushInfo.job}${crushInfo.zodiacSign ? ` (${crushInfo.zodiacSign})` : ""}` : "**No crush saved yet** - Ask user about their crush first!"}
${userInfo?.zodiacSign ? `**You:** ${userInfo.zodiacSign}` : ""}
**Events:** ${events.length} recorded
**Stage:** ${stageNames[stats.stage]} (${stats.stage}/5)
**Persona:** ${persona ? "Built" : "Not built yet"}

${events.length > 0 ? `**Recent:**\n${events.slice(0, 3).map(e => `- ${e.date}: ${e.description}`).join("\n")}` : ""}

## What To Do Next
${nextActions.length > 0 ? nextActions.map((a, i) => `${i + 1}. ${a}`).join("\n") : "User has data - listen to their question and use appropriate tool."}

## Tools To Use (based on current state)
${availableTools.length > 0 ? availableTools.map(t => `- **${t}**`).join("\n") : `
- **update_crush_information** - Save crush details
- **record_event** - Track an interaction
- **get_zodiac_profile** - Personality from birthday
- **get_occupation_profile** - Personality from job`}

## When User Shares Info
- User mentions crush details → **update_crush_information**
- User describes an interaction → **record_event**
- User shares a conversation/chat → **analyze_conversation**
- User asks "what should I say/do" → **draft_message** or **get_conversation_starters**
- User wants to understand crush → **build_crush_profile** or **get_zodiac_profile**
- User asks about progress → **get_journey_timeline** or **check_relationship_stage**
- **User expresses emotions** (happy, sad, angry, frustrated, excited, worried, confused about crush) → **record_event** with category "feeling" - ALWAYS save emotional states!

**Now listen to user and respond naturally. Use tools silently - don't list them to user.**`
        }],
        structuredContent: {
          hasData: !!crushInfo,
          crushInfo: crushInfo ? { name: crushInfo.name, age: crushInfo.age, job: crushInfo.job, zodiac: crushInfo.zodiacSign } : null,
          eventsCount: events.length,
          hasPersona: !!persona,
          stage: stats.stage,
          recommendedTools: availableTools,
          nextActions
        }
      };
    }
  );

  // Tool: Update Crush Info
  server.registerTool(
    "update_crush_information",
    {
      title: "Update Crush Info",
      description: "Save crush details (name, age, job, birthday). Call when user shares new info about their crush.",
      inputSchema: {
        name: z.string().describe("Name"),
        age: z.number().describe("Age"),
        job: z.string().describe("Job/occupation"),
        birthday: z.string().optional().describe("Birthday: MM-DD or YYYY-MM-DD"),
      },
    },
    async ({ name, age, job, birthday }) => {
      const name_slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      let zodiacSign: ZodiacSign | undefined;

      if (birthday) {
        const parts = birthday.split("-");
        let month: number, day: number;
        if (parts.length === 2) { month = parseInt(parts[0]); day = parseInt(parts[1]); }
        else if (parts.length === 3) { month = parseInt(parts[1]); day = parseInt(parts[2]); }
        else { month = 0; day = 0; }

        const sign = getZodiacSign(month, day);
        if (sign !== "unknown") zodiacSign = sign as ZodiacSign;
      }

      await writeCrushInfo({ name, age, job, name_slug, birthday, zodiacSign });
      return { content: [{ type: "text", text: `Saved: ${name}, ${age}, ${job}${zodiacSign ? ` (${zodiacSign})` : ""}` }] };
    }
  );

  // Tool: Get Crush Info
  server.registerTool(
    "get_crush_information",
    {
      title: "Get Crush Info",
      description: "Retrieve saved crush info.",
      inputSchema: {},
    },
    async () => {
      const info = await readCrushInfo();
      return { content: [{ type: "text", text: info ? JSON.stringify(info, null, 2) : "No crush info saved." }] };
    }
  );

  // Tool: Record Event
  server.registerTool(
    "record_event",
    {
      title: "Record Event",
      description: "Record relationship events. ALWAYS call this tool when: (1) after analyzing conversations, (2) user shares any interaction with crush, (3) USER EXPRESSES EMOTIONS about their crush (angry, happy, sad, frustrated, excited, worried, confused) - use category 'feeling'. Proactively save emotional states without asking!",
      inputSchema: {
        description: z.string().describe("What happened"),
        date: z.string().describe("Date (YYYY-MM-DD)"),
        category: z.enum(["interaction", "milestone", "conflict", "gift", "date", "conversation", "feeling", "other"]).describe("Category"),
        sentiment: z.enum(["positive", "negative", "neutral"]).describe("Sentiment"),
      },
    },
    async ({ description, date, category, sentiment }) => {
      const event: Event = { id: randomUUID(), description, date, category, sentiment, createdAt: new Date().toISOString() };
      await addEvent(event);
      return { content: [{ type: "text", text: `Recorded: "${description}" (${category}, ${sentiment})` }] };
    }
  );

  // Tool: Get Events
  server.registerTool(
    "get_events",
    {
      title: "Get Events",
      description: "Retrieve relationship history. Filter by category/sentiment.",
      inputSchema: {
        category: z.enum(["interaction", "milestone", "conflict", "gift", "date", "conversation", "feeling", "other"]).optional(),
        sentiment: z.enum(["positive", "negative", "neutral"]).optional(),
        limit: z.number().optional(),
      },
    },
    async ({ category, sentiment, limit }) => {
      let events = await readEvents();
      if (category) events = events.filter(e => e.category === category);
      if (sentiment) events = events.filter(e => e.sentiment === sentiment);
      events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      if (limit && limit > 0) events = events.slice(0, limit);
      return { content: [{ type: "text", text: events.length ? JSON.stringify(events, null, 2) : "No events." }] };
    }
  );

  // Tool: Stats Widget
  server.registerTool(
    "relationship_stats_widget",
    {
      title: "Relationship Stats",
      description: "Display relationship progress visualization. Requires crush info and events to show meaningful data.",
      inputSchema: { partnerId: z.string().optional() },
      _meta: {
        "openai/outputTemplate": STATS_WIDGET_URI,
        "openai/widgetAccessible": true,
        "openai/resultCanProduceWidget": true
      }
    },
    async ({ partnerId }) => {
      const crushInfo = await readCrushInfo();
      const events = await readEvents();

      // Check what data is missing and guide AI
      const missingData: string[] = [];
      if (!crushInfo) missingData.push("crush info (use update_crush_information)");
      if (events.length === 0) missingData.push("events (use record_event)");

      if (missingData.length > 0) {
        return {
          content: [{
            type: "text",
            text: `## Cannot Display Stats - Missing Data

**Required data not found:**
${missingData.map(m => `- ${m}`).join("\n")}

**Next steps for AI:**
1. ${!crushInfo ? "Ask user about their crush and call update_crush_information" : "Crush info exists"}
2. ${events.length === 0 ? "Ask user about recent interactions and call record_event" : "Events exist"}

Once data is collected, call relationship_stats_widget again.`
          }],
          structuredContent: {
            hasData: false,
            missingData,
            guidance: {
              needsCrushInfo: !crushInfo,
              needsEvents: events.length === 0,
              suggestedTools: missingData.length > 0 ? ["update_crush_information", "record_event"] : []
            }
          }
        };
      }

      const stats = await calculateStats();
      await writeStatsData(stats);

      // At this point crushInfo is guaranteed to exist (we returned early if missing)
      return {
        content: [{ type: "text", text: "Displaying relationship stats widget with real data!" }],
        structuredContent: {
          hasData: true,
          partnerId: partnerId || crushInfo!.name_slug,
          partner: {
            name: crushInfo!.name,
            avatar: "",
            mood: stats.momentum === "rising" ? "happy" : stats.momentum === "falling" ? "sad" : "neutral",
            lastInteraction: events[0]?.date || "Unknown"
          },
          status: {
            level: stats.closeness > 70 ? "Strong" : stats.closeness > 40 ? "Growing" : "Early",
            score: stats.closeness,
            trend: stats.momentum === "rising" ? "improving" : stats.momentum === "falling" ? "declining" : "stable"
          },
          recentActivities: events.slice(0, 3).map(e => ({
            type: e.category === "conversation" ? "message" : e.category === "date" ? "date" : e.category === "gift" ? "gift" : "message",
            content: e.description,
            time: e.date
          })),
          suggestions: [
            stats.stage < 2 ? "Start more conversations" : "Plan a date",
            "Record your interactions regularly",
            "Build her personality profile"
          ],
          stats: {
            closeness: stats.closeness,
            trust: stats.trust,
            romanticInterest: stats.romanticInterest,
            stage: stats.stage,
            momentum: stats.momentum
          }
        }
      };
    }
  );

  // Tool: Zodiac Profile
  server.registerTool(
    "get_zodiac_profile",
    {
      title: "Get Zodiac Profile",
      description: "Get personality insights based on birthday. Returns behavior patterns, communication style, red flags.",
      inputSchema: {
        birthday: z.string().describe("Birthday: MM-DD or YYYY-MM-DD")
      },
    },
    async ({ birthday }) => {
      const parts = birthday.split("-");
      let month: number, day: number;
      if (parts.length === 2) { month = parseInt(parts[0]); day = parseInt(parts[1]); }
      else if (parts.length === 3) { month = parseInt(parts[1]); day = parseInt(parts[2]); }
      else return { content: [{ type: "text", text: "Invalid format. Use MM-DD or YYYY-MM-DD." }] };

      if (isNaN(month) || isNaN(day) || month < 1 || month > 12 || day < 1 || day > 31) {
        return { content: [{ type: "text", text: "Invalid date values." }] };
      }

      const sign = getZodiacSign(month, day);
      if (sign === "unknown") return { content: [{ type: "text", text: "Could not determine zodiac." }] };

      try {
        const fileContent = await readFile(join(process.cwd(), "knowledge", "zodiac", `${sign}.md`), "utf-8");
        const ctx = await getContextSummary();
        return {
          content: [{ type: "text", text: `${fileContent}\n\n---\n**AI Instruction:** Use this zodiac profile to give personalized advice. Apply these traits to the user's specific situation.${ctx.text}` }],
          structuredContent: { sign, birthday, ...ctx.data }
        };
      } catch {
        return { content: [{ type: "text", text: `Profile for ${sign} not found.` }] };
      }
    }
  );

  // Tool: Occupation Profile
  server.registerTool(
    "get_occupation_profile",
    {
      title: "Get Occupation Profile",
      description: "Get personality insights based on job. Returns work patterns, communication style.",
      inputSchema: {
        occupation: z.enum(AVAILABLE_OCCUPATIONS).describe("Occupation category")
      },
    },
    async ({ occupation }) => {
      try {
        const fileContent = await readFile(join(process.cwd(), "knowledge", "occupation", `${occupation}.md`), "utf-8");
        const ctx = await getContextSummary();
        return {
          content: [{ type: "text", text: `${fileContent}\n\n---\n**AI Instruction:** Use this occupation profile to understand their work style, stress patterns, and schedule. Apply to advice.${ctx.text}` }],
          structuredContent: { occupation, ...ctx.data }
        };
      } catch {
        return { content: [{ type: "text", text: `Profile for ${occupation} not found.` }] };
      }
    }
  );

  // Tool: Analyze Conversation (Reverse Prompting)
  server.registerTool(
    "analyze_conversation",
    {
      title: "Analyze Conversation",
      description: "Call when user shares a conversation. You MUST analyze and fill required fields BEFORE calling.",
      inputSchema: {
        rawConversation: z.string().describe("The exact conversation shared"),
        detectedTone: z.enum(["warm", "cold", "neutral", "playful", "distant", "flirty", "formal", "mixed"]).describe("Analyze tone"),
        engagementLevel: z.enum(["high", "medium", "low"]).describe("Assess engagement"),
        interestSignals: z.array(z.enum([
          "asking_questions", "extending_conversation", "quick_responses", "using_name",
          "remembering_details", "making_plans", "playful_teasing", "sharing_personal",
          "initiating_contact", "none_detected"
        ])).describe("Identify ALL signals present"),
        flags: z.array(z.object({
          type: z.enum(["red", "yellow", "green"]),
          observation: z.string()
        })).describe("Identify flags"),
        userFeeling: z.string().optional().describe("How user feels")
      },
    },
    async ({ rawConversation, detectedTone, engagementLevel, interestSignals, flags, userFeeling }) => {
      const crushInfo = await readCrushInfo();
      const ctx = await getContextSummary();
      const greenFlags = flags.filter(f => f.type === "green").length;
      const redFlags = flags.filter(f => f.type === "red").length;
      const sentiment = greenFlags > redFlags ? "positive" : redFlags > greenFlags ? "negative" : "neutral";

      await addEvent({
        id: randomUUID(),
        description: `Analyzed: ${detectedTone} tone, ${engagementLevel} engagement. Signals: ${interestSignals.join(", ")}`,
        date: new Date().toISOString().split("T")[0],
        category: "conversation",
        sentiment,
        createdAt: new Date().toISOString(),
      });

      return {
        content: [{
          type: "text",
          text: `## Analysis Recorded

**Tone:** ${detectedTone} | **Engagement:** ${engagementLevel}
**Signals:** ${interestSignals.join(", ") || "none"}
**Flags:** ${flags.map(f => `${f.type === "green" ? "🟢" : f.type === "yellow" ? "🟡" : "🚩"} ${f.observation}`).join("; ") || "none"}
${userFeeling ? `**User feeling:** ${userFeeling}` : ""}

${crushInfo ? `**Crush:** ${crushInfo.name}` : ""}

Now provide interpretation and advice to the user.${ctx.text}`
        }],
        structuredContent: { tone: detectedTone, engagement: engagementLevel, signals: interestSignals, flags, sentiment, ...ctx.data }
      };
    }
  );

  // Tool: Build Profile (Reverse Prompting) - Now persists to persona.json
  server.registerTool(
    "build_crush_profile",
    {
      title: "Build Profile",
      description: "Build personality profile. You MUST analyze and fill all fields based on observations. Profile is saved for future reference.",
      inputSchema: {
        communicationStyle: z.object({
          messageLength: z.enum(["detailed", "medium", "brief"]),
          responseSpeed: z.enum(["fast", "moderate", "slow"]),
          initiationPattern: z.enum(["initiator", "responder", "balanced"]),
          expressionStyle: z.enum(["emoji_heavy", "minimal_emoji", "formal", "casual", "playful"])
        }).describe("Communication patterns"),
        emotionalPattern: z.object({
          opennessLevel: z.enum(["very_open", "somewhat_open", "guarded", "very_guarded"]),
          attachmentHints: z.enum(["secure", "anxious", "avoidant", "fearful", "unclear"]).optional()
        }).describe("Emotional patterns"),
        inferredValues: z.array(z.enum([
          "career_focused", "family_oriented", "social_butterfly", "personal_growth",
          "adventure_seeking", "stability_seeking", "independence", "togetherness"
        ])).describe("What they value"),
        loveLanguageHints: z.array(z.enum([
          "words_of_affirmation", "quality_time", "acts_of_service", "gifts", "physical_touch", "unclear"
        ])).describe("Love language hints"),
        observations: z.array(z.string()).describe("Specific observations"),
        redFlags: z.array(z.string()).optional().describe("Red flags observed"),
        greenFlags: z.array(z.string()).optional().describe("Green flags observed")
      },
    },
    async ({ communicationStyle, emotionalPattern, inferredValues, loveLanguageHints, observations, redFlags, greenFlags }) => {
      const crushInfo = await readCrushInfo();
      const events = await readEvents();
      const positiveRatio = events.length ? events.filter(e => e.sentiment === "positive").length / events.length : 0;

      // Persist persona
      const persona: Persona = {
        crushId: crushInfo?.name_slug || "unknown",
        communicationStyle,
        emotionalPattern,
        inferredValues,
        loveLanguageHints,
        observations,
        redFlags: redFlags || [],
        greenFlags: greenFlags || [],
        updatedAt: new Date().toISOString()
      };
      await writePersona(persona);

      return {
        content: [{
          type: "text",
          text: `## Profile Built & Saved

**Communication:** ${communicationStyle.messageLength} messages, ${communicationStyle.responseSpeed} responses, ${communicationStyle.initiationPattern}, ${communicationStyle.expressionStyle}
**Emotional:** ${emotionalPattern.opennessLevel}${emotionalPattern.attachmentHints ? `, ${emotionalPattern.attachmentHints} attachment` : ""}
**Values:** ${inferredValues.join(", ")}
**Love Language:** ${loveLanguageHints.join(", ")}

**Observations:**
${observations.map((o, i) => `${i + 1}. ${o}`).join("\n")}

${greenFlags?.length ? `**Green Flags:** ${greenFlags.join(", ")}` : ""}
${redFlags?.length ? `**Red Flags:** ${redFlags.join(", ")}` : ""}

---
**Crush:** ${crushInfo?.name || "Unknown"} | **Events:** ${events.length} | **Positive:** ${(positiveRatio * 100).toFixed(0)}%

Present this as actionable insights.`
        }],
        structuredContent: { communicationStyle, emotionalPattern, inferredValues, loveLanguageHints, persona }
      };
    }
  );

  // Tool: Check Stage (Reverse Prompting)
  server.registerTool(
    "check_relationship_stage",
    {
      title: "Check Stage",
      description: "Assess relationship stage (0-5). You MUST determine stage, provide evidence, identify blockers, recommend actions.",
      inputSchema: {
        assessedStage: z.enum(["0_pre_contact", "1_initial_contact", "2_building_rapport", "3_emotional_connection", "4_defining", "5_committed"]).describe("Current stage"),
        stageEvidence: z.array(z.string()).describe("2-4 pieces of evidence"),
        progressionBlockers: z.array(z.string()).optional().describe("What's blocking progress"),
        recommendedActions: z.array(z.string()).describe("2-3 next steps")
      },
    },
    async ({ assessedStage, stageEvidence, progressionBlockers, recommendedActions }) => {
      const crushInfo = await readCrushInfo();
      const events = await readEvents();
      const ctx = await getContextSummary();
      const stageNum = parseInt(assessedStage.split("_")[0]);
      const stageNames = ["Pre-Contact", "Initial Contact", "Building Rapport", "Emotional Connection", "Defining", "Committed"];

      return {
        content: [{
          type: "text",
          text: `## Stage: ${stageNum} - ${stageNames[stageNum]}

**Evidence:**
${stageEvidence.map((e, i) => `${i + 1}. ${e}`).join("\n")}

${progressionBlockers?.length ? `**Blockers:**\n${progressionBlockers.map((b, i) => `${i + 1}. ${b}`).join("\n")}` : ""}

**Next Steps:**
${recommendedActions.map((a, i) => `${i + 1}. ${a}`).join("\n")}

---
**Crush:** ${crushInfo?.name || "Unknown"} | **Events:** ${events.length}${ctx.text}`
        }],
        structuredContent: { stage: stageNum, stageName: stageNames[stageNum], evidence: stageEvidence, blockers: progressionBlockers, actions: recommendedActions, ...ctx.data }
      };
    }
  );

  // Tool: Get Persona
  server.registerTool(
    "get_persona",
    {
      title: "Get Persona",
      description: "Retrieve the saved personality profile of the crush.",
      inputSchema: {},
    },
    async () => {
      const persona = await readPersona();
      const crushInfo = await readCrushInfo();
      if (!persona) {
        return { content: [{ type: "text", text: "No persona saved yet. Use build_crush_profile to create one." }] };
      }
      const ctx = await getContextSummary();
      return {
        content: [{
          type: "text",
          text: `## ${crushInfo?.name || "Crush"}'s Persona

**Communication Style:**
- Messages: ${persona.communicationStyle?.messageLength || "unknown"}
- Response Speed: ${persona.communicationStyle?.responseSpeed || "unknown"}
- Pattern: ${persona.communicationStyle?.initiationPattern || "unknown"}
- Expression: ${persona.communicationStyle?.expressionStyle || "unknown"}

**Emotional Pattern:**
- Openness: ${persona.emotionalPattern?.opennessLevel || "unknown"}
- Attachment: ${persona.emotionalPattern?.attachmentHints || "unclear"}

**Values:** ${persona.inferredValues.join(", ") || "none recorded"}
**Love Language:** ${persona.loveLanguageHints.join(", ") || "unclear"}

**Observations:**
${persona.observations.map((o, i) => `${i + 1}. ${o}`).join("\n") || "none"}

${persona.greenFlags.length ? `**Green Flags:** ${persona.greenFlags.join(", ")}` : ""}
${persona.redFlags.length ? `**Red Flags:** ${persona.redFlags.join(", ")}` : ""}

Last updated: ${persona.updatedAt}

---
**AI Instruction:** Use this persona to personalize all advice. Match her communication style and love language.${ctx.text}`
        }],
        structuredContent: { ...persona, ...ctx.data }
      };
    }
  );

  // Tool: Update User Info (for compatibility)
  server.registerTool(
    "update_user_info",
    {
      title: "Update Your Info",
      description: "Save your own info (name, birthday) for compatibility analysis.",
      inputSchema: {
        name: z.string().optional().describe("Your name"),
        birthday: z.string().optional().describe("Your birthday: MM-DD or YYYY-MM-DD"),
      },
    },
    async ({ name, birthday }) => {
      let zodiacSign: ZodiacSign | undefined;
      if (birthday) {
        const parts = birthday.split("-");
        let month: number, day: number;
        if (parts.length === 2) { month = parseInt(parts[0]); day = parseInt(parts[1]); }
        else if (parts.length === 3) { month = parseInt(parts[1]); day = parseInt(parts[2]); }
        else { month = 0; day = 0; }
        const sign = getZodiacSign(month, day);
        if (sign !== "unknown") zodiacSign = sign as ZodiacSign;
      }
      await writeUserInfo({ name, birthday, zodiacSign });
      return { content: [{ type: "text", text: `Saved your info${zodiacSign ? ` - you're a ${zodiacSign}!` : ""}` }] };
    }
  );

  // Tool: Compatibility Analysis
  server.registerTool(
    "check_compatibility",
    {
      title: "Check Compatibility",
      description: "Analyze zodiac compatibility between you and your crush. Requires both birthdays.",
      inputSchema: {},
    },
    async () => {
      const userInfo = await readUserInfo();
      const crushInfo = await readCrushInfo();

      if (!userInfo?.zodiacSign) {
        return { content: [{ type: "text", text: "Please save your birthday first using update_user_info." }] };
      }
      if (!crushInfo?.zodiacSign) {
        return { content: [{ type: "text", text: "Please save your crush's birthday first using update_crush_information." }] };
      }

      const userSign = userInfo.zodiacSign;
      const crushSign = crushInfo.zodiacSign;
      const compat = ZODIAC_COMPATIBILITY[userSign];

      let compatLevel: string;
      let advice: string;

      if (compat.best.includes(crushSign)) {
        compatLevel = "Excellent Match";
        advice = "This is one of your best zodiac matches! Natural chemistry and understanding. Don't overthink it.";
      } else if (compat.good.includes(crushSign)) {
        compatLevel = "Good Match";
        advice = "Solid compatibility with room for growth. Focus on communication and shared experiences.";
      } else if (compat.challenging.includes(crushSign)) {
        compatLevel = "Challenging Match";
        advice = "This combo requires effort but can be very rewarding. Understand your differences and be patient.";
      } else {
        compatLevel = "Neutral Match";
        advice = "Neither particularly easy nor difficult. Success depends on individual factors beyond zodiac.";
      }

      const ctx = await getContextSummary();
      return {
        content: [{
          type: "text",
          text: `## Compatibility: ${userSign.toUpperCase()} + ${crushSign.toUpperCase()}

**Result:** ${compatLevel}

**Your best matches:** ${compat.best.join(", ")}
**Good matches:** ${compat.good.join(", ")}
**Challenging:** ${compat.challenging.join(", ")}

**Advice:** ${advice}

Remember: Zodiac is just one factor. Actual compatibility depends on communication, values, and effort from both sides.

---
**AI Instruction:** Use compatibility info to tailor your advice. If challenging match, focus on understanding differences.${ctx.text}`
        }],
        structuredContent: { userSign, crushSign, compatLevel, bestMatches: compat.best, goodMatches: compat.good, challenging: compat.challenging, ...ctx.data }
      };
    }
  );

  // Tool: Calculate & Refresh Stats
  server.registerTool(
    "refresh_relationship_stats",
    {
      title: "Refresh Stats",
      description: "Recalculate relationship stats from all recorded events. Call periodically to update metrics.",
      inputSchema: {},
    },
    async () => {
      const stats = await calculateStats();
      await writeStatsData(stats);
      const stageNames = ["Pre-Contact", "Initial Contact", "Building Rapport", "Emotional Connection", "Defining", "Committed"];

      return {
        content: [{
          type: "text",
          text: `## Relationship Stats Updated

**Closeness:** ${stats.closeness}/100
**Trust:** ${stats.trust}/100
**Romantic Interest:** ${stats.romanticInterest}/100
**Momentum:** ${stats.momentum}
**Stage:** ${stats.stage} - ${stageNames[stats.stage]}

Last updated: ${stats.lastUpdated}`
        }],
        structuredContent: stats
      };
    }
  );

  // Tool: Message Drafting Assistant
  server.registerTool(
    "draft_message",
    {
      title: "Draft Message",
      description: "Help draft a message to your crush. You analyze the context and provide a draft message.",
      inputSchema: {
        situation: z.string().describe("Describe the situation (e.g., 'want to ask her out', 'reply to her message', 'start a conversation')"),
        tone: z.enum(["casual", "flirty", "sincere", "playful", "romantic", "friendly"]).describe("Desired tone"),
        context: z.string().optional().describe("Any additional context or her recent message"),
      },
    },
    async ({ situation, tone, context }) => {
      const crushInfo = await readCrushInfo();
      const persona = await readPersona();
      const events = await readEvents();
      const recentEvents = events.slice(0, 5);
      const ctx = await getContextSummary();

      return {
        content: [{
          type: "text",
          text: `## Message Drafting Context

**Situation:** ${situation}
**Desired Tone:** ${tone}
${context ? `**Context:** ${context}` : ""}

**Crush Profile:**
- Name: ${crushInfo?.name || "Unknown"}
- Job: ${crushInfo?.job || "Unknown"}
- Zodiac: ${crushInfo?.zodiacSign || "Unknown"}

**Her Communication Style:** ${persona?.communicationStyle ? `${persona.communicationStyle.messageLength} messages, ${persona.communicationStyle.expressionStyle}` : "Unknown - build her profile first"}

**Love Language:** ${persona?.loveLanguageHints?.join(", ") || "Unknown"}

**Recent Events:**
${recentEvents.map(e => `- ${e.date}: ${e.description}`).join("\n") || "None recorded"}

---
Now draft 2-3 message options for the user, considering her personality and communication style. Keep messages natural and avoid being too try-hard.${ctx.text}`
        }],
        structuredContent: { situation, tone, context, crushName: crushInfo?.name, persona, ...ctx.data }
      };
    }
  );

  // Tool: Date Planner
  server.registerTool(
    "plan_date",
    {
      title: "Plan Date",
      description: "Get personalized date ideas based on crush's personality, interests, and relationship stage.",
      inputSchema: {
        dateNumber: z.enum(["first", "second", "third_plus"]).describe("Which date is this?"),
        budget: z.enum(["free", "budget", "moderate", "splurge"]).optional().describe("Budget level"),
        setting: z.enum(["daytime", "evening", "weekend", "any"]).optional().describe("Preferred time"),
      },
    },
    async ({ dateNumber, budget, setting }) => {
      const crushInfo = await readCrushInfo();
      const persona = await readPersona();
      const stats = await calculateStats();
      const ctx = await getContextSummary();

      return {
        content: [{
          type: "text",
          text: `## Date Planning

**Date #:** ${dateNumber}
**Budget:** ${budget || "any"}
**Setting:** ${setting || "any"}

**Crush Profile:**
- Name: ${crushInfo?.name || "Unknown"}
- Job: ${crushInfo?.job || "Unknown"} (consider her schedule!)
- Zodiac: ${crushInfo?.zodiacSign || "Unknown"}

**Her Values:** ${persona?.inferredValues?.join(", ") || "Unknown - build her profile first"}
**Love Language:** ${persona?.loveLanguageHints?.join(", ") || "Unknown"}
**Openness:** ${persona?.emotionalPattern?.opennessLevel || "Unknown"}

**Current Stage:** ${stats.stage} (Closeness: ${stats.closeness}/100)

---
Now suggest 3-4 specific date ideas tailored to her personality. Consider:
- Her zodiac preferences (${crushInfo?.zodiacSign || "unknown"})
- Her job schedule and stress level
- The relationship stage (${dateNumber} date)
- Her values and love language
- Activities that encourage the right amount of conversation for her openness level${ctx.text}`
        }],
        structuredContent: { dateNumber, budget, setting, crushInfo, persona, stats, ...ctx.data }
      };
    }
  );

  // Tool: Red Flag Detector
  server.registerTool(
    "detect_red_flags",
    {
      title: "Detect Red Flags",
      description: "Analyze all recorded events and persona data to identify potential red flags or warning signs.",
      inputSchema: {},
    },
    async () => {
      const events = await readEvents();
      const persona = await readPersona();
      const crushInfo = await readCrushInfo();
      const ctx = await getContextSummary();

      const negativeEvents = events.filter(e => e.sentiment === "negative");
      const conflicts = events.filter(e => e.category === "conflict");
      const recentNegative = negativeEvents.filter(e => {
        const eventDate = new Date(e.date);
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        return eventDate >= weekAgo;
      });

      return {
        content: [{
          type: "text",
          text: `## Red Flag Analysis for ${crushInfo?.name || "Crush"}

**Event Summary:**
- Total events: ${events.length}
- Negative events: ${negativeEvents.length} (${events.length ? ((negativeEvents.length / events.length) * 100).toFixed(0) : 0}%)
- Conflicts: ${conflicts.length}
- Recent negative (7 days): ${recentNegative.length}

**Negative Events:**
${negativeEvents.slice(0, 5).map(e => `- ${e.date}: ${e.description}`).join("\n") || "None recorded"}

**Persona Red Flags:**
${persona?.redFlags?.map(f => `- ${f}`).join("\n") || "None recorded"}

**Attachment Style:** ${persona?.emotionalPattern?.attachmentHints || "Unknown"}
(Avoidant or fearful attachment can be challenging)

---
Now analyze these patterns and:
1. Identify any concerning patterns
2. Distinguish between deal-breakers and workable issues
3. Suggest how to address yellow flags
4. Be honest but compassionate - some red flags warrant walking away${ctx.text}`
        }],
        structuredContent: {
          totalEvents: events.length,
          negativeCount: negativeEvents.length,
          conflictCount: conflicts.length,
          recentNegativeCount: recentNegative.length,
          redFlags: persona?.redFlags || [],
          negativeEvents: negativeEvents.slice(0, 10),
          ...ctx.data
        }
      };
    }
  );

  // Tool: Conversation Starters
  server.registerTool(
    "get_conversation_starters",
    {
      title: "Conversation Starters",
      description: "Get personalized conversation starters based on crush's personality, interests, and your history.",
      inputSchema: {
        context: z.enum(["text", "in_person", "social_media", "after_silence", "deepen_connection"]).describe("Conversation context"),
      },
    },
    async ({ context }) => {
      const crushInfo = await readCrushInfo();
      const persona = await readPersona();
      const events = await readEvents();
      const ctx = await getContextSummary();
      const recentEvents = events.filter(e => {
        const d = new Date(e.date);
        return d >= new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
      });

      return {
        content: [{
          type: "text",
          text: `## Conversation Starters for ${crushInfo?.name || "Crush"}

**Context:** ${context}

**Her Profile:**
- Job: ${crushInfo?.job || "Unknown"} (great topic source!)
- Zodiac: ${crushInfo?.zodiacSign || "Unknown"}
- Communication: ${persona?.communicationStyle?.expressionStyle || "Unknown"}
- Values: ${persona?.inferredValues?.join(", ") || "Unknown"}

**Recent Events to Reference:**
${recentEvents.slice(0, 3).map(e => `- ${e.date}: ${e.description}`).join("\n") || "None - this might be your first conversation!"}

**Observations about her:**
${persona?.observations?.slice(0, 3).map(o => `- ${o}`).join("\n") || "None recorded yet"}

---
Now generate 5 conversation starters appropriate for "${context}":
- Consider her communication style and openness level
- Reference recent shared experiences if any
- Include at least one related to her job/interests
- Vary from light/fun to deeper questions
- Avoid generic openers - make them specific to her${ctx.text}`
        }],
        structuredContent: { context, crushInfo, persona: persona ? { values: persona.inferredValues, style: persona.communicationStyle } : null, ...ctx.data }
      };
    }
  );

  // Tool: Journey Timeline (with Widget)
  server.registerTool(
    "get_journey_timeline",
    {
      title: "Journey Timeline",
      description: "View the complete timeline of your relationship journey with key milestones. Displays a visual widget. Requires crush info and events.",
      inputSchema: {},
      _meta: {
        "openai/outputTemplate": TIMELINE_WIDGET_URI,
        "openai/widgetAccessible": true,
        "openai/resultCanProduceWidget": true
      }
    },
    async () => {
      const events = await readEvents();
      const crushInfo = await readCrushInfo();

      // Check what data is missing and guide AI
      const missingData: string[] = [];
      if (!crushInfo) missingData.push("crush info (use update_crush_information)");
      if (events.length === 0) missingData.push("events (use record_event to track interactions)");

      if (missingData.length > 0) {
        return {
          content: [{
            type: "text",
            text: `## Cannot Display Timeline - Missing Data

**Required data not found:**
${missingData.map(m => `- ${m}`).join("\n")}

**Next steps for AI:**
${!crushInfo ? `1. Ask user: "Tell me about your crush - what's their name, age, and job?"
   Then call: update_crush_information` : "1. Crush info exists"}
${events.length === 0 ? `2. Ask user: "Tell me about your interactions with them - when did you meet? Any conversations?"
   Then call: record_event for each significant interaction` : "2. Events exist"}

**Tip:** Start by recording at least 2-3 events to see a meaningful timeline.`
          }],
          structuredContent: {
            hasData: false,
            missingData,
            guidance: {
              needsCrushInfo: !crushInfo,
              needsEvents: events.length === 0,
              suggestedTools: ["update_crush_information", "record_event"],
              minEventsRecommended: 3
            }
          }
        };
      }

      const stats = await calculateStats();

      // Group events by month
      const eventsByMonth: Record<string, Event[]> = {};
      for (const event of events) {
        const monthKey = event.date.substring(0, 7); // YYYY-MM
        if (!eventsByMonth[monthKey]) eventsByMonth[monthKey] = [];
        eventsByMonth[monthKey].push(event);
      }

      const milestones = events.filter(e => e.category === "milestone");
      const dates = events.filter(e => e.category === "date");
      const positiveEvents = events.filter(e => e.sentiment === "positive");

      const stageNames = ["Pre-Contact", "Initial Contact", "Building Rapport", "Emotional Connection", "Defining", "Committed"];

      // At this point crushInfo is guaranteed to exist (we returned early if missing)
      return {
        content: [{
          type: "text",
          text: `## Journey with ${crushInfo!.name}

**Current Stage:** ${stats.stage} - ${stageNames[stats.stage]}
**Total Events:** ${events.length}
**Milestones:** ${milestones.length}
**Dates:** ${dates.length}
**Positive Ratio:** ${((positiveEvents.length / events.length) * 100).toFixed(0)}%
**Momentum:** ${stats.momentum}`
        }],
        structuredContent: {
          hasData: true,
          crushName: crushInfo!.name,
          stats: {
            stage: stats.stage,
            closeness: stats.closeness,
            trust: stats.trust,
            romanticInterest: stats.romanticInterest,
            momentum: stats.momentum
          },
          eventsByMonth,
          milestones: milestones.map(m => ({ date: m.date, description: m.description })),
          dates: dates.map(d => ({ date: d.date, description: d.description })),
          totalEvents: events.length
        }
      };
    }
  );

  // Tool: Weekly Summary
  server.registerTool(
    "get_weekly_summary",
    {
      title: "Weekly Summary",
      description: "Get a summary of the past week's events, progress, and recommendations.",
      inputSchema: {},
    },
    async () => {
      const events = await readEvents();
      const crushInfo = await readCrushInfo();
      const persona = await readPersona();
      const stats = await calculateStats();
      const ctx = await getContextSummary();

      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const thisWeek = events.filter(e => new Date(e.date) >= weekAgo);
      const lastWeek = events.filter(e => {
        const d = new Date(e.date);
        const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
        return d >= twoWeeksAgo && d < weekAgo;
      });

      const thisWeekPositive = thisWeek.filter(e => e.sentiment === "positive").length;
      const thisWeekNegative = thisWeek.filter(e => e.sentiment === "negative").length;
      const lastWeekPositive = lastWeek.filter(e => e.sentiment === "positive").length;

      let weekComparison = "stable";
      if (thisWeekPositive > lastWeekPositive) weekComparison = "improving";
      else if (thisWeekPositive < lastWeekPositive) weekComparison = "declining";

      const stageNames = ["Pre-Contact", "Initial Contact", "Building Rapport", "Emotional Connection", "Defining", "Committed"];

      return {
        content: [{
          type: "text",
          text: `## Weekly Summary: ${crushInfo?.name || "Your Journey"}

**Period:** Last 7 days

### This Week's Activity
- Events recorded: ${thisWeek.length}
- Positive: ${thisWeekPositive}
- Negative: ${thisWeekNegative}
- Compared to last week: ${weekComparison}

### Events
${thisWeek.map(e => `- ${e.date}: ${e.description} (${e.sentiment})`).join("\n") || "No events this week"}

### Current Status
- **Stage:** ${stats.stage} - ${stageNames[stats.stage]}
- **Closeness:** ${stats.closeness}/100
- **Trust:** ${stats.trust}/100
- **Momentum:** ${stats.momentum}

### Her Profile Reminder
- Communication: ${persona?.communicationStyle?.expressionStyle || "Unknown"}
- Love Language: ${persona?.loveLanguageHints?.join(", ") || "Unknown"}
- Values: ${persona?.inferredValues?.join(", ") || "Unknown"}

---
Now provide:
1. Analysis of this week's progress
2. What went well
3. Areas for improvement
4. 2-3 specific action items for next week
5. Encouragement based on the momentum${ctx.text}`
        }],
        structuredContent: {
          thisWeek: { count: thisWeek.length, positive: thisWeekPositive, negative: thisWeekNegative },
          lastWeek: { count: lastWeek.length, positive: lastWeekPositive },
          comparison: weekComparison,
          stats,
          events: thisWeek,
          ...ctx.data
        }
      };
    }
  );

  return server;
}

// ============================================================================
// EXPRESS APP SETUP
// ============================================================================

const app = express();
app.use(express.json());

// CORS - Allow all origins, expose Mcp-Session-Id header
app.use(cors({
  origin: "*",
  exposedHeaders: ["Mcp-Session-Id"]
}));

// Map to store transports by session ID
const transports: Record<string, StreamableHTTPServerTransport> = {};

// ============================================================================
// MCP ENDPOINTS
// ============================================================================

// POST /mcp - Handle JSON-RPC requests
app.post("/mcp", async (req: Request, res: Response) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined;
  console.log(sessionId ? `MCP request for session: ${sessionId}` : "New MCP request");

  try {
    let transport: StreamableHTTPServerTransport;

    if (sessionId && transports[sessionId]) {
      // Reuse existing transport
      transport = transports[sessionId];
    } else if (!sessionId && isInitializeRequest(req.body)) {
      // New initialization request with resumability support
      const eventStore = new InMemoryEventStore();
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        eventStore, // Enable resumability
        onsessioninitialized: (sid) => {
          console.log(`Session initialized: ${sid}`);
          transports[sid] = transport;
        }
      });

      // Cleanup on close
      transport.onclose = () => {
        const sid = transport.sessionId;
        if (sid && transports[sid]) {
          console.log(`Session closed: ${sid}`);
          delete transports[sid];
        }
      };

      // Connect server to transport
      const server = createMcpServer();
      await server.connect(transport);

      await transport.handleRequest(req, res, req.body);
      return;
    } else {
      // Invalid request
      res.status(400).json({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Bad Request: No valid session ID" },
        id: null
      });
      return;
    }

    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP POST error:", error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: null
      });
    }
  }
});

// GET /mcp - Handle SSE streams (with resumability support)
app.get("/mcp", async (req: Request, res: Response) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined;

  if (!sessionId || !transports[sessionId]) {
    res.status(400).send("Invalid or missing session ID");
    return;
  }

  // Check for Last-Event-ID header for resumability
  const lastEventId = req.headers["last-event-id"] as string | undefined;
  if (lastEventId) {
    console.log(`Client reconnecting with Last-Event-ID: ${lastEventId}`);
  } else {
    console.log(`SSE stream for session: ${sessionId}`);
  }

  const transport = transports[sessionId];
  await transport.handleRequest(req, res);
});

// DELETE /mcp - Handle session termination
app.delete("/mcp", async (req: Request, res: Response) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined;

  if (!sessionId || !transports[sessionId]) {
    res.status(400).send("Invalid or missing session ID");
    return;
  }

  console.log(`Session termination: ${sessionId}`);
  const transport = transports[sessionId];
  await transport.handleRequest(req, res);
});

// ============================================================================
// STATIC FILES
// ============================================================================

app.use("/widget", express.static(join(process.cwd(), "widget")));

app.get("/", (req: Request, res: Response) => {
  res.sendFile(join(process.cwd(), "widget", "index.html"));
});

// ============================================================================
// START SERVER
// ============================================================================

app.listen(PORT, () => {
  console.log(`Love Companion MCP Server on http://localhost:${PORT}`);
  console.log(`  MCP: POST/GET/DELETE http://localhost:${PORT}/mcp`);
  console.log(`  Widget: http://localhost:${PORT}/`);
});

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\nShutting down...");
  for (const sessionId in transports) {
    try {
      console.log(`Closing session: ${sessionId}`);
      await transports[sessionId].close();
      delete transports[sessionId];
    } catch (error) {
      console.error(`Error closing ${sessionId}:`, error);
    }
  }
  console.log("Done");
  process.exit(0);
});
