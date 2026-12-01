"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Tabs, { TabDefinition } from "@/components/tabs/Tabs";
import SummaryStrip from "@/components/tabs/SummaryStrip";
import InputTab from "@/components/tabs/InputTab";
import DetectionsTab from "@/components/tabs/DetectionsTab";
import AgentsTab from "@/components/tabs/AgentsTab";
import ResponsePlanTab from "@/components/tabs/ResponsePlanTab";
import ExportAboutTab from "@/components/tabs/ExportAboutTab";
import { useDisasterAnalysis } from "@/hooks/useDisasterAnalysis";

const MapTab = dynamic(() => import("@/components/tabs/MapTab"), {
  ssr: false,
  loading: () => (
    <div className="cc-panel p-6 text-center text-xs text-slate-300">
      Loading map view...
    </div>
  ),
});

const GeoreferencingTab = dynamic(
  () => import("@/components/tabs/GeoreferencingTab"),
  {
    loading: () => (
      <div className="cc-panel p-6 text-center text-xs text-slate-300">
        Loading georeferencing panel...
      </div>
    ),
  }
);

const VALID_TAB_IDS = [
  "input",
  "detections",
  "map",
  "agents",
  "response-plan",
  "georeferencing",
  "export-about",
] as const;

type TabId = (typeof VALID_TAB_IDS)[number];

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<TabId>("input");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const detectionsHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const selectTab = useCallback((id: string) => {
    if ((VALID_TAB_IDS as readonly string[]).includes(id)) {
      setActiveTab(id as TabId);
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `#${id}`);
      }
    }
  }, []);

  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if ((VALID_TAB_IDS as readonly string[]).includes(hash)) {
        setActiveTab(hash as TabId);
      }
    };
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, []);

  const handleAnalysisComplete = useCallback(
    (count: number) => {
      setLiveAnnouncement(`Analysis complete, ${count} detections`);
      selectTab("detections");
      setTimeout(() => {
        detectionsHeadingRef.current?.focus();
      }, 40);
    },
    [selectTab]
  );

  const state = useDisasterAnalysis(handleAnalysisComplete);

  const statusText = state.loading
    ? "Analyzing imagery..."
    : state.result
    ? `Complete (${state.result.detections.length} detections)`
    : state.imageDataUrl
    ? "Imagery ready"
    : "Standby";

  const goToInput = useCallback(() => selectTab("input"), [selectTab]);

  const inspectDetection = useCallback(
    (id: string) => {
      state.setSelectedDetId(id);
      selectTab("detections");
    },
    [state, selectTab]
  );

  const tabs: TabDefinition[] = useMemo(
    () => [
      {
        id: "input",
        label: "Input",
        render: () => (
          <InputTab
            imageDataUrl={state.imageDataUrl}
            imageSize={state.imageSize}
            sampleLabel={state.sampleLabel}
            georefMode={state.georefMode}
            onModeChange={state.setGeorefMode}
            form={state.form}
            onUpdateField={state.updateField}
            boundsForm={state.boundsForm}
            onUpdateBounds={state.setBoundsForm}
            attribution={state.attribution}
            onUpdateAttribution={state.setAttribution}
            loading={state.loading}
            onFileSelected={state.handleFile}
            onLoadSample={state.loadSample}
            onAnalyze={state.runAnalysis}
          />
        ),
      },
      {
        id: "detections",
        label: "Detections",
        render: () => (
          <DetectionsTab
            headingRef={detectionsHeadingRef}
            imageDataUrl={state.imageDataUrl}
            imageSize={state.imageSize}
            result={state.result}
            selectedDetId={state.selectedDetId}
            onSelectDetection={state.setSelectedDetId}
            onExportGeoJson={state.exportGeoJson}
            onExportCsv={state.exportCsv}
            onGoToInput={goToInput}
          />
        ),
      },
      {
        id: "map",
        label: "Map",
        keepMounted: true,
        render: () => (
          <MapTab
            isActive={activeTab === "map"}
            coords={state.effectiveCoords}
            georefMode={state.georefMode}
            bounds={
              state.georefMode === "georeferenced" ? state.parsedBounds : undefined
            }
            result={state.result}
            selectedDetId={state.selectedDetId}
            onSelectDetection={state.setSelectedDetId}
            zones={state.priorityZones}
            resources={state.resources}
            onGoToInput={goToInput}
          />
        ),
      },
      {
        id: "agents",
        label: "Agents",
        render: () => (
          <AgentsTab
            result={state.result}
            zones={state.priorityZones}
            onInspectDetection={inspectDetection}
            onGoToInput={goToInput}
          />
        ),
      },
      {
        id: "response-plan",
        label: "Response plan",
        render: () => (
          <ResponsePlanTab
            result={state.result}
            resources={state.resources}
            onToggleDispatch={state.toggleDispatch}
            zones={state.priorityZones}
            onInspectDetection={inspectDetection}
            onGoToInput={goToInput}
          />
        ),
      },
      {
        id: "georeferencing",
        label: "Georeferencing",
        render: () => (
          <GeoreferencingTab
            result={state.result}
            imageDataUrl={state.imageDataUrl}
            imageSize={state.imageSize}
            syntheticEval={state.syntheticEval}
            realValidation={state.realValidation}
            pickPointMode={state.pickPointMode}
            onTogglePickMode={() => state.setPickPointMode((v) => !v)}
            pendingPixel={state.pendingPixel}
            onPickPoint={(px, py) => state.setPendingPixel({ px, py })}
            validationPins={state.validationPins}
            trueLatInput={state.trueLatInput}
            onTrueLatChange={state.setTrueLatInput}
            trueLonInput={state.trueLonInput}
            onTrueLonChange={state.setTrueLonInput}
            onAddPoint={state.addValidationPoint}
            onClearPoints={state.clearValidationPoints}
            onGoToInput={goToInput}
          />
        ),
      },
      {
        id: "export-about",
        label: "Export & About",
        render: () => (
          <ExportAboutTab
            result={state.result}
            attribution={state.attribution}
            onExportGeoJson={state.exportGeoJson}
            onExportCsv={state.exportCsv}
          />
        ),
      },
    ],
    [activeTab, state, goToInput, inspectDetection]
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#040b16] text-slate-100">
      <header className="border-b border-cyan-500/30 bg-[#061224]/95 px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold tracking-wide text-white sm:text-lg">
              AEGIS<span className="text-cyan-400">UAV</span> COMMAND
            </h1>
            <p className="text-[11px] text-slate-300">
              Disaster Assessment &amp; Emergency Coordination
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span
              role="status"
              aria-live="polite"
              className="rounded border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 font-semibold text-cyan-200"
            >
              {liveAnnouncement || statusText}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 p-4">
        <SummaryStrip
          totalDetections={state.result?.detections.length ?? 0}
          damageCounts={state.damageCounts}
          topZone={state.priorityZones[0]}
          statusText={statusText}
          loading={state.loading}
        />

        {state.error && (
          <div
            role="alert"
            className="rounded-lg border border-red-400/50 bg-red-500/15 px-4 py-3 text-xs text-red-200"
          >
            <strong>Error:</strong> {state.error}
          </div>
        )}

        <Tabs tabs={tabs} activeId={activeTab} onChange={selectTab} />
      </main>
    </div>
  );
}
