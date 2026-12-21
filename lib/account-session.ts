// The privacy center uses this channel when it clears or deletes a workspace.
export const ACCOUNT_REFRESH_CHANNEL = "las-privacy";

// The sender already handles its own navigation. Other documents must discard stale data.
const source = typeof window === "undefined" ? "" : crypto.randomUUID();
export function sentByThisPage(event: MessageEvent) {
  return event.data?.source === source;
}

export function notifyAccountChanged() {
  if (typeof BroadcastChannel !== "function") return;
  const channel = new BroadcastChannel(ACCOUNT_REFRESH_CHANNEL);
  channel.postMessage({ source });
  channel.close();
}
