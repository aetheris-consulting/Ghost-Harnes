import { WebSocketServer, type WebSocket } from "ws";
import { SystemClock } from "@ghost-harness/testkit";
import { decodeCoreHost, encode, type CoreHostMessage } from "@ghost-harness/host-protocol";
import type { AckResult, FaultRecord } from "@ghost-harness/contracts";
import { SimRover } from "@ghost-harness/sim-rover";
import { SimCamera } from "@ghost-harness/sim-camera";
import { LinkMonitor } from "./link-monitor.js";

export interface HostAgentHandle {
  wss: WebSocketServer;
  rover: SimRover;
  camera: SimCamera;
  linkMonitor: LinkMonitor;
  close(): Promise<void>;
}

export interface HostAgentOptions {
  port: number;
  hostId?: string;
  silenceTimeoutMs?: number;
}

/**
 * Starts the simulated Host Agent: a loopback-only (127.0.0.1) WebSocket
 * server hosting one simulated rover and one simulated camera. Intended
 * to run as its own OS process (see the CLI entry point below); when
 * imported for tests it can also run in-process against an injected
 * clock via {@link startHostAgentForTest}.
 */
export function startHostAgent(opts: HostAgentOptions): HostAgentHandle {
  const hostId = opts.hostId ?? "host-agent-1";
  const clock = new SystemClock();
  const rover = new SimRover("rover-1", hostId);
  const camera = new SimCamera("camera-1", hostId);

  const linkMonitor = new LinkMonitor(
    clock,
    { silenceTimeoutMs: opts.silenceTimeoutMs ?? 3000, pollIntervalMs: 250 },
    () => {
      rover.onHostLinkLoss();
      camera.onHostLinkLoss();
      // eslint-disable-next-line no-console
      console.log(JSON.stringify({ event: "host_link_loss", hostId, roverState: rover.safeState.getState() }));
    },
  );

  const wss = new WebSocketServer({ host: "127.0.0.1", port: opts.port });

  wss.on("connection", (socket: WebSocket) => {
    socket.on("message", (raw: Buffer) => {
      const decoded = decodeCoreHost(raw.toString("utf8"));
      if (!decoded.ok || !decoded.message) {
        const fault: FaultRecord = {
          kind: "fault_record",
          faultId: cryptoRandomId(),
          code: "MALFORMED_CORE_HOST_MESSAGE",
          severity: "WARN",
          raisedAtMs: clock.nowMs(),
        };
        socket.send(encode({ type: "fault_record", payload: fault }));
        return;
      }
      handleMessage(decoded.message, socket);
    });
    socket.on("close", () => {
      linkMonitor.checkSilence();
    });
  });

  function handleMessage(message: CoreHostMessage, socket: WebSocket): void {
    switch (message.type) {
      case "control_lease_offer":
        linkMonitor.start(message.payload);
        break;
      case "control_lease_liveness":
        linkMonitor.applyLiveness(message.payload);
        break;
      case "bounded_command": {
        const cmd = message.payload;
        let ack: AckResult;
        if (cmd.resourceId === rover.resourceId) {
          ack = rover.execute(cmd, clock.nowMs());
        } else if (cmd.resourceId === camera.resourceId) {
          ack = camera.execute(cmd, clock.nowMs());
        } else {
          ack = { kind: "ack_result", commandId: cmd.commandId, ok: false, observedAtMs: clock.nowMs(), detail: { error: "UNKNOWN_RESOURCE" } };
        }
        socket.send(encode({ type: "ack_result", payload: ack }));
        break;
      }
      default:
        break;
    }
  }

  return {
    wss,
    rover,
    camera,
    linkMonitor,
    close: () =>
      new Promise((resolve) => {
        linkMonitor.stop();
        wss.close(() => resolve());
      }),
  };
}

function cryptoRandomId(): string {
  return `fault-${Math.random().toString(36).slice(2, 10)}`;
}

const isMain = process.argv[1]?.endsWith("host-agent/src/index.ts") || process.argv[1]?.endsWith("index.js");
if (isMain) {
  const port = Number(process.env["HOST_AGENT_PORT"] ?? 8791);
  const handle = startHostAgent({ port });
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ event: "host_agent_started", port, hostId: "host-agent-1" }));
  process.on("SIGINT", () => handle.close().then(() => process.exit(0)));
  process.on("SIGTERM", () => handle.close().then(() => process.exit(0)));
}
