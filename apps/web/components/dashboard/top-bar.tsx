import { Panel } from "../ui/panel";
import { Brand } from "./brand";
import { MobileNav } from "./mobile-nav";
import { ProjectSwitcher } from "./project-switcher";
import { UserMenu } from "./user-menu";

/**
 * The header above the page content: the project switcher on every size; below 768 px
 * also the menu button and app name.
 * The `user-menu` slot on the right holds Clerk's user button.
 */
export function TopBar() {
  return (
    <Panel
      as="header"
      className="sticky top-2 z-40 flex h-14 items-center gap-2 px-3 md:top-4 md:px-4"
    >
      <MobileNav />
      <div className="hidden sm:block md:hidden">
        <Brand />
      </div>
      <div className="min-w-0 flex-1">
        <ProjectSwitcher />
      </div>
      <div data-slot="user-menu" className="flex min-w-9 items-center justify-end">
        <UserMenu />
      </div>
    </Panel>
  );
}
