# Love Companion MCP - Product Document

## Vision

**Một "bộ nhớ thứ hai" và "cố vấn tình cảm" cho những người thiếu kinh nghiệm trong chuyện tình cảm.**

Love Companion là một MCP server hoạt động như tiềm thức và trí nhớ có tổ chức cho AI, giúp AI hiểu sâu về mối quan hệ đang phát triển giữa người dùng và crush của họ, từ đó đưa ra những lời khuyên phù hợp với ngữ cảnh.

---

## Problem Statement

### Vấn đề của người dùng
- **Thiếu kinh nghiệm**: Không biết cách tiếp cận, tán tỉnh, hoặc đọc tín hiệu từ người mình thích
- **Quên chi tiết quan trọng**: Qua nhiều cuộc trò chuyện, nhiều ngày, dễ quên những sự kiện, chi tiết quan trọng
- **Không có người để hỏi**: Không có bạn bè có kinh nghiệm để xin lời khuyên
- **Khó hiểu đối phương**: Không biết cách phân tích tính cách, sở thích, hành vi của crush

### Vấn đề của AI (ChatGPT)
- **Không có bộ nhớ dài hạn**: Mỗi cuộc trò chuyện mới, AI quên hết context trước đó
- **Không có kiến thức chuyên môn**: Thiếu knowledge về zodiac traits, occupation patterns
- **Không track được progress**: Không biết mối quan hệ đang ở đâu, đã tiến triển như thế nào

---

## Target Users

**Primary**: Nam giới 18-35 tuổi, ít kinh nghiệm trong tình cảm, đang muốn chinh phục một người con gái cụ thể.

**Characteristics**:
- Introvert, ngại giao tiếp
- Logical thinkers (engineers, developers, etc.)
- Cần guidance có hệ thống, không thích advice chung chung
- Sẵn sàng đầu tư thời gian dài (weeks/months) cho mối quan hệ

---

## Core Concepts

### 1. Crush Profile
Thông tin cơ bản về người mà user đang theo đuổi:
- **Basic Info**: Tên, tuổi, nghề nghiệp
- **Birthday → Zodiac**: Ngày sinh để xác định cung hoàng đạo
- **Occupation Traits**: Đặc điểm tính cách dựa trên nghề nghiệp

### 2. Persona (Bức phác thảo)
Profile tính cách được xây dựng dần qua thời gian:
- **Seed Traits**: Tính cách dự đoán từ zodiac + occupation (baseline)
- **Observed Traits**: Tính cách quan sát được qua các sự kiện thực tế
- **Confirmed/Contradicted**: Những traits đã được xác nhận hoặc bác bỏ

### 3. Events (Sự kiện)
Mọi tương tác, milestone trong hành trình:
- **Categories**: interaction, milestone, conflict, gift, date, conversation, feeling, other
- **Sentiment**: positive, negative, neutral
- **Context**: Hoàn cảnh, chi tiết cụ thể

### 4. Relationship Stats
Các chỉ số đánh giá tiến triển mối quan hệ:
- **Closeness**: Mức độ thân thiết (0-100)
- **Trust**: Mức độ tin tưởng (0-100)
- **Romantic Interest**: Dấu hiệu quan tâm lãng mạn từ crush (0-100)
- **Momentum**: Mối quan hệ đang tiến hay lùi

---

## Knowledge Base

### Zodiac Personality Traits

