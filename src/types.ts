export type ZodiacSign = "aries" | "taurus" | "gemini" | "cancer" | "leo" | "virgo" | "libra" | "scorpio" | "sagittarius" | "capricorn" | "aquarius" | "pisces";

export type CrushInfo = {
    name_slug: string;
    name: string;
    age: number;
    job: string;
    birthday?: string;      // ISO date or MM-DD
    zodiacSign?: ZodiacSign;
};

export type UserInfo = {
    name?: string;
    birthday?: string;
    zodiacSign?: ZodiacSign;
};

export type CommunicationStyle = {
    messageLength: "detailed" | "medium" | "brief";
    responseSpeed: "fast" | "moderate" | "slow";
    initiationPattern: "initiator" | "responder" | "balanced";
    expressionStyle: "emoji_heavy" | "minimal_emoji" | "formal" | "casual" | "playful";
};

export type EmotionalPattern = {
    opennessLevel: "very_open" | "somewhat_open" | "guarded" | "very_guarded";
    attachmentHints?: "secure" | "anxious" | "avoidant" | "fearful" | "unclear";
};

export type Persona = {
    crushId: string;
    communicationStyle?: CommunicationStyle;
    emotionalPattern?: EmotionalPattern;
    inferredValues: string[];
    loveLanguageHints: string[];
    observations: string[];
    redFlags: string[];
    greenFlags: string[];
    updatedAt: string;
};

export type RelationshipStats = {
    closeness: number;        // 0-100
    trust: number;            // 0-100
    romanticInterest: number; // 0-100
    momentum: "rising" | "stable" | "falling";
    stage: number;            // 0-5
    lastUpdated: string;
};

export type Event = {
    id: string;
    description: string;
    date: string; // ISO date string - when the event happened
    category: "interaction" | "milestone" | "conflict" | "gift" | "date" | "conversation" | "feeling" | "other";
    sentiment: "positive" | "negative" | "neutral";
    createdAt: string; // ISO timestamp - when this was recorded
};

export type ToolResult = {
    content: { type: string; text: string }[];
    structuredContent?: Record<string, unknown>;
    _meta?: Record<string, unknown>;
};