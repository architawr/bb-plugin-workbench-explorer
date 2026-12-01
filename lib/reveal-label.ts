/**
 * The file manager a root's machine opens, read from the root's path shape:
 * the reveal runs on the host that owns the root, which can differ from the
 * device the explorer is viewed on.
 */
export function revealLabel(rootPath: string): string {
  if (/^\/(Users|Volumes)\//u.test(rootPath)) return "Reveal in Finder";
  if (/^[A-Za-z]:[\\/]/u.test(rootPath) || rootPath.startsWith("\\\\")) return "Reveal in File Explorer";
  return "Reveal in File Manager";
}
