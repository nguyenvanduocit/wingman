# Kỹ Thuật Reverse Prompting Thông Qua MCP

## Khái Niệm Cốt Lõi

**Reverse Prompting** (Prompt Ngược) là kỹ thuật điều khiển AI behavior bằng cách **buộc AI phải làm việc TRƯỚC KHI gọi tool**, thông qua schema field descriptions.

### Điểm Mấu Chốt

**KHÔNG PHẢI** return instructions sau khi gọi tool.
**MÀ LÀ** yêu cầu AI phân tích trong schema fields TRƯỚC khi gọi tool.

```
┌─────────────────────────────────────────────────────────────────┐
│                    TRUYỀN THỐNG                                 │
├─────────────────────────────────────────────────────────────────┤
│  User Input → AI gọi tool(rawData) → Code xử lý → Output        │
│                                                                 │
│  AI chỉ pass data thô, code phải làm mọi thứ                   │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    REVERSE PROMPTING (SAI)                      │
├─────────────────────────────────────────────────────────────────┤
│  AI gọi tool(rawData) → Tool return instructions → AI xử lý    │
│                                                                 │
│  Tool response hướng dẫn AI làm gì tiếp theo                   │
│  ❌ AI vẫn chỉ là "caller" ban đầu                             │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                    REVERSE PROMPTING (ĐÚNG)                     │
├─────────────────────────────────────────────────────────────────┤
│  AI đọc schema → AI PHẢI phân tích để fill fields → gọi tool   │
│                                                                 │
│  Schema descriptions YÊU CẦU AI làm việc trước                 │
│  ✅ AI "do the work" TRƯỚC KHI gọi tool                        │
└─────────────────────────────────────────────────────────────────┘
```

---

## Ví Dụ Từ Sequential-Thinking MCP

### Schema-Embedded Guidance

```typescript
inputSchema: {
  thought: z.string().describe("Your current thinking step"),
  nextThoughtNeeded: z.boolean().describe(
    "Whether another thinking step is needed. Set false only when fully resolved."
  ),
  isRevision: z.boolean().optional().describe(
    "True if reconsidering a previous thought. Use when you realize earlier reasoning was flawed."
  )
}
```

**Kỹ thuật:** Mỗi field description **YÊU CẦU AI PHÂN TÍCH** trước khi có thể điền giá trị.

---

## Kỹ Thuật Đúng: Schema Fields As Analysis Requirements

### Thay vì chỉ mô tả data type...

```typescript
// ❌ SAI - AI chỉ cần pass raw data
const schema = {
  conversation: z.string().describe("The conversation text")
}
```

### ...yêu cầu AI phân tích trong field description

```typescript
// ✅ ĐÚNG - AI PHẢI phân tích để fill field này
const schema = {
  detectedTone: z.enum(["warm", "cold", "neutral", "playful", "distant", "flirty"])
    .describe("Analyze the crush's tone in this conversation. Consider word choice, punctuation, emoji usage, and overall vibe."),

  engagementLevel: z.enum(["high", "medium", "low"])
    .describe("Assess engagement level: HIGH = asking questions, elaborating. MEDIUM = responding but not initiating. LOW = short replies, minimal effort."),

  interestSignals: z.array(z.enum([
    "asking_questions",
    "extending_conversation",
    "quick_responses",
    "making_plans",
    "sharing_personal"
  ])).describe("Identify ALL interest signals present. Select all that apply based on evidence.")
}
```

### Kết quả: AI phải suy nghĩ TRƯỚC KHI gọi tool

```
User: "Cô ấy trả lời 'ok thôi, mai đi' 😊"

AI suy nghĩ:
- detectedTone: phải xem tone... "ok thôi" ngắn gọn nhưng có emoji → "neutral" hay "playful"?
- engagementLevel: trả lời ngắn, không hỏi thêm → "low"
- interestSignals: đồng ý đi → "making_plans"? nhưng không elaborate...

AI gọi: analyze_conversation({
  rawConversation: "ok thôi, mai đi 😊",
  detectedTone: "neutral",
  engagementLevel: "low",
  interestSignals: ["making_plans"],
  flags: [{type: "yellow", observation: "Short reply despite agreeing"}]
})
```

