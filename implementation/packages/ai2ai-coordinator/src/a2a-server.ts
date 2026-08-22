import express, { type Express } from "express";
import { Role, TaskState, type AgentCard, type Task } from "@a2a-js/sdk";
import {
  AgentEvent,
  DefaultRequestHandler,
  InMemoryTaskStore,
  type AgentExecutor,
  type ExecutionEventBus,
  type RequestContext,
} from "@a2a-js/sdk/server";
import { agentCardHandler, jsonRpcHandler, UserBuilder } from "@a2a-js/sdk/server/express";
import type { Ai2AiCoordinator } from "./coordinator.js";

export { jsonRpcHandler, agentCardHandler, UserBuilder };

/** Builds a fully-shaped text `Part` -- the SDK's Part type requires metadata/filename/mediaType on every part, even text ones. */
function textPart(text: string) {
  return {
    content: { $case: "text" as const, value: text },
    metadata: undefined,
    filename: "",
    mediaType: "text/plain",
  };
}

/**
 * Minimal, valid AgentCard for the loopback-only ghostd A2A surface.
 * `securitySchemes`/`securityRequirements` are empty because this is a
 * simulator-only, loopback, no-external-credentials deployment.
 */
export function buildAgentCard(baseUrl: string): AgentCard {
  return {
    name: "ghost-harness-ghostd",
    description:
      "Ghost Harness Phase 1 simulator-only AI2AI coordination surface. Accepts artifact-build charters and returns reviewable artifacts; never itself grants resource authority.",
    supportedInterfaces: [
      { url: baseUrl, protocolBinding: "JSONRPC", tenant: "", protocolVersion: "1.0" },
    ],
    provider: undefined,
    version: "0.1.0",
    documentationUrl: undefined,
    capabilities: { streaming: true, pushNotifications: false, extensions: [], extendedAgentCard: false },
    securitySchemes: {},
    securityRequirements: [],
    defaultInputModes: ["text/plain"],
    defaultOutputModes: ["text/plain"],
    skills: [
      {
        id: "build-artifact",
        name: "Build reviewable artifact",
        description:
          "Runs one charter/attempt through the Ghost extension work-lease + review workflow and returns a content-addressed artifact.",
        tags: ["ghost-harness", "simulator"],
        examples: ["build the rover patrol waypoint plan"],
        inputModes: ["text/plain"],
        outputModes: ["text/plain"],
        securityRequirements: [],
      },
    ],
  } as unknown as AgentCard;
}

/**
 * AgentExecutor bridging the official A2A task lifecycle to the Ghost
 * extension coordinator. Every task runs exactly one charter/attempt
 * and always produces a reviewable artifact -- review itself is issued
 * separately by calling `coordinator.review(...)` (see cli-demo), which
 * is what keeps "artifact accepted" and "artifact merged" independent.
 */
export class GhostAgentExecutor implements AgentExecutor {
  constructor(
    private readonly coordinator: Ai2AiCoordinator,
    private readonly providerAdapterId: string,
  ) {}

  async execute(requestContext: RequestContext, eventBus: ExecutionEventBus): Promise<void> {
    const taskId = requestContext.taskId;
    const contextId = requestContext.contextId;
    const objective =
      requestContext.userMessage.parts.find((p) => p.content?.$case === "text")?.content?.value ??
      "unspecified objective";

    const task: Task = {
      id: taskId,
      contextId,
      status: { state: TaskState.TASK_STATE_SUBMITTED, message: undefined, timestamp: new Date().toISOString() },
      artifacts: [],
      history: [requestContext.userMessage],
      metadata: {},
    };
    eventBus.publish(AgentEvent.task(task));

    eventBus.publish(
      AgentEvent.statusUpdate({
        taskId,
        contextId,
        status: { state: TaskState.TASK_STATE_WORKING, message: undefined, timestamp: new Date().toISOString() },
        metadata: {},
      }),
    );

    const charter = this.coordinator.createCharter(objective, taskId);
    const { attempt, fencingToken } = this.coordinator.startAttempt(charter.charterId, this.providerAdapterId);
    const artifact = this.coordinator.submitArtifact(
      attempt.attemptId,
      JSON.stringify({ objective, producedBy: this.providerAdapterId }),
    );

    eventBus.publish(
      AgentEvent.artifactUpdate({
        taskId,
        contextId,
        append: false,
        lastChunk: true,
        artifact: {
          artifactId: artifact.artifactId,
          name: "ghost-harness-artifact",
          description: "Simulator-only artifact awaiting independent review.",
          parts: [textPart(artifact.contentAddress)],
          metadata: {
            charterId: charter.charterId,
            attemptId: attempt.attemptId,
            fencingToken,
            leaseId: attempt.leaseId,
            grantsResourceAuthority: false,
          },
          extensions: [],
        },
        metadata: {},
      }),
    );

    eventBus.publish(
      AgentEvent.statusUpdate({
        taskId,
        contextId,
        status: { state: TaskState.TASK_STATE_COMPLETED, message: undefined, timestamp: new Date().toISOString() },
        metadata: { artifactId: artifact.artifactId },
      }),
    );
    eventBus.finished();
  }

  async cancelTask(taskId: string, eventBus: ExecutionEventBus): Promise<void> {
    eventBus.publish(
      AgentEvent.statusUpdate({
        taskId,
        contextId: "",
        status: { state: TaskState.TASK_STATE_CANCELED, message: undefined, timestamp: new Date().toISOString() },
        metadata: {},
      }),
    );
    eventBus.finished();
  }
}

/** Builds an A2A_USER message from plain text, matching the wire Role/Part shape. */
export function textMessage(messageId: string, text: string, taskId = "", contextId = "") {
  return {
    messageId,
    contextId,
    taskId,
    role: Role.ROLE_USER,
    parts: [textPart(text)],
    metadata: undefined,
    extensions: [] as string[],
  };
}

export function mountA2aServer(
  app: Express,
  coordinator: Ai2AiCoordinator,
  providerAdapterId: string,
  baseUrl: string,
): DefaultRequestHandler {
  const agentCard = buildAgentCard(baseUrl);
  const taskStore = new InMemoryTaskStore();
  const executor = new GhostAgentExecutor(coordinator, providerAdapterId);
  const requestHandler = new DefaultRequestHandler(agentCard, taskStore, executor);

  app.use(express.json());
  app.use("/.well-known/agent-card.json", agentCardHandler({ agentCardProvider: async () => agentCard }));
  app.use("/a2a", jsonRpcHandler({ requestHandler, userBuilder: UserBuilder.noAuthentication }));

  return requestHandler;
}
