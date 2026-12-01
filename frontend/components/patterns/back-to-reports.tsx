import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export function BackToReports() {
  return (
    <Link href="/reports" className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline md:min-h-8">
      <ArrowLeft className="size-4" aria-hidden /> All reports
    </Link>
  );
}
