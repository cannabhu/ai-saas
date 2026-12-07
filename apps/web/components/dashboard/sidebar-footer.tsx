import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

/** Pinned at the bottom of the sidebar and the mobile drawer: theme toggle, then the account. */
export function SidebarFooter() {
  return (
    <div className="mt-auto flex flex-col gap-2 border-t border-border pt-3">
      <ThemeToggle />
      <UserMenu />
    </div>
  );
}
