"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import DetectionCanvas from "@/components/DetectionCanvas";
import TopBar from "@/components/dashboard/TopBar";
import CommandConsole from "@/components/dashboard/CommandConsole";
import IncidentOverview from "@/components/dashboard/IncidentOverview";
import ResponseForces from "@/components/dashboard/ResponseForces";
import PriorityZones from "@/components/dashboard/PriorityZones";
import DetectionsTable from "@/components/dashboard/DetectionsTable";
import ResourcePlanPanel from "@/components/dashboard/ResourcePlanPanel";
import SurroundingsPanel from "@/components/dashboard/SurroundingsPanel";
import ValidationPanels from "@/components/dashboard/ValidationPanels";
import { DashboardTab } from "@/components/dashboard/types";
import { useCommandState } from "@/hooks/useCommandState";

const DisasterMap = dynamic(() => import("@/components/DisasterMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] w-full items-center justify-center rounded-xl border-2 border-[#2BA8A2]/35 bg-[#E8F6F5] text-sm font-semibold text-[#136F6A] lg:h-[540px]">
      Loading Leaflet map...
    </div>
  ),
});

const VALID_TABS: DashboardTab[] = ["forces", "surroundings", "response", "imagery"];

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<DashboardTab>("surroundings");
  const s = useCommandState();

  const selectTab = useCallback((tab: DashboardTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#${tab}`);
    }
  }, []);

  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash.replace(/^#/, "") as DashboardTab;
      if (VALID_TABS.includes(hash)) {
        setActiveTab(hash);
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const statusText = s.loading
    ? "Analyzing imagery..."
    : s.result
    ? s.result.mode === "offline_simulation"
      ? `Offline simulation, ${s.result.detections.length} detections`
      : `Analysis complete, ${s.result.detections.length} detections`
    : s.imageDataUrl
    ? "Imagery ready"
    : "Standby";

  const inspectEvidence = (id: string) => {
    s.setSelectedDetId(id);
    selectTab("imagery");
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#EFF8F7] text-[#0F172A]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#FFD23F] focus:px-4 focus:py-2 focus:text-xs focus:font-extrabold focus:text-[#0F172A]"
      >
        Skip to main content
      </a>

      <TopBar
        activeTab={activeTab}
        onTabChange={selectTab}
        statusText={statusText}
        loading={s.loading}
        hasImage={Boolean(s.imageDataUrl)}
        onLoadSample={s.loadSample}
        onAnalyze={() => s.runAnalysis(false)}
        onSimulate={() => s.runAnalysis(true)}
      />

      <main id="main-content" className="mx-auto max-w-[1600px] p-4">
        {s.error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border-2 border-[#EF6C4A] bg-[#FFF0EC] px-4 py-3 text-xs font-medium text-[#9A2B12]"
          >
            <strong>Error:</strong> {s.error}
          </div>
        )}

        {s.result?.mode === "offline_simulation" && (
          <div className="mb-4 rounded-xl border-2 border-[#E6B800] bg-[#FFF8E7] px-4 py-2.5 text-xs font-medium text-[#7C4D00]">
            <strong>OFFLINE SIMULATION MODE:</strong> Detections and agent reasoning are simulated for demo reliability; georeferencing, OSM fallback, and route-hazard checks ran live in code.
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="hidden min-w-0 space-y-4 xl:col-span-3 xl:block">
            <CommandConsole resources={s.resources} onToggleDispatch={s.toggleDispatch} />
            <IncidentOverview
              imageDataUrl={s.imageDataUrl}
              imageWidth={s.imageSize.w}
              imageHeight={s.imageSize.h}
              detections={s.result?.detections ?? []}
              selectedDetId={s.selectedDetId}
              onSelectDetection={s.setSelectedDetId}
              topZone={s.priorityZones[0]}
              onOpenDetectionsTable={() => selectTab("imagery")}
              pickPointMode={s.pickPointMode}
              onPickPoint={(px, py) => s.setPendingPixel({ px, py })}
              validationPins={s.validationPins}
            />
          </div>

          <div className="order-1 min-w-0 space-y-4 xl:order-2 xl:col-span-6">
            <section aria-label="Operational map" className="cc-panel p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="cc-heading">Tactical Map</h2>
                <span className="font-mono text-xs font-bold text-[#136F6A]">
                  {s.effectiveCoords.lat.toFixed(5)}, {s.effectiveCoords.lon.toFixed(5)}
                </span>
              </div>
              <DisasterMap
                lat={s.effectiveCoords.lat}
                lon={s.effectiveCoords.lon}
                altitudeM={s.effectiveCoords.alt}
                detections={s.result?.detections ?? []}
                selectedId={s.selectedDetId}
                onSelectDetection={s.setSelectedDetId}
                bounds={s.georefMode === "georeferenced" ? s.parsedBounds : undefined}
                zones={s.priorityZones}
                resources={s.resources}
                osmFacilities={s.result?.osm_context?.facilities ?? []}
                resourcePlan={s.result?.resource_plan ?? []}
              />
              <p className="mt-1.5 text-xs text-[#475569]">
                {s.georefMode === "georeferenced"
                  ? "Imagery bounds shown; facilities & routes are assumed/simulated."
                  : "UAV coordinates, facilities & routes are assumed/simulated."}
              </p>
            </section>

            <div
              id={`panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`tab-${activeTab}`}
              className="space-y-4"
            >
              {activeTab === "forces" && (
                <div className="space-y-4">
                  <CommandConsole resources={s.resources} onToggleDispatch={s.toggleDispatch} />
                  <ResponseForces resources={s.resources} />
                </div>
              )}

              {activeTab === "surroundings" && (
                <SurroundingsPanel
                  sampleLabel={s.sampleLabel}
                  georefMode={s.georefMode}
                  onModeChange={s.setGeorefMode}
                  form={s.form}
                  imageSize={s.imageSize}
                  onUpdateField={s.updateField}
                  boundsForm={s.boundsForm}
                  onUpdateBounds={s.setBoundsForm}
                  attribution={s.attribution}
                  onUpdateAttribution={s.setAttribution}
                  onFileSelected={s.handleFile}
                />
              )}

              {activeTab === "response" && (
                <div className="space-y-4">
                  <div className="xl:hidden">
                    <PriorityZones zones={s.priorityZones} onSelectEvidence={inspectEvidence} />
                  </div>
                  <ResourcePlanPanel
                    resourcePlan={s.result?.resource_plan ?? []}
                    agentTrace={s.result?.agent_trace ?? []}
                    osmContext={s.result?.osm_context}
                    population={s.result?.population}
                    model={s.result?.model}
                    durationMs={s.result?.duration_ms}
                    droppedCount={s.result?.dropped_count}
                    analysisIncomplete={s.result?.analysis_incomplete}
                    onSelectEvidence={inspectEvidence}
                  />
                </div>
              )}

              {activeTab === "imagery" && (
                <div className="space-y-4">
                  {s.imageDataUrl && (
                    <section aria-label="Annotated UAV imagery" className="cc-panel p-4">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <h2 className="cc-heading">Annotated Imagery &amp; Reference Points</h2>
                        <span className="text-[11px] font-medium text-[#475569]">
                          Click a box to select or enable Pick point below
                        </span>
                      </div>
                      <DetectionCanvas
                        imageSrc={s.imageDataUrl}
                        imageWidth={s.imageSize.w}
                        imageHeight={s.imageSize.h}
                        detections={s.result?.detections ?? []}
                        selectedId={s.selectedDetId}
                        onSelectDetection={s.setSelectedDetId}
                        pickPointMode={s.pickPointMode}
                        onPickPoint={(px, py) => s.setPendingPixel({ px, py })}
                        validationPins={s.validationPins}
                      />
                    </section>
                  )}
                  <ValidationPanels
                    syntheticEval={s.syntheticEval}
                    realValidation={s.realValidation}
                    hasImage={Boolean(s.imageDataUrl)}
                    pickPointMode={s.pickPointMode}
                    onTogglePickMode={() => s.setPickPointMode((v) => !v)}
                    pendingPixel={s.pendingPixel}
                    trueLatInput={s.trueLatInput}
                    onTrueLatChange={s.setTrueLatInput}
                    trueLonInput={s.trueLonInput}
                    onTrueLonChange={s.setTrueLonInput}
                    onAddPoint={s.addValidationPoint}
                    onClearPoints={s.clearValidationPoints}
                  />
                  <DetectionsTable
                    detections={s.result?.detections ?? []}
                    selectedId={s.selectedDetId}
                    onSelectDetection={s.setSelectedDetId}
                    onExportGeoJson={s.exportGeoJson}
                    onExportCsv={s.exportCsv}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="order-3 hidden min-w-0 space-y-4 xl:col-span-3 xl:block">
            <ResponseForces resources={s.resources} />
            <PriorityZones zones={s.priorityZones} onSelectEvidence={inspectEvidence} />
          </div>
        </div>
      </main>
    </div>
  );
}
