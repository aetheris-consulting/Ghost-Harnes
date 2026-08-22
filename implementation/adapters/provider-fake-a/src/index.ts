import { hashPayload, type AdapterPresence, type ProgressCheckpoint } from "@ghost-harness/contracts";

/**
 * Fake AI provider adapter A. Adapters translate a specific provider's
 * wire shape into Ghost extension objects and back -- they never import
 * from @ghost-harness/policy or @ghost-harness/core, so no provider
 * type can leak into Ghost Core (required non-goal / brief S2).
 * Supports simulated account switching (required test #10).
 */
export const PROVIDER_FAKE_A_ID = "provider-fake-a";

export class ProviderFakeAAdapter {
  readonly id = PROVIDER_FAKE_A_ID;
  private accountId = "account-a-1";
  private presenceSeq = 0;
  private checkpointSeq = 0;

  switchAccount(newAccountId: string): void {
    this.accountId = newAccountId;
  }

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

  produceArtifactContent(objective: string): string {
    return JSON.stringify({ objective, producedBy: this.id, accountId: this.accountId });
  }
}
