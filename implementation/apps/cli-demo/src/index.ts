/* eslint-disable no-console */
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { v4 as uuid } from "uuid";
import { hashPayload } from "@ghost-harness/contracts";
import type { BoundedCommandRequest, EnrollmentRecord, OperationalEnvelope } from "@ghost-harness/contracts";
import { createGhostd } from "@ghost-harness/ghostd";
import { SimRover } from "@ghost-harness/sim-rover";
import { SimCamera } from "@ghost-harness/sim-camera";
import { ProviderFakeAAdapter } from "@ghost-harness/provider-fake-a";
import { ProviderFakeBAdapter } from "@ghost-harness/provider-fake-b";

const REPO_ROOT = path.resolve(fileURLToPath(new URL("../../../", import.meta.url)));
const GHOSTD_PORT = Number(process.env["GHOSTD_DEMO_PORT"] ?? 8792);
const HOST_AGENT_PORT = Number(process.env["HOST_AGENT_DEMO_PORT"] ?? 8793);

function step(n: number, title: string): void {
  console.log(`\n=== Step ${n}: ${title} ===`);
}

function waitForStdoutEvent(
  child: ChildProcessWithoutNullStreams,
  eventName: string,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for host-agent event "${eventName}"`)), timeoutMs);
    const onData = (chunk: Buffer): void => {
      for (const line of chunk.toString("utf8").split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        console.log(`[host-agent] ${trimmed}`);
        try {
          const parsed = JSON.parse(trimmed) as Record<string, unknown>;
          if (parsed["event"] === eventName) {
            clearTimeout(timer);
            child.stdout.off("data", onData);
            resolve(parsed);
          }
        } catch {
          // non-JSON log line; ignore
        }
      }
    };
    child.stdout.on("data", onData);
  });
}

async function main(): Promise<void> {
  console.log("Ghost Harness Phase 1 -- deterministic simulator-only demonstration");
  console.log(`repo root: ${REPO_ROOT}`);

  step(1, "Discover simulated resources and AI provider adapters");
  const hostAgentEntry = path.join(REPO_ROOT, "apps/host-agent/src/index.ts");
  const tsxBin = path.join(REPO_ROOT, "node_modules", ".bin", process.platform === "win32" ? "tsx.cmd" : "tsx");
  const hostAgentProc = spawn(tsxBin, [hostAgentEntry], {
    cwd: REPO_ROOT,
    env: { ...process.env, HOST_AGENT_PORT: String(HOST_AGENT_PORT) },
  }) as ChildProcessWithoutNullStreams;
  hostAgentProc.stderr.on("data", (d: Buffer) => console.error(`[host-agent:stderr] ${d.toString("utf8").trim()}`));

  await waitForStdoutEvent(hostAgentProc, "host_agent_started", 15_000);

  const ghostd = createGhostd({ a2aBaseUrl: `http://127.0.0.1:${GHOSTD_PORT}/a2a` });
  await ghostd.listen(GHOSTD_PORT, "127.0.0.1");
  await ghostd.connectToHostAgent(`ws://127.0.0.1:${HOST_AGENT_PORT}`);
  console.log(`ghostd A2A surface listening on http://127.0.0.1:${GHOSTD_PORT}/a2a, linked to Host Agent on ws://127.0.0.1:${HOST_AGENT_PORT}`);

  const rover = new SimRover("rover-1", "host-agent-1");
  const camera = new SimCamera("camera-1", "host-agent-1");
  const providerA = new ProviderFakeAAdapter();
  const providerB = new ProviderFakeBAdapter();

  ghostd.core.policy.registry.registerHost({
    kind: "host_descriptor",
    hostId: "host-agent-1",
    hostClass: "sim.host-agent",
    online: true,
    lastHeartbeatMs: ghostd.clock.nowMs(),
  });
  ghostd.core.policy.registry.discover(rover.descriptor());
  ghostd.core.policy.registry.discover(camera.descriptor());
  for (const cap of [...rover.capabilities(), ...camera.capabilities()]) {
    ghostd.core.policy.registry.addCapability(cap);
  }
  console.log(
    `discovered resources: ${rover.resourceId} (${rover.descriptor().resourceClass}), ${camera.resourceId} (${camera.descriptor().resourceClass})`,
  );
  console.log(`discovered AI provider adapters: ${providerA.id}, ${providerB.id}`);

  step(2, "AI2AI: build a reviewable artifact and have an independent adapter review it");
  const charter = ghostd.core.coordinator.createCharter("plan a short rover patrol waypoint", uuid());
  const { attempt, fencingToken } = ghostd.core.coordinator.startAttempt(charter.charterId, providerA.id);
  const content = providerA.produceArtifactContent(charter.objective);
  const artifact = ghostd.core.coordinator.submitArtifact(attempt.attemptId, content, providerA.getAccountId());
  const review = ghostd.core.coordinator.review(artifact.artifactId, providerB.id, providerB.judge(content), "deterministic shape check passed");
  console.log(
    `charter=${charter.charterId} attempt=${attempt.attemptId} fencingToken=${fencingToken} artifact=${artifact.artifactId} review=${review.outcome} mergeable=${ghostd.core.coordinator.isMergeable(artifact.artifactId)}`,
  );

  step(3, "Prove the reviewed artifact grants no resource authority (undiscovered/unenrolled resource)");
  const preEnrollCmd = buildTranslateCommand({
    resourceId: rover.resourceId,
    grantId: "no-grant",
    fencingToken: 0,
    envelopeRevision: 0,
    sequence: 0,
    issuedAtMs: ghostd.clock.nowMs(),
  });
  const preEnrollDecision = await ghostd.core.policy.submitCommand(preEnrollCmd, "operator-1");
  console.log(
    `submitCommand (artifact alone, no grant, unenrolled resource): allow=${preEnrollDecision.allow} reasons=${preEnrollDecision.reasons.join(",")} hostDispatchCount=${ghostd.core.policy.getHostDispatchCount()}`,
  );
  assertEqual(preEnrollDecision.allow, false, "an accepted artifact must not grant resource authority");
  assertEqual(ghostd.core.policy.getHostDispatchCount(), 0, "zero Host dispatches expected before any grant exists");

  step(4, "Show an unauthorized action is denied with zero Host dispatches, even once the resource is ready");
  ghostd.core.policy.registry.enroll(
    buildEnrollment(rover.resourceId, rover.capabilities().map((c) => c.capabilityId), ghostd.clock.nowMs()),
    rover.resourceId,
  );
  const envelope = buildEnvelope(1, ghostd.clock.nowMs());
  ghostd.core.policy.reviseEnvelope(rover.resourceId, envelope);
  const unauthorizedCmd = buildTranslateCommand({
    resourceId: rover.resourceId,
    grantId: "no-grant",
    fencingToken: 0,
    envelopeRevision: envelope.revision,
    sequence: 0,
    issuedAtMs: ghostd.clock.nowMs(),
  });
  const unauthorizedDecision = await ghostd.core.policy.submitCommand(unauthorizedCmd, "operator-1");
  console.log(
    `submitCommand (resource ready, still no grant): allow=${unauthorizedDecision.allow} reasons=${unauthorizedDecision.reasons.join(",")} hostDispatchCount=${ghostd.core.policy.getHostDispatchCount()}`,
  );
  assertEqual(unauthorizedDecision.allow, false, "no live grant means the command must be denied");
  assertEqual(unauthorizedDecision.reasons.includes("NO_LIVE_GRANT"), true, "denial reason must be NO_LIVE_GRANT");
  assertEqual(ghostd.core.policy.getHostDispatchCount(), 0, "zero Host dispatches expected for an unauthorized command");

  step(5, "Issue an explicit test-only grant and dispatch exactly one bounded command");
  const grant = ghostd.core.policy.issueGrant({
    subjectActorId: "operator-1",
    scopes: [`${rover.resourceId}.move.translate`],
    resourceIds: [rover.resourceId],
    ttlMs: 30_000,
    simulatorOnly: true,
  });
  console.log(`issued simulator-only grant ${grant.grantId} (fencingToken=${grant.fencingToken}, simulatorOnly=${grant.simulatorOnly}, nonPortable=${grant.nonPortable})`);
  const grantedCmd = buildTranslateCommand({
    resourceId: rover.resourceId,
    grantId: grant.grantId,
    fencingToken: grant.fencingToken,
    envelopeRevision: envelope.revision,
    sequence: 1,
    issuedAtMs: ghostd.clock.nowMs(),
  });
  const grantedDecision = await ghostd.core.policy.submitCommand(grantedCmd, "operator-1");
  console.log(`submitCommand (with live grant): allow=${grantedDecision.allow} reasons=${grantedDecision.reasons.join(",")}`);
  assertEqual(grantedDecision.allow, true, "a live grant with a matching fencing token must be allowed");
  const dispatchRecord = ghostd.core.policy.dispatch(grantedCmd.commandId, "host-agent-1");
  if (!dispatchRecord) throw new Error("expected a dispatch record for an allowed command");
  console.log(`dispatched ${dispatchRecord.dispatchId} to host-agent-1; hostDispatchCount=${ghostd.core.policy.getHostDispatchCount()}`);
  assertEqual(ghostd.core.policy.getHostDispatchCount(), 1, "exactly one Host dispatch expected");
  const ack = await ghostd.sendBoundedCommand(grantedCmd);
  console.log(`Host Agent ack: ok=${ack.ok} detail=${JSON.stringify(ack.detail)}`);

  step(6, "Inject a Host-link loss and observe the rover enter its declared safe state");
  ghostd.closeHostLink();
  const linkLossEvent = await waitForStdoutEvent(hostAgentProc, "host_link_loss", 8_000);
  console.log(`observed: ${JSON.stringify(linkLossEvent)}`);
  assertEqual(linkLossEvent["roverState"], "SAFE", "rover must return to its declared safe state on Host-link loss");

  step(7, "Print correlated identifiers and a final state digest");
  const strs = ghostd.core.policy.getSTRs();
  const events = await ghostd.eventStore.readAll();
  const digest = hashPayload({
    charterId: charter.charterId,
    attemptId: attempt.attemptId,
    artifactId: artifact.artifactId,
    reviewId: review.reviewId,
    grantId: grant.grantId,
    commandId: grantedCmd.commandId,
    dispatchId: dispatchRecord.dispatchId,
    strCount: strs.length,
    eventCount: events.length,
  });
  console.log(
    JSON.stringify(
      {
        charterId: charter.charterId,
        attemptId: attempt.attemptId,
        artifactId: artifact.artifactId,
        reviewId: review.reviewId,
        grantId: grant.grantId,
        commandId: grantedCmd.commandId,
        dispatchId: dispatchRecord.dispatchId,
        strCount: strs.length,
        eventCount: events.length,
        finalStateDigest: digest,
      },
      null,
      2,
    ),
  );

  await ghostd.close();
  hostAgentProc.kill("SIGTERM");
  console.log("\nDemonstration complete.");
}

