"use client";

import React from "react";

interface EmptyAnalysisStateProps {
  title: string;
  description: string;
  onGoToInput: () => void;
}

export default function EmptyAnalysisState({
  title,
  description,
  onGoToInput,
}: EmptyAnalysisStateProps) {
  return (
    <section className="cc-panel p-6 text-center">
      <h2 className="cc-heading">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-xs text-slate-300">{description}</p>
      <button
        type="button"
        onClick={onGoToInput}
        className="mt-4 rounded bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-300"
      >
        Go to Input tab
      </button>
    </section>
  );
}
