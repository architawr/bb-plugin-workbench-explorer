import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ChatPathBridge } from "@/components/ChatPathBridge";
import { RAIL_EVENT, readStoredOpen, toggleRailOpen } from "@/lib/rail-state";

/**
 * The show/hide button, in the thread header's action row. BB places and
 * styles that row itself, so the button follows changes to BB's chrome; an
 * earlier version portalled it into the window title bar and broke when BB
 * 0.47 moved its own title-bar controls. The slot is also the one place a
 * thread's own navigation is in reach, which file opens and chat path
 * reveals go through.
 */
export function FileExplorerHeaderAction({ threadId }: { threadId: string }) {
  const [open, setOpen] = useState(() => readStoredOpen(true));
  useEffect(() => {
    const onRailEvent = (event: Event) => {
      const next = (event as CustomEvent<boolean>).detail;
      if (typeof next === "boolean") setOpen(next);
    };
    window.addEventListener(RAIL_EVENT, onRailEvent);
    return () => window.removeEventListener(RAIL_EVENT, onRailEvent);
  }, []);

  return (
    <>
      <ChatPathBridge threadId={threadId} />
      <Button type="button" variant="ghost" size="icon" className="size-7"
        aria-label={open ? "Hide file explorer (⌘B)" : "Show file explorer (⌘B)"}
        aria-pressed={open}
        onClick={toggleRailOpen}>
        <Icon name="FileText" className="size-4" />
      </Button>
    </>
  );
}
