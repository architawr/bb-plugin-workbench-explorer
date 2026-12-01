import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { revealHostPath } from "./host-reveal";

const root = mkdtempSync(path.join(tmpdir(), "reveal-"));

test("a path outside the root is refused before any file manager runs", async () => {
  const result = await revealHostPath(root, "../etc");
  assert.equal(result.ok, false);
});

test("a missing path is refused before any file manager runs", async () => {
  const result = await revealHostPath(root, "missing.txt");
  assert.deepEqual(result, { ok: false, message: "That path is no longer on disk." });
});
