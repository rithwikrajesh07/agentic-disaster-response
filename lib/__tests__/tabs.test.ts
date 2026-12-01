import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { jsx: true });
const TabsModule = (await jiti.import("../../components/tabs/Tabs.tsx")) as {
  default: React.ComponentType<{
    tabs: Array<{
      id: string;
      label: string;
      keepMounted?: boolean;
      render: () => React.ReactNode;
    }>;
    activeId: string;
    onChange: (id: string) => void;
  }>;
  getNextTabIndex: (currentIndex: number, key: string, total: number) => number | null;
};
const EmptyModule = (await jiti.import(
  "../../components/tabs/EmptyAnalysisState.tsx"
)) as {
  default: React.ComponentType<{
    title: string;
    description: string;
    onGoToInput: () => void;
  }>;
};

const Tabs = TabsModule.default;
const { getNextTabIndex } = TabsModule;
const EmptyAnalysisState = EmptyModule.default;

describe("WAI-ARIA Tabs component", () => {
  const sampleTabs = [
    {
      id: "input",
      label: "Input",
      render: () => React.createElement("p", null, "Input content"),
    },
    {
      id: "detections",
      label: "Detections",
      render: () => React.createElement("p", null, "Detections content"),
    },
    {
      id: "map",
      label: "Map",
      keepMounted: true,
      render: () => React.createElement("p", null, "Map content"),
    },
  ];

  it("renders tablist, tab, tabpanel roles and ARIA attributes", () => {
    const html = renderToStaticMarkup(
      React.createElement(Tabs, {
        tabs: sampleTabs,
        activeId: "detections",
        onChange: () => {},
      })
    );

    assert.ok(html.includes('role="tablist"'));
    assert.ok(html.includes('role="tab"'));
    assert.ok(html.includes('role="tabpanel"'));
    assert.ok(html.includes('id="tab-detections"'));
    assert.ok(html.includes('aria-controls="panel-detections"'));
    assert.ok(html.includes('aria-labelledby="tab-detections"'));
    assert.ok(html.includes('aria-selected="true"'));
    assert.ok(html.includes('aria-selected="false"'));
    // Roving tabindex: active is 0, inactive is -1
    assert.ok(html.includes('tabindex="0"') || html.includes('tabIndex="0"'));
    assert.ok(html.includes('tabindex="-1"') || html.includes('tabIndex="-1"'));
  });

  it("shows only the active panel and hides keepMounted inactive panels", () => {
    const html = renderToStaticMarkup(
      React.createElement(Tabs, {
        tabs: sampleTabs,
        activeId: "detections",
        onChange: () => {},
      })
    );

    // Active panel visible
    assert.ok(html.includes("Detections content"));
    // Non-keepMounted inactive panel not rendered
    assert.ok(!html.includes("Input content"));
    // keepMounted inactive panel stays in DOM with hidden attribute
    assert.ok(html.includes("Map content"));
    assert.ok(html.includes('id="panel-map"'));
    assert.ok(html.includes("hidden"));
  });

  it("supports ArrowLeft, ArrowRight, Home, and End keyboard navigation", () => {
    assert.equal(getNextTabIndex(0, "ArrowRight", 7), 1);
    assert.equal(getNextTabIndex(6, "ArrowRight", 7), 0);
    assert.equal(getNextTabIndex(0, "ArrowLeft", 7), 6);
    assert.equal(getNextTabIndex(3, "ArrowLeft", 7), 2);
    assert.equal(getNextTabIndex(4, "Home", 7), 0);
    assert.equal(getNextTabIndex(1, "End", 7), 6);
    assert.equal(getNextTabIndex(1, "Enter", 7), null);
  });

  it("renders pre-analysis empty state with Go to Input button", () => {
    const html = renderToStaticMarkup(
      React.createElement(EmptyAnalysisState, {
        title: "No Detections Yet",
        description: "Run analysis first.",
        onGoToInput: () => {},
      })
    );
    assert.ok(html.includes("No Detections Yet"));
    assert.ok(html.includes("Go to Input tab"));
  });
});
