import assert from "node:assert/strict";
import { test } from "bun:test";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
const DEFAULT_IGNORED_DIRS = [
  ".git",
  ".claude",
  "node_modules",
  "dist",
  "build",
  "coverage",
  ".next",
  ".turbo",
  ".cache",
  "__pycache__",
  ".venv",
  "venv",
] as const;
import { makeSearchRootsGetter, resolveFileAnchors, resolveInWorkspace, resolvePaths, type PathProbe } from "./reveal";
test("chat reveal resolves on the source host when two hosts use the same root path", async () => {
  const rootPath = "/shared/project";
  const bb = {
    sdk: {
      system: { config: async () => ({ primaryHostId: "host-a" }) },
      threads: { get: async () => ({ environmentId: "env-a", projectId: "project-a" }) },
      environments: {
        get: async () => ({ id: "env-a", hostId: "host-a", path: rootPath }),
        paths: async () => ({ paths: [{ name: "foo.md", path: "Notes/foo.md", kind: "file" }] }),
      },
      projects: { list: async () => [
        { id: "project-a", kind: "standard", name: "A", sources: [{ id: "source-a", hostId: "host-a", path: rootPath, isDefault: true }] },
        { id: "project-b", kind: "standard", name: "B", sources: [{ id: "source-b", hostId: "host-b", path: rootPath, isDefault: true }] },
      ] },
    },
    log: { warn: () => undefined },
  } as unknown as BbPluginApi;
  const probe: PathProbe = async (hostId, _rootPath, relativePath) => {
    if (hostId === "host-a" && relativePath === "throws.md") throw new Error("host path unavailable");
    if (hostId === "host-b" && relativePath === "throws.md") return { isDirectory: false };
    if (hostId === "host-b" && relativePath === ".claude/handoffs/target.md") return { isDirectory: false };
    if (hostId === "host-a" && relativePath === ".claude") return { isDirectory: true };
    if (relativePath === "Docs") return { isDirectory: true };
    return null;
  };
  const searchRoots = async () => [];

  const revealed = await resolveInWorkspace(bb, {
    threadId: "thread-a",
    path: ".claude/handoffs/target.md",
  }, searchRoots, probe, new Set(DEFAULT_IGNORED_DIRS));
  assert.equal(revealed.ok, true);
  if (revealed.ok) {
    assert.equal(revealed.root?.hostId, "host-b");
    assert.equal(revealed.relativePath, ".claude/handoffs/target.md");
  }

  const known = await resolvePaths(bb, {
    threadId: "thread-a",
    paths: ["throws.md", ".claude/handoffs/target.md", "Docs/missing.md", "Docs/foo.md"],
  }, searchRoots, probe, new Set(DEFAULT_IGNORED_DIRS));
  assert.deepEqual(known.known, ["throws.md", ".claude/handoffs/target.md"]);

  const recovered = await resolveInWorkspace(bb, { threadId: "thread-a", path: "throws.md" }, searchRoots, probe, new Set(DEFAULT_IGNORED_DIRS));
  assert.equal(recovered.ok, true);
  if (recovered.ok) assert.equal(recovered.root?.hostId, "host-b");
});


test("search roots skip non-existent folders without calling hosts.directory and skip ~ on remote hosts", async () => {
  let directoryCalls = 0;
  let pathsExistCalls = 0;
  const bb = {
    sdk: {
      system: { config: async () => ({ primaryHostId: "host-vps" }) },
      threads: { get: async ({ threadId }: { threadId: string }) => ({ environmentId: threadId === "t-vps" ? "env-vps" : "env-mac", projectId: "proj" }) },
      environments: {
        get: async ({ environmentId }: { environmentId: string }) => ({
          id: environmentId,
          hostId: environmentId === "env-vps" ? "host-vps" : "host-mac",
          path: environmentId === "env-vps" ? "/home/bb/work" : "/Users/artur/work",
        }),
        paths: async () => ({ paths: [] }),
      },
      projects: { list: async () => [] },
      hosts: {
        pathsExist: async ({ paths }: { paths: string[] }) => {
          pathsExistCalls++;
          return { existence: Object.fromEntries(paths.map((p) => [p, false])) };
        },
        directory: async () => {
          directoryCalls++;
          throw new Error("ENOENT");
        },
      },
    },
    log: { warn: () => undefined },
  } as unknown as BbPluginApi;
  const probe: PathProbe = async () => null;
  const searchRoots = makeSearchRootsGetter(async () => undefined);

  // On primary host, ~/Documents is checked via pathsExist (no ENOENT directory call).
  await resolvePaths(bb, { threadId: "t-vps", paths: ["missing.md"] }, searchRoots, probe, new Set(DEFAULT_IGNORED_DIRS));
  assert.equal(pathsExistCalls, 1);
  assert.equal(directoryCalls, 0);

  // On remote host, server-local ~/Documents is not sent at all.
  await resolvePaths(bb, { threadId: "t-mac", paths: ["missing.md"] }, searchRoots, probe, new Set(DEFAULT_IGNORED_DIRS));
  assert.equal(pathsExistCalls, 1);
  assert.equal(directoryCalls, 0);
});

test("resolveFileAnchors batches pathsExist into one RPC and skips offline hosts", async () => {
  let pathsExistCalls = 0;
  let lastBatch: string[] = [];
  const bb = {
    sdk: {
      system: { config: async () => ({ primaryHostId: "host-a" }) },
      threads: { get: async () => ({ environmentId: "env-a", projectId: "proj" }) },
      environments: {
        get: async () => ({ id: "env-a", hostId: "host-a", path: "/repo" }),
        paths: async () => ({ paths: [] }),
      },
      projects: { list: async () => [] },
      hosts: {
        pathsExist: async ({ paths }: { paths: string[] }) => {
          pathsExistCalls++;
          lastBatch = paths;
          return { existence: Object.fromEntries(paths.map((p) => [p, true])) };
        },
      },
    },
    log: { warn: () => undefined },
  } as unknown as BbPluginApi;
  const probe: PathProbe = async () => null;
  const searchRoots = async () => [];

  // Offline host returns immediately without calling pathsExist.
  const offline = await resolveFileAnchors(
    bb,
    { threadId: "t1", anchors: [{ text: "a.ts", href: "/repo/a.ts" }, { text: "b.ts", href: "/repo/b.ts" }] },
    searchRoots,
    probe,
    new Set(DEFAULT_IGNORED_DIRS),
    () => false,
  );
  assert.deepEqual(offline.fixes, []);
  assert.equal(pathsExistCalls, 0);

  // Connected host batches all anchors into a single pathsExist call.
  const online = await resolveFileAnchors(
    bb,
    { threadId: "t1", anchors: [{ text: "a.ts", href: "/repo/a.ts" }, { text: "b.ts", href: "/repo/b.ts" }] },
    searchRoots,
    probe,
    new Set(DEFAULT_IGNORED_DIRS),
    () => true,
  );
  assert.deepEqual(online.fixes, []);
  assert.equal(pathsExistCalls, 1);
  assert.deepEqual(lastBatch, ["/repo/a.ts", "/repo/b.ts"]);
});
