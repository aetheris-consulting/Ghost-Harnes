import { hashPayload, type AdapterPresence, type ProgressCheckpoint } from "@ghost-harness/contracts";

/**
 * Fake AI provider adapter B. Independent implementation of the same
 * adapter surface as provider-fake-a, used as the independent reviewer
 * in the CLI demonstration (a producer never reviews its own artifact)
 * and as the handoff target in the provider-switch test.
 */
export const PROVIDER_FAKE_B_ID = "provider-fake-b";

export class ProviderFakeBAdapter {
  readonly id = PROVIDER_FAKE_B_ID;
  private readonly accountId = "account-b-1";
  private presenceSeq = 0;
  private checkpointSeq = 0;

  getAccountId(): string {
    return this.accountId;
  }

  presence(attemptId: string, nowMs: number): AdapterPresence {
    this.presenceSeq += 1;
    return {
      kind: "adapter_presence",
      attemptId,
      providerAdapterId: this.id,
      state: "ALIVE",
      sentAtMs: nowMs,
      presenceSeq: this.presenceSeq,
    };
  }

  progress(attemptId: string, leaseId: string, nowMs: number, evidenceSummary: string): ProgressCheckpoint {
    this.checkpointSeq += 1;
    return {
      kind: "progress_checkpoint",
      attemptId,
      leaseId,
      checkpointSeq: this.checkpointSeq,
      evidenceHash: hashPayload({ attemptId, seq: this.checkpointSeq, evidenceSummary }),
      evidenceSummary,
      reportedAtMs: nowMs,
    };
  }

  /** Independent-review judgement: deterministic, content-shape based (no LLM call -- simulator only). */
  judge(content: string): "ACCEPT" | "REWORK" {
    try {
      const parsed = JSON.parse(content) as { objective?: unknown };
      return typeof parsed.objective === "string" && parsed.objective.length > 0 ? "ACCEPT" : "REWORK";
    } catch {
      return "REWORK";
    }
  }
}
