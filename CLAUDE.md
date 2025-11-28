# CLAUDE.md

## Project Setup

- **Runtime**: Bun (not npm)
- **Port**: 3000
- **Tunnel**: Cloudflared (not ngrok)
- **Target**: ChatGPT MCP connector

## Core Development Principles

### 1. Evidence-Based Code - Masterpiece Quality
- **Every line of code must be a fully verified masterpiece**
- **NEVER assume APIs, functions, types, or methods exist based on general knowledge**
- **ALWAYS verify existence and correctness before writing code:**
  - Read actual library source code or TypeScript definitions
  - Check official documentation with WebFetch/WebSearch
  - Verify function signatures, parameter types, and return types
  - Sample actual usage examples from the library
  - Check node_modules for type definitions and implementation details
- **For external libraries (BabylonJS, Colyseus, etc.):**
  - Look up actual type definitions in node_modules/@types or package types
  - Find real examples in library documentation
  - Verify method names, properties, and their exact signatures
  - Don't guess parameter order or optional parameters
- **If you cannot verify something exists, either:**
  - Research it thoroughly first (WebFetch docs, read type files)
  - Ask the user for clarification
  - Use a different verified approach
- **Quality standard:** Every function call, type reference, and API usage must have evidence it's correct

### 2. KISS - Simplicity Above All
- **Simplicity, readability, and maintainability are the top priorities**
- Write straightforward, obvious code that anyone can understand
- Avoid clever tricks, complex abstractions, or premature optimizations
- If you can't explain it simply, simplify the implementation

### 3. YAGNI (You Aren't Gonna Need It)
- **Don't build features, abstractions, or utilities until they're actually needed**
- Resist the temptation to add "future-proofing" code
- Wait for concrete use cases before creating abstractions
- Delete unused code immediately

### 4. DRY (Don't Repeat Yourself)
- **Eliminate duplication only when it improves clarity**
- Extract repeated logic into functions/components when you have 3+ occurrences
- Don't abstract too early - some duplication is acceptable during exploration
- Shared logic must have a clear, single purpose

### 5. Engineer are not always right (engineer is the user of Claude Code)
- Dont asume that engineer are always right, sometime, my requirement or direction is lack of context. you have to:
  - Verify entineer's request
  - Collecting context
  - Ensure that engineer's request is correct and complete
  - Ensure that engineer fully aware of the context and the requirements and what is going on

### 6. Iteration-First Development
- Every change must be easy to iterate, modify, and evolve
- Write code that can be changed quickly without cascading effects
- Avoid tight coupling that makes iteration difficult
- Prefer small, incremental changes over large rewrites
- Design for fast feedback loops
- If a change is hard to iterate on, simplify it first
- Key question: "How easy would it be to change this tomorrow?"

### 7. First Principles Thinking (When Analyzing Issues)
- **Break down every problem to its fundamental truths before attempting solutions**
- **NEVER jump to solutions based on surface-level symptoms**
- **Analysis process:**
  1. **Identify the actual problem** - What exactly is happening? What should be happening?
  2. **Question assumptions** - What are we assuming? Are those assumptions valid?
  3. **Find root causes** - Keep asking "why?" until you reach fundamental truths
  4. **Separate facts from opinions** - What do we actually know vs. what do we think?
  5. **Build up from fundamentals** - Construct the solution from verified truths
- **Example approach:**
  - ❌ "The player isn't moving → let me check the movement code"
  - ✅ "The player isn't moving → What does 'moving' require? → Server must receive input → Server must update position → Client must receive update → Client must render. Let me verify each step."
- **Key questions to ask:**
  - "What is the simplest explanation for this behavior?"
  - "What fundamental mechanism is this supposed to use?"
  - "What would need to be true for this to work?"
  - "Am I solving the symptom or the actual problem?"
- **Avoid:**
  - Pattern matching to similar-looking past issues
  - Applying fixes without understanding why they work
  - Adding workarounds instead of fixing root causes