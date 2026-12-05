"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import { ErrorState } from "../../components/ui/error-state";

export default function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <ErrorState onRetry={() => retry()} />;
}
