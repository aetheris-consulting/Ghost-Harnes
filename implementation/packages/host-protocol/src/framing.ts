import { CoreHostMessageSchema, HostReflexMessageSchema, type CoreHostMessage, type HostReflexMessage } from "./messages.js";

export interface DecodeResult<T> {
  ok: boolean;
  message?: T;
  malformed: boolean;
}

export function encode(message: CoreHostMessage | HostReflexMessage): string {
  return JSON.stringify(message);
}

export function decodeCoreHost(raw: string): DecodeResult<CoreHostMessage> {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return { ok: false, malformed: true };
  }
  const parsed = CoreHostMessageSchema.safeParse(parsedJson);
  if (!parsed.success) return { ok: false, malformed: true };
  return { ok: true, message: parsed.data, malformed: false };
}

export function decodeHostReflex(raw: string): DecodeResult<HostReflexMessage> {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return { ok: false, malformed: true };
  }
  const parsed = HostReflexMessageSchema.safeParse(parsedJson);
  if (!parsed.success) return { ok: false, malformed: true };
  return { ok: true, message: parsed.data, malformed: false };
}
