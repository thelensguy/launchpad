# Launchpad — Project Plan (v4)

> A personal AI tutor that generates learning modules, creates practice problems,
> assesses your work, and grows a visual skill graph as you learn.

## What it does

You tell Launchpad a topic you want to learn ("AWS Lambda cold starts",
"PostgreSQL indexing", "binary search trees"). Launchpad:

1. Generates a learning module — a structured article with code examples
2. Generates 2-3 practice problems specific to that topic
3. Assesses your submitted solutions with AI feedback
4. Adds the topic to your skill graph as an unlocked node
5. Suggests 3-5 adjacent topics to learn next, aware of what you already know
6. Visualizes the graph so you can see what you know and what's nearby

The graph is the centerpiece. Nodes fade visually if you haven't practiced
recently — your graph tells you not just what you know, but what's getting rusty.

## Tech stack

| Layer | Choice |
|---|---|
| Backend | NestJS + TypeScript |
| Frontend | Next.js + TypeScript + Tailwind + shadcn/ui |
| Graph viz | React Flow (Xyflow) |
| Database | DynamoDB (single-table design) |
| Compute | AWS Lambda |
| Async | AWS SQS |
| Infrastructure | AWS CDK in TypeScript |
| LLM | Anthropic Claude API |
| Local dev | Docker Compose + DynamoDB Local |
| Tests | Jest |

## Data model

Single-table DynamoDB design with five record types under one user partition:

```
PK              SK                        attributes
USER#default    TOPIC#<slug>              title, status, lastPracticedAt, confidenceScore, createdAt
USER#default    MODULE#<topicSlug>        topic, content (markdown), generatedAt
USER#default    PROBLEM#<topicSlug>#<n>   topic, problem, expectedConcepts[], difficulty
USER#default    SUBMISSION#<id>           topic, problemId, solution, feedback, score, createdAt
USER#default    EDGE#<from>#<to>          fromTopic, toTopic, type, createdAt
```

One partition query returns the user's entire graph state.

## Build phases

### Phase 1 — Local end-to-end, mocked AI (weekend 1)

- Monorepo + Docker Compose + DynamoDB Local
- NestJS endpoints: learn topic, submit solution, get graph, suggest adjacencies
- Next.js pages: learn input, topic detail, graph view
- React Flow graph with opacity-based fading
- All AI responses mocked but believable

### Phase 2 — Real AI integration (weekend 2)

- Module generation prompt (long markdown)
- Problem generation prompt (structured JSON)
- Assessment prompt (feedback + score)
- Adjacency prompt (graph-aware)
- Zod validation on all AI outputs
- Real loading states (modules take 10-20s to generate)

### Phase 3 — AWS deployment (weekends 3-4)

- CDK stack with Lambda + DynamoDB + SQS + API Gateway
- Module generation moves to async via SQS worker
- Deploy NestJS to Lambda, Next.js to Vercel
- Rate limiting before public sharing

## Cost estimate

- Phase 1-2 (local): $5-15 in Claude API usage for prompt iteration
- Phase 3 (AWS): ~$3-5/month free tier + ~$0.10 per topic learned

## Definition of done for resume

1. Live URL you can demo
2. Public GitHub repo with clean commits and real README
3. You've personally used it to learn at least 3 topics
