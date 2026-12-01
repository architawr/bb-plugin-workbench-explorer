import { execFile, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { promisify } from "node:util";
import { resolveUnderRoot } from "./paths";

const execFileAsync = promisify(execFile);

export type RevealResult = { ok: true; message: null } | { ok: false; message: string };

let cachedWsl: boolean | undefined;
function isWsl(): boolean {
  if (cachedWsl !== undefined) return cachedWsl;
  if (process.platform !== "linux") {
    cachedWsl = false;
    return false;
  }
  try {
    cachedWsl = readFileSync("/proc/sys/kernel/osrelease", "utf8").includes("microsoft");
  } catch {
    cachedWsl = false;
  }
  return cachedWsl;
}

/** Launch a GUI app without waiting on its (unreliable) exit code. */
function spawnDetached(command: string, args: string[]): void {
  const proc = spawn(command, args, { detached: true, stdio: "ignore" });
  proc.on("error", () => {});
  proc.unref();
}

/**
 * Select an item in this machine's file manager (Finder / File Explorer /
 * Files). Runs in the host process, so a root on a paired Mac opens Finder on
 * that Mac even when the BB server itself runs on a headless Linux box.
 * The relative path is lexically confined to the root.
 */
export async function revealHostPath(rootPath: string, relativePath: string): Promise<RevealResult> {
  let absolute: string;
  try {
    absolute = resolveUnderRoot(rootPath, relativePath);
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : "That path is not in the workspace." };
  }
  if (!existsSync(absolute)) return { ok: false, message: "That path is no longer on disk." };

  try {
    if (process.platform === "darwin") {
      // `-R` selects the item in its parent folder instead of opening it.
      await execFileAsync("open", ["-R", absolute]);
      return { ok: true, message: null };
    }
    if (process.platform === "win32") {
      spawnDetached("explorer", [`/select,${absolute}`]);
      return { ok: true, message: null };
    }
    if (isWsl()) {
      const { stdout } = await execFileAsync("wslpath", ["-w", absolute]);
      spawnDetached("/mnt/c/Windows/explorer.exe", [`/select,${stdout.trim()}`]);
      return { ok: true, message: null };
    }
    await execFileAsync("xdg-open", [absolute]);
    return { ok: true, message: null };
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    return { ok: false, message: `Could not open the file manager on this machine: ${detail}` };
  }
}
