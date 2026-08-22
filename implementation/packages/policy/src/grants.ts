import type { AuthorizationGrant } from "@ghost-harness/contracts";
import { isGrantLive } from "@ghost-harness/contracts";

/**
 * Authorization grants live only in runtime memory (ADR-0004): they are
 * never reconstructed from replayed events, so a process restart can
 * never resurrect standing authority. Only the fact that a grant was
 * issued/revoked is separately recorded as append-only audit evidence by
 * the caller (GhostCore emits an event + STR for each grant lifecycle
 * transition), never as data this class rehydrates from.
 */
export class GrantManager {
  private readonly grants = new Map<string, AuthorizationGrant>();
  private nextFencingToken = 1;

  allocateFencingToken(): number {
    return this.nextFencingToken++;
  }

  issue(grant: AuthorizationGrant): void {
    this.grants.set(grant.grantId, grant);
  }

  revoke(grantId: string, atMs: number): AuthorizationGrant | undefined {
    const grant = this.grants.get(grantId);
    if (!grant) return undefined;
    const revoked: AuthorizationGrant = { ...grant, revoked: true, revokedAtMs: atMs };
    this.grants.set(grantId, revoked);
    return revoked;
  }

  get(grantId: string): AuthorizationGrant | undefined {
    return this.grants.get(grantId);
  }

  /** Finds a live grant held by `actorId` covering `capabilityId` on `resourceId` at `nowMs`. */
  findLiveGrant(
    actorId: string,
    capabilityId: string,
    resourceId: string,
    nowMs: number,
  ): AuthorizationGrant | undefined {
    for (const grant of this.grants.values()) {
      if (
        grant.subjectActorId === actorId &&
        grant.scopes.includes(capabilityId) &&
        grant.resourceIds.includes(resourceId) &&
        isGrantLive(grant, nowMs)
      ) {
        return grant;
      }
    }
    return undefined;
  }

  /** Number of currently-live grants -- used by tests to assert restart wipes standing authority. */
  liveCount(nowMs: number): number {
    let n = 0;
    for (const grant of this.grants.values()) {
      if (isGrantLive(grant, nowMs)) n += 1;
    }
    return n;
  }
}
