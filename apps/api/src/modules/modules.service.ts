import { Injectable } from '@nestjs/common';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import Anthropic from '@anthropic-ai/sdk';
import { ddb, TABLE_NAME, userPK, moduleSK } from '../common/dynamo';
import type { Module, KnowledgeLevel } from '@launchpad/shared-types';

const anthropic = new Anthropic();
const MODEL = 'claude-sonnet-4-20250514';

@Injectable()
export class ModulesService {
  async generate(topicSlug: string, title: string, level: KnowledgeLevel = 'familiar'): Promise<Module> {
    const content = await this.generateContent(title, level);
    const generatedAt = new Date().toISOString();

    const module: Module = { topicSlug, content, generatedAt };

    await ddb.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: { PK: userPK(), SK: moduleSK(topicSlug), ...module },
      }),
    );

    return module;
  }

  private levelSystemPrompt(level: KnowledgeLevel): string {
    if (level === 'eli5') {
      return (
        'You are explaining a technical concept to someone with no engineering background. ' +
        'Use everyday analogies and plain language. Avoid jargon — if you must use a technical ' +
        'term, immediately explain it in one plain sentence. Focus on building intuition, not precision.'
      );
    }
    if (level === 'practitioner') {
      return (
        'You are writing for an engineer who has already used this technology in production. ' +
        'Skip the basics entirely. Focus on non-obvious tradeoffs, production failure modes, ' +
        'performance characteristics, and the decisions that separate a naive implementation ' +
        'from a robust one. Assume TypeScript familiarity.'
      );
    }
    // familiar (default)
    return (
      'You are a technical educator writing for software engineers who have heard of this topic ' +
      'but not used it deeply. Write clear, precise, example-driven content. Cover the fundamentals ' +
      'without being condescending. Assume TypeScript familiarity but not familiarity with this topic.'
    );
  }

  private levelUserPrompt(title: string, level: KnowledgeLevel): string {
    if (level === 'eli5') {
      return (
        `Explain "${title}" as if I've never written code before.\n\n` +
        'Structure with these sections:\n' +
        '1. The simple version (what is this, in plain English, using an analogy)\n' +
        '2. Why does it exist (what problem does it solve)\n' +
        '3. The key idea (one core concept, explained with another analogy)\n' +
        '4. A tiny example (the simplest possible code snippet, heavily commented)\n' +
        '5. Watch out for (1-2 common confusions, explained simply)\n\n' +
        'Target length: 600-900 words. Use markdown.'
      );
    }
    if (level === 'practitioner') {
      return (
        `Write a practitioner-level deep dive on "${title}".\n\n` +
        'Structure with these sections:\n' +
        '1. The non-obvious tradeoffs (what decisions matter most and why)\n' +
        '2. Production failure modes (real ways this goes wrong at scale)\n' +
        '3. Performance characteristics (what to measure, what to tune)\n' +
        '4. Implementation patterns (code showing the robust approach vs. the naive one)\n' +
        '5. What most engineers miss (1-2 insights that separate experts from beginners)\n\n' +
        'Target length: 900-1500 words. Use markdown. Use real TypeScript, not pseudocode.'
      );
    }
    return (
      `Write a learning module about: ${title}\n\n` +
      'Structure the article with these sections:\n' +
      '1. What it is (1-2 paragraphs)\n' +
      '2. Why it matters (1-2 paragraphs)\n' +
      '3. Core concepts (3-5 bullet points with brief explanations)\n' +
      '4. Code example (real TypeScript code, not pseudocode, with inline comments)\n' +
      '5. Common pitfalls (2-3 concrete mistakes engineers make)\n' +
      '6. What to learn next (2-3 related topics, one sentence each)\n\n' +
      'Target length: 800-1500 words. Use markdown. Use real code, not pseudocode.'
    );
  }

  private async generateContent(title: string, level: KnowledgeLevel): Promise<string> {
    console.log(`[ModulesService] Calling real Claude API for module: "${title}" (level: ${level})`);
    try {
      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 4000,
        system: this.levelSystemPrompt(level),
        messages: [
          {
            role: 'user',
            content: this.levelUserPrompt(title, level),
          },
        ],
      });

      const block = response.content[0];
      if (block.type !== 'text') throw new Error('Unexpected content type from Claude');
      return block.text;
    } catch (err) {
      console.error('[ModulesService] Claude API error, using mock content:', err);
      return this.mockContent(title, level);
    }
  }

  private mockContent(title: string, level: KnowledgeLevel = 'familiar'): string {
    return `# ${title}

## What it is

This is a placeholder learning module for **${title}**. The real version is
generated by Claude based on the topic you requested — a structured article
with code examples, common pitfalls, and links to deeper resources.

## Core concepts

- Concept one — the fundamental idea
- Concept two — how it relates to other things you know
- Concept three — common patterns you'll encounter

## Example

\`\`\`typescript
// Real version will have a topic-specific code example here.
function example() {
  return 'placeholder';
}
\`\`\`

## What to practice

Below this module you'll find 2-3 practice problems generated specifically
for **${title}**. Work through them and submit your solutions to get feedback.

## What to learn next

After completing this topic, related concepts will appear as new nodes in your
skill graph.
`;
  }
}
