# Launchpad

A personal AI tutor for engineers. Tell it a topic, get a learning module,
practice problems, and a skill graph that grows visually as you learn.

Built with **NestJS, Next.js, TypeScript, React Flow, AWS Lambda, DynamoDB,
SQS, AWS CDK**, and the **Anthropic Claude API**.

## How it works

1. You enter a topic — anything from "AWS Lambda cold starts" to "binary search trees"
2. AI generates a learning module (markdown article with code examples)
3. AI generates 2-3 practice problems for that topic
4. You read the module, attempt the problems, submit your solutions
5. AI assesses your solutions and updates your topic confidence
6. When you're ready, AI suggests adjacent topics — they appear as new nodes
   in your skill graph, connected to what you just learned
7. The graph visualization shows your growing knowledge; nodes fade visually
   if you haven't practiced in a while

## Quickstart

```bash
npm run docker:up                    # start DynamoDB Local
npm install                          # install all workspaces
cd apps/api && npx ts-node scripts/create-table.ts && cd ../..
npm run dev:api                      # terminal 1 (port 3001)
npm run dev:web                      # terminal 2 (port 3000)
```

Open http://localhost:3000, click "Learn something new", type any topic.
You'll get a mocked module + problems back. Submit a solution, mark the topic
done, and watch your graph grow.

## Architecture

```
[Browser] -> [Next.js / Vercel]  -> [API Gateway] -> [NestJS / Lambda]
                                                         |
                                                         v
                                              [SQS / module generation]
                                                         |
                                                         v
                                              [Worker Lambda] -> [Anthropic API]
                                                         |
                                                         v
                                                   [DynamoDB]
```

DynamoDB single-table design — five record types under one partition:

```
PK              SK                        meaning
USER#default    TOPIC#<slug>              a skill node in the graph
USER#default    MODULE#<topicSlug>        the generated learning content
USER#default    PROBLEM#<topicSlug>#<n>   a practice problem
USER#default    SUBMISSION#<id>           a user's attempted solution
USER#default    EDGE#<from>#<to>          a connection between two topics
```

One partition query returns the user's entire graph state.

## Phases

- [x] **Phase 1** — Local end-to-end with mocked AI
- [ ] **Phase 2** — Real Anthropic API integration
- [ ] **Phase 3** — AWS deployment via CDK

See `PLAN.md` for the full plan.
