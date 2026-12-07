import { redirect } from "next/navigation";

/** Usage moved into each project (/dashboard/projects/[id]/usage). Old links land on the projects list. */
export default function UsagePage(): never {
  redirect("/dashboard");
}
