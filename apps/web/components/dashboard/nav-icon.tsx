import type { NavIconName } from "./nav-items";

const paths: Record<NavIconName, string> = {
  projects: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  overview: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  knowledge: "M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2zM4 5v16M8 7h6",
  conversations: "M4 5h16v11H9l-5 4z",
  customize: "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4",
  install: "M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14",
  usage: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  billing: "M3 6h18v12H3zM3 10h18M7 15h3",
};

/** A small line icon for a nav item. Uses currentColor. */
export function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 shrink-0"
    >
      <path d={paths[name]} />
    </svg>
  );
}
