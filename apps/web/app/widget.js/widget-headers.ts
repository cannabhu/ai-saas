export const WIDGET_HEADERS = {
  "Content-Type": "application/javascript; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  // Short: the URL never changes for customers, so a new deploy must reach them soon.
  "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=60",
  "X-Content-Type-Options": "nosniff",
} as const;