---

## Implementation Trong Love Companion

### Tools Đã Implement

#### Tool 1: `analyze_conversation`

**Schema buộc AI phân tích TRƯỚC:**

```typescript
inputSchema: {
  rawConversation: z.string().describe("The exact conversation/message"),

  // AI PHẢI phân tích để fill các fields này:
  detectedTone: z.enum(["warm", "cold", "neutral", "playful", "distant", "flirty", "formal", "mixed"])
    .describe("Analyze the crush's tone"),

  engagementLevel: z.enum(["high", "medium", "low"])
    .describe("Assess engagement level"),

  interestSignals: z.array(z.enum([
    "asking_questions", "extending_conversation", "quick_responses",
    "using_name", "remembering_details", "making_plans",
    "playful_teasing", "sharing_personal", "initiating_contact", "none_detected"
  ])).describe("Identify ALL interest signals present"),

  flags: z.array(z.object({
    type: z.enum(["red", "yellow", "green"]),
    observation: z.string()
  })).describe("Identify flags"),

  userFeeling: z.string().optional()
}
```

**Handler nhận analyzed data, tự động lưu event:**

```typescript
async ({ rawConversation, detectedTone, engagementLevel, interestSignals, flags, userFeeling }) => {
  // Data đã được AI phân tích - chỉ cần lưu và return context
  const greenFlags = flags.filter(f => f.type === "green").length;
  const redFlags = flags.filter(f => f.type === "red").length;
  const sentiment = greenFlags > redFlags ? "positive" : redFlags > greenFlags ? "negative" : "neutral";

  // Auto-save event
  await addEvent({
    id: crypto.randomUUID(),
    description: `Conversation: ${detectedTone} tone, ${engagementLevel} engagement`,
    date: new Date().toISOString().split("T")[0],
    category: "conversation",
    sentiment,
    createdAt: new Date().toISOString(),
  });

  // Return summary + context cho AI formulate advice
  return {
    content: [{
      type: "text",
      text: `## Analysis Recorded
- Tone: ${detectedTone}
- Engagement: ${engagementLevel}
- Signals: ${interestSignals.join(", ")}
- Flags: ${flags.map(f => `${f.type}: ${f.observation}`).join("; ")}

Now provide user with interpretation and advice.`
    }]
  };
}
```

#### Tool 2: `build_crush_profile`

**Schema yêu cầu AI đánh giá nhiều dimensions:**

```typescript
inputSchema: {
  communicationStyle: z.object({
    messageLength: z.enum(["detailed", "medium", "brief"]),
    responseSpeed: z.enum(["fast", "moderate", "slow"]),
    initiationPattern: z.enum(["initiator", "responder", "balanced"]),
    expressionStyle: z.enum(["emoji_heavy", "minimal_emoji", "formal", "casual", "playful"])
  }).describe("Analyze her communication patterns"),

  emotionalPattern: z.object({
    opennessLevel: z.enum(["very_open", "somewhat_open", "guarded", "very_guarded"]),
    attachmentHints: z.enum(["secure", "anxious", "avoidant", "fearful", "unclear"]).optional()
  }).describe("Based on how she shares feelings"),

  inferredValues: z.array(z.enum([
    "career_focused", "family_oriented", "social_butterfly", "personal_growth",
    "adventure_seeking", "stability_seeking", "independence", "togetherness"
  ])).describe("What does she seem to value?"),

  loveLangaugeHints: z.array(z.enum([
    "words_of_affirmation", "quality_time", "acts_of_service", "gifts", "physical_touch", "unclear"
  ])).describe("What's her likely love language?"),

  specificObservations: z.array(z.string())
}
```

