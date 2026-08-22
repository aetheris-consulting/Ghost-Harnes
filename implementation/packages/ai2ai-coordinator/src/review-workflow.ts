import { v4 as uuid } from "uuid";
import type { Clock } from "@ghost-harness/testkit";
import type { Artifact, Review, ReviewOutcome } from "@ghost-harness/contracts";

/**
 * Independent review workflow. A reviewer is always a different
 * provider adapter than the one that produced the artifact -- Core
 * never trusts a self-review. REWORK/REJECT never let the artifact be
 * adopted into canonical state (required test #9); ACCEPT still does
 * not itself grant resource authority (the artifact schema encodes
 * grantsResourceAuthority: false, enforced by Ghost Core separately).
 */
export class ReviewWorkflow {
  private readonly reviews = new Map<string, Review[]>();

  constructor(private readonly clock: Clock) {}

  submitReview(
    artifact: Artifact,
    reviewerAdapterId: string,
    outcome: ReviewOutcome,
    notes = "",
  ): Review {
    if (reviewerAdapterId === artifact.provenance.providerAdapterId) {
      throw new Error("reviewer must be a different provider adapter than the producer");
    }
    const review: Review = {
      kind: "review",
      reviewId: uuid(),
      artifactId: artifact.artifactId,
      reviewerAdapterId,
      outcome,
      reviewedAtMs: this.clock.nowMs(),
      notes,
    };
    const list = this.reviews.get(artifact.artifactId) ?? [];
    list.push(review);
    this.reviews.set(artifact.artifactId, list);
    return review;
  }

  isAdoptable(artifactId: string): boolean {
    const list = this.reviews.get(artifactId) ?? [];
    return list.some((r) => r.outcome === "ACCEPT");
  }

  reviewsFor(artifactId: string): Review[] {
    return [...(this.reviews.get(artifactId) ?? [])];
  }
}
