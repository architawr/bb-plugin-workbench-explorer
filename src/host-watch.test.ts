import assert from "node:assert/strict";
import { test } from "bun:test";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { createHostWatch } from "./host-watch.ts";

function fakeBb(hosts: Array<{ id: string; status: string }>) {
  let callback: ((e: { id?: string; changes: string[] }) => void) | null = null;
  const bb = {
    sdk: {
      hosts: { list: async () => hosts },
      subscribe: (opts: { callback: (e: { id?: string; changes: string[] }) => void }) => {
        callback = opts.callback;
        return () => undefined;
      },
    },
    events: { on: () => undefined },
    log: { warn: () => undefined },
  } as unknown as BbPluginApi;
  return { bb, emit: (id: string, change: string) => callback?.({ id, changes: [change] }) };
}

test("a host bb lists as disconnected is not asked until bb says it connected", async () => {
  const { bb, emit } = fakeBb([
    { id: "host_vps", status: "connected" },
    { id: "host_mac", status: "disconnected" },
  ]);
  const connects: string[] = [];
  const watch = createHostWatch(bb, { onConnect: (id) => void connects.push(id) });
  // Before the first list answers, every host is asked.
  assert.equal(watch.connected("host_mac"), true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(watch.connected("host_vps"), true);
  assert.equal(watch.connected("host_mac"), false);
  emit("host_mac", "host-connected");
  assert.equal(watch.connected("host_mac"), true);
  assert.deepEqual(connects, ["host_mac"]);
  emit("host_mac", "host-disconnected");
  assert.equal(watch.connected("host_mac"), false);
  watch.dispose();
});