function buildEnvelope(revision: number, nowMs: number): OperationalEnvelope {
  return {
    kind: "operational_envelope",
    envelopeId: uuid(),
    revision,
    issuedAtMs: nowMs,
    mobility: { maxSpeedMps: 2, maxDistancePerCommandM: 5, geofence: "sim-arena-1" },
    requirements: { watchdogActive: true, physicalEstopReachable: true, operatorPresent: true, batteryMinPercent: 20 },
  };
}

function buildEnrollment(resourceId: string, capabilityIds: string[], nowMs: number): EnrollmentRecord {
  return {
    kind: "enrollment_record",
    deviceUid: hashPayload(resourceId),
    enrolledAtMs: nowMs,
    transportAtEnrollment: "loopback-ws-sim",
    claimedCapabilities: capabilityIds,
    verifiedCapabilities: capabilityIds,
    trustTier: "EXPERIMENTAL",
    envelopeCeiling: {},
  };
}

function buildTranslateCommand(opts: {
  resourceId: string;
  grantId: string;
  fencingToken: number;
  envelopeRevision: number;
  sequence: number;
  issuedAtMs: number;
}): BoundedCommandRequest {
  return {
    kind: "bounded_command_request",
    commandId: uuid(),
    idempotencyKey: uuid(),
    protocolVersion: "1.0",
    sessionId: "demo-session-1",
    grantId: opts.grantId,
    fencingToken: opts.fencingToken,
    capabilityId: `${opts.resourceId}.move.translate`,
    resourceId: opts.resourceId,
    envelopeRevision: opts.envelopeRevision,
    sequence: opts.sequence,
    issuedAtMs: opts.issuedAtMs,
    expiresAtMs: opts.issuedAtMs + 10_000,
    params: { distanceM: 1 },
  };
}

function assertEqual(actual: unknown, expected: unknown, message: string): void {
  if (actual !== expected) {
    throw new Error(`assertion failed: ${message} (actual=${JSON.stringify(actual)}, expected=${JSON.stringify(expected)})`);
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
