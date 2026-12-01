import { spawn } from "node:child_process";

export type OsActionResult = { ok: true } | { ok: false; message: string };

function fail(cause: unknown, fallback: string): OsActionResult {
  const message = cause instanceof Error ? cause.message : fallback;
  return { ok: false, message };
}

/**
 * Try one clipboard command via stdin.
 */
function trySpawnClipboard(command: string, args: string[], text: string): Promise<OsActionResult> {
  return new Promise((resolve) => {
    const proc = spawn(command, args);
    proc.on("error", (err) => resolve(fail(err, "Could not copy to the clipboard.")));
    proc.on("close", (code) => {
      if (code === 0) resolve({ ok: true });
      else resolve(fail(new Error(`Process exited with code ${code}`), "Could not copy to the clipboard."));
    });
    proc.stdin.write(text);
    proc.stdin.end();
  });
}

/** Put a plain-text string on the system clipboard. */
export async function copyTextToClipboard(
  text: string,
): Promise<OsActionResult> {
  if (process.platform === "darwin") {
    return trySpawnClipboard("pbcopy", [], text);
  }
  if (process.platform === "win32") {
    return trySpawnClipboard("clip", [], text);
  }
  const linuxCommands: Array<[string, string[]]> = [
    ["xclip", ["-selection", "clipboard"]],
    ["xsel", ["--clipboard", "--input"]],
    ["clip.exe", []],
    ["/mnt/c/Windows/System32/clip.exe", []],
  ];
  for (const [command, args] of linuxCommands) {
    const result = await trySpawnClipboard(command, args, text);
    if (result.ok) return result;
  }
  return {
    ok: false,
    message: "Could not copy to the clipboard. Install xclip or run in a graphical environment.",
  };
}
