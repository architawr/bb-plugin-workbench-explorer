import { test } from "node:test";
import assert from "node:assert/strict";
import { revealLabel } from "./reveal-label";

test("macOS roots reveal in Finder", () => {
  assert.equal(revealLabel("/Users/me/Development/app"), "Reveal in Finder");
  assert.equal(revealLabel("/Volumes/Work/app"), "Reveal in Finder");
});

test("Windows roots reveal in File Explorer", () => {
  assert.equal(revealLabel("C:\\Users\\me\\app"), "Reveal in File Explorer");
  assert.equal(revealLabel("\\\\server\\share"), "Reveal in File Explorer");
});

test("other roots reveal in the file manager", () => {
  assert.equal(revealLabel("/home/me/app"), "Reveal in File Manager");
});
