import { describe, expect, it } from 'vitest';
import {
  getQuestionById,
  getQuestionsByDomain,
  KNOWLEDGE_QUESTION_CATALOG,
  type KnowledgeDomain,
  type KnowledgePillar,
  type KnowledgeTier,
} from '../../config/knowledgeCatalog';

describe('KnowledgeCatalog', () => {
  it('contains exactly 96 curated questions with unique IDs', () => {
    expect(KNOWLEDGE_QUESTION_CATALOG).toHaveLength(96);
    const ids = new Set(KNOWLEDGE_QUESTION_CATALOG.map((q) => q.id));
    expect(ids.size).toBe(96);
    expect(getQuestionById('t1_q01')?.domain).toBe('table1');
    expect(getQuestionById('t4_q01')?.domain).toBe('table4');
    expect(getQuestionById('nonexistent')).toBeUndefined();
  });

  it('has exactly 16 questions per domain balanced across all 4 pillars and 3 tiers', () => {
    const domains: KnowledgeDomain[] = ['table1', 'table2', 'table3', 'table4', 'table5', 'shared'];
    const pillars: KnowledgePillar[] = ['mitre_ttp', 'apt_malware', 'tool_cli', 'triage_log'];
    const tiers: KnowledgeTier[] = ['analyst', 'senior', 'lead'];

    for (const domain of domains) {
      const qs = getQuestionsByDomain(domain);
      expect(qs).toHaveLength(16);

      for (const pillar of pillars) {
        const count = qs.filter((q) => q.pillar === pillar).length;
        expect(count, `${domain}/${pillar}`).toBe(4);
      }

      for (const tier of tiers) {
        const count = qs.filter((q) => q.tier === tier).length;
        expect(count, `${domain}/${tier}`).toBeGreaterThanOrEqual(4);
      }
    }

    expect(getQuestionsByDomain('all')).toHaveLength(96);
  });

  it('has valid prompts, 4 distinct non-empty choices, valid correctIndex, and intelBriefs', () => {
    for (const q of KNOWLEDGE_QUESTION_CATALOG) {
      expect(q.prompt.trim().length, q.id).toBeGreaterThan(15);
      expect(q.intelBrief.trim().length, q.id).toBeGreaterThan(15);
      expect(q.choices, q.id).toHaveLength(4);
      expect([0, 1, 2, 3]).toContain(q.correctIndex);

      const trimmedChoices = q.choices.map((c) => c.trim());
      for (const c of trimmedChoices) {
        expect(c.length, q.id).toBeGreaterThan(0);
      }
      expect(new Set(trimmedChoices).size, `duplicate choices in ${q.id}`).toBe(4);
    }
  });
});