| Cung | Core Traits | Love Language | Red Flags to Avoid |
|------|-------------|---------------|-------------------|
| Aries (21/3-19/4) | Nhiệt huyết, thích thử thách, nóng tính | Thích được chinh phục, ghét nhàm chán | Đừng quá passive, đừng chậm chạp |
| Taurus (20/4-20/5) | Ổn định, thực tế, bướng bỉnh | Cần an toàn, thích romantic gestures | Đừng vội vàng, đừng không đáng tin |
| Gemini (21/5-20/6) | Linh hoạt, tò mò, hay thay đổi | Cần stimulation trí tuệ, ghét boring | Đừng nhàm chán, đừng possessive |
| Cancer (21/6-22/7) | Nhạy cảm, chu đáo, protective | Cần emotional security, family-oriented | Đừng lạnh lùng, đừng unreliable |
| Leo (23/7-22/8) | Tự tin, generous, cần attention | Thích được ngưỡng mộ, loyal | Đừng ignore, đừng criticize publicly |
| Virgo (23/8-22/9) | Perfectionist, analytical, helpful | Thích thoughtful gestures, detail-oriented | Đừng messy, đừng unreliable |
| Libra (23/9-22/10) | Hài hòa, romantic, indecisive | Thích romance, beauty, fairness | Đừng aggressive, đừng crude |
| Scorpio (23/10-21/11) | Intense, loyal, secretive | Cần deep connection, all-or-nothing | Đừng nông cạn, đừng betray trust |
| Sagittarius (22/11-21/12) | Adventurous, optimistic, blunt | Thích freedom, adventure, humor | Đừng clingy, đừng boring |
| Capricorn (22/12-19/1) | Ambitious, disciplined, reserved | Respect achievements, patient love | Đừng lazy, đừng unstable |
| Aquarius (20/1-18/2) | Independent, unique, detached | Values friendship first, intellectual | Đừng conventional, đừng clingy |
| Pisces (19/2-20/3) | Dreamy, empathetic, artistic | Romantic gestures, emotional depth | Đừng harsh, đừng insensitive |

### Occupation Personality Patterns

| Occupation | Typical Traits | Communication Style | Approach Tips |
|------------|----------------|--------------------|--------------|
| Engineer/Developer | Logical, introverted, problem-solver | Direct, fact-based | Be clear, avoid drama, appreciate their logic |
| Designer/Artist | Creative, emotional, aesthetic | Visual, expressive | Appreciate their work, be unique |
| Doctor/Nurse | Caring, busy, responsible | Empathetic but time-limited | Respect their schedule, show you care about health |
| Teacher | Patient, nurturing, structured | Educational, guiding | Show eagerness to learn, be respectful |
| Journalist/Writer | Curious, sharp, observant | Probing, articulate | Be interesting, have stories, be authentic |
| Business/Sales | Ambitious, social, goal-oriented | Persuasive, confident | Match their energy, show ambition |
| Lawyer | Analytical, argumentative, detail-oriented | Precise, logical | Be clear, don't be wishy-washy |
| Accountant/Finance | Detail-oriented, cautious, stable | Data-driven, risk-averse | Be reliable, show stability |

---

## MCP Tools

### Current Tools

#### 1. `update_crush_information`
Cập nhật thông tin cơ bản về crush.
```
Input: { name, age, job, birthday? }
Output: Confirmation message
Side effect: Auto-calculate zodiac sign from birthday
```

#### 2. `get_crush_information`
Lấy thông tin crush + seed personality.
```
Input: {}
Output: { basicInfo, zodiacTraits, occupationTraits }
```

#### 3. `record_event`
Ghi lại sự kiện trong hành trình.
```
Input: { description, date, category, sentiment }
Output: Event confirmation
Side effect: May update relationship stats
```

#### 4. `get_events`
Lấy danh sách sự kiện, có filter.
```
Input: { category?, sentiment?, limit? }
Output: Event[]
```

#### 5. `relationship_stats_widget`
Hiển thị widget stats với dữ liệu.
```
Input: { partnerId? }
Output: Widget + stats data
```

### Proposed New Tools

#### 6. `get_zodiac_profile`
Lấy detailed profile về một cung hoàng đạo.
```
Input: { zodiacSign } or { birthday }
Output: { traits, loveLanguage, compatibleSigns, redFlags, approachTips }
```

#### 7. `get_occupation_profile`
Lấy personality insights từ nghề nghiệp.
```
Input: { occupation }
Output: { typicalTraits, communicationStyle, approachTips }
```

#### 8. `update_persona_trait`
Thêm/cập nhật observed trait vào persona.
```
Input: { trait, evidence, confirmed: boolean }
Output: Updated persona
```

#### 9. `get_persona`
Lấy full persona profile (seed + observed).
```
Input: {}
Output: { seedTraits, observedTraits, confirmedTraits, contradictedTraits }
```

#### 10. `analyze_situation`
Phân tích một tình huống cụ thể với full context.
```
Input: { situation, question }
Output: Analysis với context từ persona + events + stats
```

---

## Data Model

