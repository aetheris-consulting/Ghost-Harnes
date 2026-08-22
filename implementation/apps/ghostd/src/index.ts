import { SqliteEventStore } from "@ghost-harness/event-store";
import { createGhostd } from "./daemon.js";

export { createGhostd, type GhostdHandle, type GhostdOptions } from "./daemon.js";

const isMain = process.argv[1]?.endsWith("ghostd/src/index.ts") || process.argv[1]?.endsWith("index.js");
if (isMain) {
  const port = Number(process.env["GHOSTD_PORT"] ?? 8790);
  const hostAgentPort = Number(process.env["HOST_AGENT_PORT"] ?? 8791);
  const dbPath = process.env["GHOSTD_DB_PATH"] ?? "./ghostd.db";
  const eventStore = new SqliteEventStore(dbPath);
  const handle = createGhostd({ eventStore, a2aBaseUrl: `http://127.0.0.1:${port}/a2a` });
  handle.listen(port, "127.0.0.1").then(() => {
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ event: "ghostd_started", port }));
  });
  handle
    .connectToHostAgent(`ws://127.0.0.1:${hostAgentPort}`)
    .then(() => {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify({ event: "host_agent_link_established", hostAgentPort }));
    })
    .catch((err: unknown) => {
      // eslint-disable-next-line no-console
      console.error(JSON.stringify({ event: "host_agent_link_failed", error: String(err) }));
    });
  process.on("SIGINT", () => handle.close().then(() => process.exit(0)));
  process.on("SIGTERM", () => handle.close().then(() => process.exit(0)));
}
