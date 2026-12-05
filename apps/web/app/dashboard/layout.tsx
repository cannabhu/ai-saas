import type { Metadata } from "next";
import type { ReactNode } from "react";
import { APP_NAME } from "@askwell/shared";
import { Sidebar } from "../../components/dashboard/sidebar";
import { TopBar } from "../../components/dashboard/top-bar";

export const metadata: Metadata = {
  title: `Dashboard · ${APP_NAME}`,
};

export default function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[90rem] gap-4 p-2 md:p-4">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <TopBar />
        <main className="min-w-0 flex-1 px-1 pb-6 md:px-2">{children}</main>
      </div>
    </div>
  );
}
