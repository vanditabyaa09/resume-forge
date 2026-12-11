import type { Metadata } from "next";
import { Suspense } from "react";

import { Analyzer } from "@/components/analyzer";

export const metadata: Metadata = {
  title: "Analyze a resume | Folio",
  description:
    "Upload a resume PDF for an instant AI review, or screen a candidate against a job description.",
};

export default function AnalyzePage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16 sm:py-24">
      {/* The analyzer reads ?mode= from the URL, which needs a Suspense boundary. */}
      <Suspense fallback={<div className="mx-auto h-96 max-w-xl" />}>
        <Analyzer />
      </Suspense>
    </main>
  );
}
