"use client";

import React from "react";
import CommandConsole from "@/components/dashboard/CommandConsole";
import ResponseForces from "@/components/dashboard/ResponseForces";
import PriorityZones from "@/components/dashboard/PriorityZones";
import type { PriorityZone, SimulatedResource } from "@/components/dashboard/types";
import type { AnalyzeResponse } from "@/lib/types";
import EmptyAnalysisState from "./EmptyAnalysisState";

interface ResponsePlanTabProps {
  result: AnalyzeResponse | null;
  resources: SimulatedResource[];
  onToggleDispatch: (id: string) => void;
  zones: PriorityZone[];
  onInspectDetection: (id: string) => void;
  onGoToInput: () => void;
}

export default function ResponsePlanTab({
  result,
  resources,
  onToggleDispatch,
  zones,
  onInspectDetection,
  onGoToInput,
}: ResponsePlanTabProps) {
  if (!result) {
    return (
      <EmptyAnalysisState
        title="Response Plan Pending"
        description="Analyze imagery on the Input tab to generate priority zones and assign simulated response units."
        onGoToInput={onGoToInput}
      />
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-5">
        <CommandConsole resources={resources} onToggleDispatch={onToggleDispatch} />
      </div>
      <div className="space-y-4 lg:col-span-7">
        <ResponseForces resources={resources} />
        <PriorityZones zones={zones} onSelectEvidence={onInspectDetection} />
      </div>
    </div>
  );
}