#### Tool 3: `check_relationship_stage`

**Schema yêu cầu AI tự đánh giá stage + evidence:**

```typescript
inputSchema: {
  assessedStage: z.enum([
    "0_pre_contact", "1_initial_contact", "2_building_rapport",
    "3_emotional_connection", "4_defining", "5_committed"
  ]).describe("Based on interaction history"),

  stageEvidence: z.array(z.string()).describe("List 2-4 pieces of evidence"),

  progressionBlockers: z.array(z.string()).optional()
    .describe("What's preventing progression?"),

  recommendedActions: z.array(z.string())
    .describe("List 2-3 specific next steps")
}
```

---

## Key Techniques Summary

### 1. Schema Fields = Analysis Requirements

```typescript
// ❌ Mô tả data type
mood: z.string().describe("The mood")

// ✅ Yêu cầu AI phân tích
detectedTone: z.enum(["warm", "cold", ...])
  .describe("Analyze the crush's tone. Consider word choice, punctuation, emoji...")
```

### 2. Structured Enums Force Decision

```typescript
// AI PHẢI chọn 1 trong các options = phải suy nghĩ
engagementLevel: z.enum(["high", "medium", "low"])
  .describe("HIGH = asking questions, elaborating. MEDIUM = responding. LOW = short replies.")
```

### 3. Array Fields = Checklist Analysis

```typescript
// AI phải review từng item và decide có/không
interestSignals: z.array(z.enum([
  "asking_questions",
  "extending_conversation",
  "making_plans",
  ...
])).describe("Identify ALL signals present based on evidence")
```

### 4. Nested Objects = Multi-Dimension Analysis

```typescript
// AI phải fill nhiều fields = deeper analysis
communicationStyle: z.object({
  messageLength: z.enum([...]),
  responseSpeed: z.enum([...]),
  initiationPattern: z.enum([...]),
  expressionStyle: z.enum([...])
}).describe("Analyze her communication patterns")
```

### 5. Tool Handler = Validation + Context

Handler không xử lý logic, chỉ:
- Validate data đã được AI phân tích
- Auto-save results (events, profile updates)
- Return additional context cho AI formulate response

---

## Flow Comparison

### Truyền thống:
```
User: "cô ấy nói ok"
→ AI gọi: analyze_conversation({text: "ok"})
→ Code xử lý: detect tone, engagement, signals...
→ Return: "Tone: neutral, Engagement: low..."
→ AI đọc kết quả và tổng hợp
```

### Reverse Prompting:
```
User: "cô ấy nói ok"
→ AI đọc schema, thấy cần: tone, engagement, signals, flags
→ AI suy nghĩ: "ok" = neutral tone, low engagement, no signals...
→ AI gọi: analyze_conversation({
    rawConversation: "ok",
    detectedTone: "neutral",
    engagementLevel: "low",
    interestSignals: ["none_detected"],
    flags: [{type: "yellow", observation: "Very short response"}]
  })
→ Tool saves event, returns context
→ AI formulate advice based on ITS OWN analysis
```

---

## Lợi Ích

1. **AI does the heavy lifting** - Không cần code AI logic phức tạp
2. **Type-safe analysis** - Enums/schemas enforce structured thinking
3. **Auto-documentation** - Schema = spec của analysis requirements
4. **Iterative** - Dễ thêm/bớt analysis dimensions qua schema changes
5. **Transparent** - AI's analysis visible trong tool call parameters

## Trade-offs

1. **AI must be capable** - Phụ thuộc vào model's reasoning ability
2. **Longer tool calls** - More parameters = more tokens
3. **Less deterministic** - AI có thể analyze khác nhau cho cùng input

---

## Sources

- [Sequential Thinking MCP Server](https://github.com/modelcontextprotocol/servers/tree/main/src/sequentialthinking)
- [MCP Server Documentation](https://mcpservers.org/servers/modelcontextprotocol/sequentialthinking)
