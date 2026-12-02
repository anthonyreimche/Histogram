// Safelight — founded and principally authored by Anthony Reimche.
// Copyright (C) 2026 Anthony Reimche. Licensed under the GNU GPL v3 with an
// attribution-preservation term (GPL v3 §7b) — see LICENSE. This notice must
// be preserved in derived versions.

// Live histogram with draggable tonal zones, drawn by core's Histogram
// component. Renders both at the top of the Develop sidebar and as a floating
// dockable window (View ▸ Histogram).

import { React, api } from "./rt";
import type { HistogramProps, HistogramZone } from "./safelight";

type DragPhase = Parameters<NonNullable<HistogramProps["onAdjust"]>>[2];

// Each histogram zone is the Basic slider of the same name; dragging a zone
// covers that slider's full range over ~300px of horizontal travel, snapped to
// that slider's step the way the slider snaps it.
export const DRAG_REF_PX = 300;

interface Drag {
  key: HistogramZone;
  min: number;
  max: number;
  step: number;
  startValue: number;
}

function zoneDrag(zone: HistogramZone, startValue: number): Drag | null {
  const spec = api.develop.controls.get(zone);
  if (spec?.kind !== "number" || spec.min == null || spec.max == null) return null;
  const step = spec.step ?? 10 ** -(spec.decimals ?? 0);
  return { key: zone, min: spec.min, max: spec.max, step, startValue };
}

function snapToStep(d: Drag, value: number): number {
  const snapped = Math.round((value - d.min) / d.step) * d.step + d.min;
  const places = (String(d.step).split(".")[1] ?? "").length;
  return Number(snapped.toFixed(places)) || 0;
}

// Isolated subscription so live histogram updates don't re-render the panels.
export function HistogramPanel() {
  const { Histogram } = api.components;
  const useDevelopStore = api.stores.useDevelopStore;
  const histogram = useDevelopStore((s) => s.histogram);
  const setParam = useDevelopStore((s) => s.setParam);
  const commitEdit = useDevelopStore((s) => s.commitEdit);
  const resetParams = useDevelopStore((s) => s.resetParams);
  const showClipping = useDevelopStore((s) => s.showClipping);
  const toggleClipping = useDevelopStore((s) => s.toggleClipping);
  const setShowClipping = useDevelopStore((s) => s.setShowClipping);

  const dragRef = React.useRef<Drag | null>(null);
  const pendingRef = React.useRef<number | null>(null);
  const rafRef = React.useRef<number | null>(null);

  const apply = () => {
    const d = dragRef.current;
    if (d && pendingRef.current != null) {
      setParam(d.key, pendingRef.current);
      pendingRef.current = null;
    }
  };

  const onAdjust = (zone: HistogramZone, deltaPx: number, phase: DragPhase) => {
    if (phase === "start") {
      dragRef.current = zoneDrag(zone, useDevelopStore.getState().params[zone]);
      return;
    }
    const d = dragRef.current;
    if (!d) return;
    if (phase === "end") {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      apply();
      dragRef.current = null;
      void commitEdit("Histogram");
      return;
    }
    // move: coalesce store writes to one per frame.
    const range = d.max - d.min;
    const next = Math.min(d.max, Math.max(d.min, d.startValue + (deltaPx / DRAG_REF_PX) * range));
    pendingRef.current = snapToStep(d, next);
    if (rafRef.current == null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        apply();
      });
    }
  };

  const onReset = (zone: HistogramZone) => {
    void resetParams([zone], "Histogram Reset");
  };

  return (
    <Histogram
      data={histogram}
      onAdjust={onAdjust}
      onReset={onReset}
      showClipping={showClipping}
      onToggleClipping={toggleClipping}
      onSetClipping={setShowClipping}
    />
  );
}
