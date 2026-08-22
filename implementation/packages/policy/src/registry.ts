import type {
  CapabilityDescriptor,
  EnrollmentRecord,
  HostDescriptor,
  ResourceDescriptor,
  ResourceState,
} from "@ghost-harness/contracts";

/**
 * Ghost Core resource registry + capability graph. Deliberately generic:
 * adding a new simulated device class (e.g. sim-camera) never requires a
 * change here -- it is just another resourceClass string with a set of
 * capabilityIds (required test #11).
 */
export class ResourceRegistry {
  private readonly hosts = new Map<string, HostDescriptor>();
  private readonly resources = new Map<string, ResourceDescriptor>();
  private readonly capabilities = new Map<string, CapabilityDescriptor>();
  private readonly enrollments = new Map<string, EnrollmentRecord>();

  registerHost(host: HostDescriptor): void {
    this.hosts.set(host.hostId, host);
  }

  getHost(hostId: string): HostDescriptor | undefined {
    return this.hosts.get(hostId);
  }

  discover(resource: ResourceDescriptor): void {
    this.resources.set(resource.resourceId, { ...resource, state: "DISCOVERED" });
  }

  enroll(record: EnrollmentRecord, resourceId: string): void {
    this.enrollments.set(record.deviceUid, record);
    const resource = this.mustGetResource(resourceId);
    this.resources.set(resourceId, { ...resource, state: "GRANTED" });
    for (const capId of record.verifiedCapabilities) {
      const existing = this.capabilities.get(capId);
      if (existing) {
        this.capabilities.set(capId, { ...existing, authorized: true });
      }
    }
  }

  addCapability(cap: CapabilityDescriptor): void {
    this.capabilities.set(cap.capabilityId, cap);
    const resource = this.resources.get(cap.resourceId);
    if (resource && !resource.capabilityIds.includes(cap.capabilityId)) {
      resource.capabilityIds.push(cap.capabilityId);
    }
  }

  degrade(resourceId: string): void {
    this.setState(resourceId, "DEGRADED", false);
  }

  suspend(resourceId: string): void {
    this.setState(resourceId, "SUSPENDED", false);
  }

  revoke(resourceId: string): void {
    this.setState(resourceId, "REVOKED", false);
  }

  detach(resourceId: string): void {
    const resource = this.resources.get(resourceId);
    if (!resource) return;
    for (const capId of resource.capabilityIds) {
      this.capabilities.delete(capId);
    }
    this.resources.delete(resourceId);
  }

  private setState(resourceId: string, state: ResourceState, capabilitiesAuthorized: boolean): void {
    const resource = this.mustGetResource(resourceId);
    this.resources.set(resourceId, { ...resource, state });
    for (const capId of resource.capabilityIds) {
      const cap = this.capabilities.get(capId);
      if (cap) this.capabilities.set(capId, { ...cap, authorized: capabilitiesAuthorized });
    }
  }

  getResource(resourceId: string): ResourceDescriptor | undefined {
    return this.resources.get(resourceId);
  }

  getCapability(capabilityId: string): CapabilityDescriptor | undefined {
    return this.capabilities.get(capabilityId);
  }

  /** True only when the resource is fully GRANTED (readiness) -- the "CAN DO" side of Zero Gate. */
  isReady(resourceId: string): boolean {
    return this.resources.get(resourceId)?.state === "GRANTED";
  }

  capabilitiesOfResource(resourceId: string): CapabilityDescriptor[] {
    const resource = this.resources.get(resourceId);
    if (!resource) return [];
    return resource.capabilityIds
      .map((id) => this.capabilities.get(id))
      .filter((c): c is CapabilityDescriptor => c !== undefined);
  }

  private mustGetResource(resourceId: string): ResourceDescriptor {
    const r = this.resources.get(resourceId);
    if (!r) throw new Error(`unknown resource: ${resourceId}`);
    return r;
  }
}
