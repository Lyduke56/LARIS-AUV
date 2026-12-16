import { Suspense } from "react";
import { ReportView } from "./ReportView";

// The dive id comes from ?id= (a query string, because a static export
// cannot prerender a dynamic route for dives that do not exist yet).
export default function ReportPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl p-4"><div className="panel p-6 text-base text-ink-2">Loading the report.</div></div>}>
      <ReportView />
    </Suspense>
  );
}
