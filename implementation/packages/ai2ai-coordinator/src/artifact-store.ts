import { createHash } from "node:crypto";

/**
 * Content-addressed artifact storage (deterministic local substitute --
 * no external object store per the coding brief's non-goals). Keys are
 * sha256(content); storing the same bytes twice is a no-op.
 */
export class ContentAddressedArtifactStore {
  private readonly byAddress = new Map<string, string>();

  put(content: string): string {
    const address = createHash("sha256").update(content, "utf8").digest("hex");
    if (!this.byAddress.has(address)) {
      this.byAddress.set(address, content);
    }
    return address;
  }

  get(address: string): string | undefined {
    return this.byAddress.get(address);
  }

  has(address: string): boolean {
    return this.byAddress.has(address);
  }
}
