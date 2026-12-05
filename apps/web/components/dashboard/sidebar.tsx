import { Panel } from "../ui/panel";
import { Brand } from "./brand";
import { NavList } from "./nav-list";

/** The desktop sidebar (768 px and wider). */
export function Sidebar() {
  return (
    <Panel
      as="aside"
      className="sticky top-4 hidden h-[calc(100dvh-2rem)] w-60 shrink-0 flex-col gap-6 p-4 md:flex"
    >
      <div className="px-2 pt-1">
        <Brand />
      </div>
      <nav aria-label="Dashboard">
        <NavList />
      </nav>
    </Panel>
  );
}