```typescript
interface CrushInfo {
  name: string;
  name_slug: string;
  age: number;
  job: string;
  birthday?: string;        // ISO date
  zodiacSign?: ZodiacSign;  // Auto-calculated
}

interface Event {
  id: string;
  description: string;
  date: string;
  category: EventCategory;
  sentiment: Sentiment;
  createdAt: string;
  tags?: string[];          // Auto-extracted keywords
}

interface PersonaTrait {
  trait: string;
  source: 'zodiac' | 'occupation' | 'observed';
  evidence?: string;        // Event ID or description
  confidence: number;       // 0-1
  confirmed?: boolean;      // null = unconfirmed
}

interface RelationshipStats {
  closeness: number;        // 0-100
  trust: number;            // 0-100
  romanticInterest: number; // 0-100 (estimated from crush's behavior)
  momentum: 'rising' | 'stable' | 'falling';
  lastUpdated: string;
  milestones: string[];     // Key achievements
}

interface Persona {
  crushId: string;
  seedTraits: PersonaTrait[];     // From zodiac + occupation
  observedTraits: PersonaTrait[]; // From events
  summary?: string;               // AI-generated summary
}
```

---

## User Journey

### Phase 1: Setup (Day 1)
```
User: "Tao đang thích một cô tên Linh, 24 tuổi, làm designer"
AI: [calls update_crush_information]
AI: "Tao đã lưu thông tin về Linh. Cô ấy sinh ngày nào vậy?"
User: "15/8/1999"
AI: [calls update_crush_information with birthday]
AI: "Linh là cung Sư Tử - người Leo thường tự tin, thích được chú ý,
     và rất loyal. Là designer thì cô ấy có thể creative, có eye
     for aesthetics. Mày nên..."
```

### Phase 2: Event Tracking (Ongoing)
```
User: "Hôm nay gặp Linh ở công ty, cô ấy chủ động hỏi tao ăn trưa chưa"
AI: [calls record_event: category=interaction, sentiment=positive]
AI: "Đây là dấu hiệu tốt đấy! Leo thường không chủ động với người
     họ không quan tâm. Tao ghi nhận event này. Mày có reply gì không?"
```

### Phase 3: Persona Building
```
AI: [After several events, calls update_persona_trait]
AI: "Qua mấy sự kiện gần đây, tao thấy Linh có vẻ introverted hơn
     so với typical Leo. Cô ấy thích 1-1 conversations hơn group
     settings. Tao đã update persona."
```

### Phase 4: Advice & Analysis
```
User: "Linh không rep tin nhắn 2 ngày rồi, có phải cô ấy ghét tao không?"
AI: [calls get_events, get_persona, relationship_stats_widget]
AI: "Nhìn vào history, lần trước cô ấy cũng slow reply khi deadline
     gấp (designer mà). Stats cho thấy momentum vẫn positive.
     Tao nghĩ mày nên đợi, đừng double text..."
```

---

## Success Metrics

1. **User Retention**: Users return across multiple days/weeks
2. **Event Volume**: Average events recorded per user
3. **Advice Quality**: User feedback on advice helpfulness
4. **Relationship Progress**: Users report positive outcomes

---

## Technical Architecture

```
┌─────────────────┐     ┌─────────────────┐
│   ChatGPT UI    │────▶│  MCP Protocol   │
└─────────────────┘     └────────┬────────┘
                                 │
                        ┌────────▼────────┐
                        │ Love Companion  │
                        │   MCP Server    │
                        └────────┬────────┘
                                 │
        ┌────────────────────────┼────────────────────────┐
        │                        │                        │
┌───────▼───────┐    ┌───────────▼───────────┐    ┌───────▼───────┐
│  Repository   │    │    Knowledge Base     │    │    Widget     │
│  (JSON files) │    │  (Zodiac/Occupation)  │    │   (Stats UI)  │
└───────────────┘    └───────────────────────┘    └───────────────┘
```

---

## Roadmap

### v0.1 (Current)
- [x] Basic crush info CRUD
- [x] Event recording
- [x] Stats widget

### v0.2 (Next)
- [ ] Birthday → Zodiac auto-detection
- [ ] Zodiac traits knowledge base
- [ ] Occupation traits knowledge base
- [ ] Persona model

### v0.3 (Future)
- [ ] Relationship stats auto-calculation from events
- [ ] Contextual advice with full history
- [ ] Compatibility analysis
- [ ] Red flag detection
