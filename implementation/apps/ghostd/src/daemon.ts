import express, { type Express } from "express";
import type { Server } from "node:http";
import WebSocket from "ws";
import { v4 as uuid } from "uuid";
import { SystemClock, type Clock } from "@ghost-harness/testkit";
import { InMemoryEventStore, type EventStore } from "@ghost-harness/event-store";
import { GhostHarnessCore } from "@ghost-harness/core";
import { mountA2aServer } from "@ghost-harness/ai2ai-coordinator";
import { encode, type CoreHostMessage } from "@ghost-harness/host-protocol";
import type { AckResult, BoundedCommandRequest, ControlLease } from "@ghost-harness/contracts";

export interface GhostdHandle {
  app: Express;
  core: GhostHarnessCore;
  clock: Clock;
  eventStore: EventStore;
  /** Starts the A2A HTTP listener and tracks the resulting server so `close()` can shut it down cleanly. */
  listen(port: number, host: string): Promise<void>;
  connectToHostAgent(wsUrl: string): Promise<void>;
  sendBoundedCommand(cmd: BoundedCommandRequest): Promise<AckResult>;
  closeHostLink(): void;
  close(): Promise<void>;
}

export interface GhostdOptions {
  eventStore?: EventStore;
  clock?: Clock;
  providerAdapterId?: string;
  hostId?: string;
  a2aBaseUrl?: string;
}

/**
 * Builds the ghostd daemon object graph: Express app hosting the A2A
 * surface (via ai2ai-coordinator), the GhostHarnessCore policy/lease
 * composition, and an optional WebSocket client link to a real Host
 * Agent process. Exported so both the standalone bin (below) and
 * cli-demo can construct the same daemon.
 */
export function createGhostd(opts: GhostdOptions = {}): GhostdHandle {
  const clock = opts.clock ?? new SystemClock();
  const eventStore = opts.eventStore ?? new InMemoryEventStore();
  const hostId = opts.hostId ?? "host-agent-1";

  let hostLinkFailed = false;
  const core = new GhostHarnessCore({
    clock,
    eventStore,
    leaseConfig: { initialTtlMs: 30_000, renewalTtlMs: 15_000, hardMaxLifetimeMs: 120_000 },
    onControlLeaseFailure: () => {
      hostLinkFailed = true;
    },
  });

  const app = express();
  mountA2aServer(app, core.coordinator, opts.providerAdapterId ?? "provider-fake-a", opts.a2aBaseUrl ?? "http://127.0.0.1:8790/a2a");

  let socket: WebSocket | undefined;
  const pending = new Map<string, (ack: AckResult) => void>();
  let lease: ControlLease | undefined;
  let livenessSeq = 0;
  let livenessTimer: ReturnType<typeof setInterval> | undefined;
  let httpServer: Server | undefined;

  function send(message: CoreHostMessage): void {
    socket?.send(encode(message));
  }

  return {
    app,
    core,
    clock,
    eventStore,

    listen(port: number, host: string): Promise<void> {
      return new Promise((resolve) => {
        httpServer = app.listen(port, host, resolve);
      });
    },

    connectToHostAgent(wsUrl: string): Promise<void> {
      return new Promise((resolve, reject) => {
        socket = new WebSocket(wsUrl);
        socket.once("open", () => {
          lease = {
            kind: "control_lease",
            leaseId: uuid(),
            hostId,
            coreIdentity: "ghostd-core-1",
            sequence: 0,
            issuedAtMs: clock.nowMs(),
            expiresAtMs: clock.nowMs() + 60_000,
            livenessIntervalMs: 500,
          };
          core.controlLease.start(lease);
          send({ type: "control_lease_offer", payload: lease });
          livenessTimer = setInterval(() => {
            if (!lease || hostLinkFailed) return;
            livenessSeq += 1;
            send({
              type: "control_lease_liveness",
              payload: { kind: "core_host_liveness", leaseId: lease.leaseId, sequence: livenessSeq, sentAtMs: clock.nowMs() },
            });
          }, lease.livenessIntervalMs);
          resolve();
        });
        socket.once("error", reject);
        socket.on("message", (raw: Buffer) => {
          const parsedJson = JSON.parse(raw.toString("utf8")) as { type: string; payload: unknown };
          if (parsedJson.type === "ack_result") {
            const ack = parsedJson.payload as AckResult;
            const resolver = pending.get(ack.commandId);
            if (resolver) {
              resolver(ack);
              pending.delete(ack.commandId);
            }
          }
        });
      });
    },

    sendBoundedCommand(cmd: BoundedCommandRequest): Promise<AckResult> {
      return new Promise((resolve, reject) => {
        if (!socket || socket.readyState !== WebSocket.OPEN) {
          reject(new Error("no active Host Agent link"));
          return;
        }
        pending.set(cmd.commandId, resolve);
        send({ type: "bounded_command", payload: cmd });
        setTimeout(() => {
          if (pending.has(cmd.commandId)) {
            pending.delete(cmd.commandId);
            reject(new Error(`ack timeout for command ${cmd.commandId}`));
          }
        }, 5000);
      });
    },

    /** Simulates a Host-link loss for the demo/tests: stops liveness without closing the socket first. */
    closeHostLink(): void {
      if (livenessTimer) clearInterval(livenessTimer);
      hostLinkFailed = true;
      socket?.close();
    },

    close(): Promise<void> {
      if (livenessTimer) clearInterval(livenessTimer);
      socket?.close();
      return new Promise((resolve, reject) => {
        const finish = (): void => {
          eventStore.close().then(resolve, reject);
        };
        if (httpServer) httpServer.close(() => finish());
        else finish();
      });
    },
  };
}
