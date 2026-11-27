"use client";

import React, { useState, useRef } from "react";
import {
  ZoomIn,
  ZoomOut,
  Sun,
  Contrast as ContrastIcon,
  RefreshCw,
  Tag,
  Crosshair,
  Pencil,
  Target,
  Eye,
  EyeOff,
  Award,
  RotateCcw
} from "lucide-react";
import { MedicalScanItem } from "@/lib/medicalData";
import {
  extractGroundTruthTargets,
  normalizeStudentSelection,
  evaluatePathologyChallenge,
  type PathologyChallengeEvaluation,
} from "@/lib/pathologyChallenge";

interface DiagnosticViewerProps {
  scan: MedicalScanItem;
  onSelectRelatedScan?: (scanId: string) => void;
}

export default function DiagnosticViewer({ scan }: DiagnosticViewerProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const [isInverted, setIsInverted] = useState(false);
  const [contrastLevel, setContrastLevel] = useState(100);
  const [brightnessLevel, setBrightnessLevel] = useState(100);
  const [showOverlay, setShowOverlay] = useState(true);
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [isRulerActive, setIsRulerActive] = useState(false);
  const [customRuler, setCustomRuler] = useState<{
    start: { x: number; y: number } | null;
    current: { x: number; y: number } | null;
    distanceMm: number | null;
  }>({ start: null, current: null, distanceMm: null });
  // True only while the mouse button is held down during a measurement.
  const [isMeasuring, setIsMeasuring] = useState(false);

  // Spot-the-Pathology Exam Mode state
  const [isExamMode, setIsExamMode] = useState(false);
  const [isDrawingBox, setIsDrawingBox] = useState(false);
  const [boxDraft, setBoxDraft] = useState<{
    start: { x: number; y: number } | null;
    current: { x: number; y: number } | null;
  }>({ start: null, current: null });
  const [examEvaluation, setExamEvaluation] = useState<PathologyChallengeEvaluation | null>(null);
  const [revealGroundTruth, setRevealGroundTruth] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const innerStageRef = useRef<HTMLDivElement>(null);

  const groundTruthTargets = React.useMemo(
    () => extractGroundTruthTargets(scan),
    [scan],
  );

  // Automatically reset viewport and any prior exam attempt whenever active scan changes
  React.useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsRulerActive(false);
    setCustomRuler({ start: null, current: null, distanceMm: null });
    setIsDrawingBox(false);
    setBoxDraft({ start: null, current: null });
    setExamEvaluation(null);
    setRevealGroundTruth(false);
  }, [scan.id, scan.image]);

  // Mouse wheel zoom. React's onWheel is passive, so preventDefault() there can't stop the
  // page from scrolling; a native non-passive listener can.
  React.useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      setZoom((prev) => Math.min(Math.max(0.4, Number((prev + delta).toFixed(2))), 4.0));
    };
    stage.addEventListener("wheel", handleWheel, { passive: false });
    return () => stage.removeEventListener("wheel", handleWheel);
  }, []);

  const getNormalizedCoords = (e: React.MouseEvent): { x: number; y: number } | null => {
    const el = innerStageRef.current ?? stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  // Pan / Drag / Ruler / Exam Mode bounding-box handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (isExamMode) {
      const coords = getNormalizedCoords(e);
      if (!coords) return;
      setBoxDraft({ start: coords, current: coords });
      setExamEvaluation(null);
      setRevealGroundTruth(false);
      setIsDrawingBox(true);
      return;
    }

    if (isRulerActive) {
      const coords = getNormalizedCoords(e);
      if (!coords) return;
      setCustomRuler({
        start: coords,
        current: coords,
        distanceMm: 0,
      });
      setIsMeasuring(true);
      return;
    }

    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isExamMode) {
      if (!isDrawingBox || !boxDraft.start) return;
      const coords = getNormalizedCoords(e);
      if (!coords) return;
      setBoxDraft((prev) => ({ ...prev, current: coords }));
      return;
    }

    if (isRulerActive) {
      if (!isMeasuring || !customRuler.start) return;
      const coords = getNormalizedCoords(e);
      if (!coords) return;
      const dx = (coords.x - customRuler.start.x) * 2.8; // scale calibration to mm
      const dy = (coords.y - customRuler.start.y) * 2.8;
      const dist = Math.round(Math.sqrt(dx * dx + dy * dy));
      setCustomRuler((prev) => ({
        ...prev,
        current: coords,
        distanceMm: dist,
      }));
      return;
    }

    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handleMouseUp = () => {
    if (isExamMode && isDrawingBox && boxDraft.start && boxDraft.current) {
      const primary = groundTruthTargets[0];
      const defaultSize = primary
        ? {
            width: Math.max(12, primary.box.xMax - primary.box.xMin),
            height: Math.max(12, primary.box.yMax - primary.box.yMin),
          }
        : { width: 24, height: 20 };
      const studentBox = normalizeStudentSelection(boxDraft.start, boxDraft.current, defaultSize);
      const evaluation = evaluatePathologyChallenge(studentBox, groundTruthTargets);
      setExamEvaluation(evaluation);
      setRevealGroundTruth(true);
      setIsDrawingBox(false);
      return;
    }

    setIsDrawingBox(false);
    setIsDragging(false);
    setIsMeasuring(false);
  };

  const toggleExamMode = () => {
    setIsExamMode((prev) => {
      const next = !prev;
      if (next) {
        setIsRulerActive(false);
      }
      setIsDrawingBox(false);
      setBoxDraft({ start: null, current: null });
      setExamEvaluation(null);
      setRevealGroundTruth(false);
      return next;
    });
  };

  const resetExamAttempt = () => {
    setIsDrawingBox(false);
    setBoxDraft({ start: null, current: null });
    setExamEvaluation(null);
    setRevealGroundTruth(false);
  };

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsInverted(false);
    setContrastLevel(100);
    setBrightnessLevel(100);
    setShowOverlay(true);
    setShowAnnotations(true);
    setIsRulerActive(false);
    setCustomRuler({ start: null, current: null, distanceMm: null });
    resetExamAttempt();
  };

  // In Exam Mode, faculty ellipses, arrows, and finding spoilers stay hidden until graded/revealed.
  const showFacultyVectors = isExamMode ? revealGroundTruth : showOverlay;
  const showFacultyLabels = isExamMode ? revealGroundTruth : showAnnotations;

  // On-image label: the scan's primary finding, e.g. "Lower Lobe Opacity / Infiltration".
  const [labelMain, labelSub] = (scan.annotations[0]?.label ?? "").split(" / ");

  return (
    <div className="w-full h-full flex-1 flex flex-col bg-[#0b1017] rounded-xl border border-[#1b2636] shadow-xl overflow-hidden min-w-0">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#101722] border-b border-[#1b2636] text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-white tracking-wide uppercase text-[11px] sm:text-xs">
            PATIENT CASE {scan.patientCase} - DIAGNOSTIC VIEWER
          </span>
          <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-blue-950/80 border border-blue-800/60 text-blue-400 font-mono text-[10px]">
            {scan.modality}
          </span>
        </div>

        {/* Diagnostic Metadata Pill & Exam Mode Toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-agent-id="exam-mode-header-btn"
            data-testid="exam-mode-header-btn"
            aria-label="Toggle Spot-the-Pathology Exam Mode"
            onClick={toggleExamMode}
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-semibold border transition-colors ${
              isExamMode
                ? "bg-amber-600/30 text-amber-200 border-amber-500/60 shadow-sm"
                : "bg-[#182332] hover:bg-[#223145] text-gray-300 border-[#223145]"
            }`}
            title="Hide faculty clues and spot pathology via IoU heatmap grading"
          >
            <Target className="w-3.5 h-3.5 text-amber-400" />
            <span>{isExamMode ? "Exam Mode: ON" : "Exam Mode"}</span>
          </button>
          <span className="text-[11px] text-gray-400 hidden md:inline">
            Patient: {scan.patientGender}, {scan.patientAge}y
          </span>
          <div className="px-2.5 py-0.5 rounded bg-[#182332] border border-[#223145] text-cyan-400 text-[11px] font-mono font-medium">
            {scan.badge}
          </div>
        </div>
      </div>

      {/* Exam Mode Challenge HUD */}
      {isExamMode && (
        <div
          data-agent-id="exam-mode-hud"
          data-testid="exam-mode-hud"
          className="px-3.5 py-2 bg-[#141923] border-b border-amber-500/40 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          {examEvaluation ? (
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <span
                data-agent-id="exam-score-badge"
                data-testid="exam-score-badge"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[11px] border ${
                  examEvaluation.grade === "full"
                    ? "bg-emerald-950/80 text-emerald-300 border-emerald-600/60"
                    : examEvaluation.grade === "partial"
                    ? "bg-amber-950/80 text-amber-300 border-amber-600/60"
                    : "bg-red-950/80 text-red-300 border-red-600/60"
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>
                  {examEvaluation.marksAwarded}/{examEvaluation.maxMarks} Marks ({examEvaluation.scorePercent}%)
                </span>
              </span>
              <span className="px-2 py-0.5 rounded bg-[#0c121b] border border-[#223145] font-mono text-[10px] text-cyan-300">
                IoU: {examEvaluation.iouPercent}%
              </span>
              <span className="text-[11px] text-gray-300 truncate max-w-xl">
                {examEvaluation.feedback}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[11px] text-amber-200">
              <Target className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                <strong>Spot-the-Pathology Challenge:</strong> Faculty ellipses &amp; arrows are hidden. Click or drag a bounding box over the suspected pathology to calculate IoU overlap.
              </span>
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            {examEvaluation && (
              <button
                type="button"
                data-agent-id="exam-toggle-heatmap-btn"
                data-testid="exam-toggle-heatmap-btn"
                onClick={() => setRevealGroundTruth((prev) => !prev)}
                className="px-2 py-1 rounded bg-[#182332] hover:bg-[#223145] text-cyan-300 border border-[#283a52] text-[11px] font-medium flex items-center gap-1"
              >
                {revealGroundTruth ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                <span>{revealGroundTruth ? "Hide Heatmap" : "Reveal Heatmap"}</span>
              </button>
            )}
            <button
              type="button"
              data-agent-id="exam-try-again-btn"
              data-testid="exam-try-again-btn"
              onClick={resetExamAttempt}
              className="px-2 py-1 rounded bg-amber-600/20 hover:bg-amber-600/30 text-amber-200 border border-amber-500/40 text-[11px] font-medium flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Try Again</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Image Stage */}
      <div
        ref={stageRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className={`relative flex-1 w-full h-full min-h-[460px] sm:min-h-[520px] bg-black overflow-hidden select-none flex items-center justify-center ${
          isExamMode || isRulerActive ? "cursor-crosshair" : isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {/* Modality Tag Overlay - Top Left */}
        <div className="absolute top-3 left-3 z-20 pointer-events-none">
          <div className="px-2.5 py-1 rounded bg-black/60 backdrop-blur-md border border-gray-800 text-[11px] font-mono text-gray-200 tracking-wide">
            {scan.badge}
          </div>
        </div>

        {/* Patient & Acquisition Info - Top Right */}
        <div className="absolute top-3 right-3 z-20 pointer-events-none text-right">
          <div className="px-2.5 py-1.5 rounded bg-black/60 backdrop-blur-md border border-gray-800 text-[10px] font-mono text-gray-300 leading-tight">
            <div className="text-white font-medium">CASE: {scan.patientCase}</div>
            <div className="text-gray-400">{scan.bodyRegion}</div>
            <div className="text-cyan-400 font-semibold">
              {isExamMode && !revealGroundTruth ? "FINDING HIDDEN (EXAM MODE)" : scan.finding}
            </div>
          </div>
        </div>

        {/* Scan Image Container with Transformations - Automatically fills the middle box */}
        <div
          ref={innerStageRef}
          className="relative w-full h-full transition-transform duration-75 ease-out flex items-center justify-center overflow-hidden"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
            filter: `invert(${isInverted ? 1 : 0}) contrast(${contrastLevel}%) brightness(${brightnessLevel}%)`,
          }}
        >
          {/* Main Visual Image - Automatically fills the middle box */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={scan.image}
            alt={scan.title}
            className="w-full h-full object-cover pointer-events-none select-none shadow-2xl"
            draggable={false}
          />

          {/* Diagnostic Overlay Annotations, Pathology Heatmap & Student Bounding Boxes */}
          {(showFacultyVectors || isExamMode || isRulerActive) && (
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <defs>
                <marker
                  id="arrowhead"
                  markerWidth="4"
                  markerHeight="4"
                  refX="3"
                  refY="2"
                  orient="auto"
                >
                  <polygon points="0 0, 4 2, 0 4" fill="#38bdf8" />
                </marker>
                <radialGradient id="pathologyHeatmapGradient" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.62" />
                  <stop offset="45%" stopColor="#f59e0b" stopOpacity="0.38" />
                  <stop offset="80%" stopColor="#22d3ee" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Thermal Pathology Heatmap in Exam Mode when ground truth is revealed */}
              {isExamMode &&
                revealGroundTruth &&
                groundTruthTargets.map((target) => (
                  <g key={`heatmap-${target.id}`}>
                    <ellipse
                      cx={target.centerX}
                      cy={target.centerY}
                      rx={Math.max(8, target.rx * 1.25)}
                      ry={Math.max(8, target.ry * 1.25)}
                      fill="url(#pathologyHeatmapGradient)"
                    />
                    <rect
                      x={target.box.xMin}
                      y={target.box.yMin}
                      width={Math.max(1, target.box.xMax - target.box.xMin)}
                      height={Math.max(1, target.box.yMax - target.box.yMin)}
                      fill="none"
                      stroke="#22d3ee"
                      strokeWidth="0.55"
                      strokeDasharray="1.5 1"
                    />
                  </g>
                ))}

              {showFacultyVectors &&
                scan.annotations.map((ann) => {
                if (ann.type === "ellipse") {
                  return (
                    <g key={ann.id}>
                      {/* Dotted measurement ellipse matching screenshot */}
                      <ellipse
                        cx={ann.x}
                        cy={ann.y}
                        rx={(ann.width || 20) / 2}
                        ry={(ann.height || 18) / 2}
                        fill="rgba(56, 189, 248, 0.15)"
                        stroke="#38bdf8"
                        strokeWidth="0.6"
                        strokeDasharray="1.5 1"
                        className="animate-pulse"
                      />
                      {/* Crosshairs & measurement ticks */}
                      <line
                        x1={ann.x - (ann.width || 20) / 2}
                        y1={ann.y}
                        x2={ann.x + (ann.width || 20) / 2}
                        y2={ann.y}
                        stroke="#38bdf8"
                        strokeWidth="0.5"
                      />
                      <line
                        x1={ann.x}
                        y1={ann.y - (ann.height || 18) / 2}
                        x2={ann.x}
                        y2={ann.y + (ann.height || 18) / 2}
                        stroke="#38bdf8"
                        strokeWidth="0.5"
                      />
                      {/* End T-bars on calipers */}
                      <line
                        x1={ann.x - (ann.width || 20) / 2}
                        y1={ann.y - 1.5}
                        x2={ann.x - (ann.width || 20) / 2}
                        y2={ann.y + 1.5}
                        stroke="#38bdf8"
                        strokeWidth="0.6"
                      />
                      <line
                        x1={ann.x + (ann.width || 20) / 2}
                        y1={ann.y - 1.5}
                        x2={ann.x + (ann.width || 20) / 2}
                        y2={ann.y + 1.5}
                        stroke="#38bdf8"
                        strokeWidth="0.6"
                      />
                      <line
                        x1={ann.x - 1.5}
                        y1={ann.y - (ann.height || 18) / 2}
                        x2={ann.x + 1.5}
                        y2={ann.y - (ann.height || 18) / 2}
                        stroke="#38bdf8"
                        strokeWidth="0.6"
                      />
                      <line
                        x1={ann.x - 1.5}
                        y1={ann.y + (ann.height || 18) / 2}
                        x2={ann.x + 1.5}
                        y2={ann.y + (ann.height || 18) / 2}
                        stroke="#38bdf8"
                        strokeWidth="0.6"
                      />
                    </g>
                  );
                }

                if (ann.type === "arrow") {
                  return (
                    <g key={ann.id}>
                      <line
                        x1={ann.x - 6}
                        y1={ann.y + 4}
                        x2={ann.x + 2}
                        y2={ann.y - 2}
                        stroke="#38bdf8"
                        strokeWidth="0.7"
                        markerEnd="url(#arrowhead)"
                      />
                    </g>
                  );
                }
                return null;
              })}

              {/* Active Student Bounding Box Draft in Exam Mode */}
              {isExamMode && isDrawingBox && boxDraft.start && boxDraft.current && (
                <rect
                  x={Math.min(boxDraft.start.x, boxDraft.current.x)}
                  y={Math.min(boxDraft.start.y, boxDraft.current.y)}
                  width={Math.max(1.5, Math.abs(boxDraft.current.x - boxDraft.start.x))}
                  height={Math.max(1.5, Math.abs(boxDraft.current.y - boxDraft.start.y))}
                  fill="rgba(251, 191, 36, 0.18)"
                  stroke="#fbbf24"
                  strokeWidth="0.7"
                  strokeDasharray="1.5 1"
                />
              )}

              {/* Evaluated Student Bounding Box */}
              {isExamMode && examEvaluation && (
                <rect
                  x={examEvaluation.studentBox.xMin}
                  y={examEvaluation.studentBox.yMin}
                  width={Math.max(1, examEvaluation.studentBox.xMax - examEvaluation.studentBox.xMin)}
                  height={Math.max(1, examEvaluation.studentBox.yMax - examEvaluation.studentBox.yMin)}
                  fill={
                    examEvaluation.grade === "full"
                      ? "rgba(16, 185, 129, 0.18)"
                      : examEvaluation.grade === "partial"
                      ? "rgba(245, 158, 11, 0.18)"
                      : "rgba(239, 68, 68, 0.18)"
                  }
                  stroke={
                    examEvaluation.grade === "full"
                      ? "#10b981"
                      : examEvaluation.grade === "partial"
                      ? "#f59e0b"
                      : "#ef4444"
                  }
                  strokeWidth="0.75"
                />
              )}

              {/* Active Interactive Caliper / Ruler */}
              {!isExamMode && isRulerActive && customRuler.start && customRuler.current && (
                <g>
                  <line
                    x1={customRuler.start.x}
                    y1={customRuler.start.y}
                    x2={customRuler.current.x}
                    y2={customRuler.current.y}
                    stroke="#10b981"
                    strokeWidth="0.7"
                    strokeDasharray="1 1"
                  />
                  <circle cx={customRuler.start.x} cy={customRuler.start.y} r="1" fill="#10b981" />
                  <circle cx={customRuler.current.x} cy={customRuler.current.y} r="1" fill="#10b981" />
                </g>
              )}
            </svg>
          )}

          {/* Diagnostic Label text overlay - matches screenshot text position */}
          {showFacultyLabels && labelMain && (
            <div className="absolute bottom-[8%] left-[36%] z-20 pointer-events-none">
              <div className="flex flex-col items-center">
                <span className="text-white text-xs sm:text-sm font-semibold tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] bg-black/40 px-2.5 py-0.5 rounded backdrop-blur-xs">
                  {labelMain}
                </span>
                {labelSub && (
                  <span className="text-cyan-300 text-[11px] sm:text-xs font-medium tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                    / {labelSub}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Active Measurement Tooltip */}
          {isRulerActive && !!customRuler.distanceMm && customRuler.current && (
            <div
              className="absolute z-30 px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-600 text-emerald-300 text-[11px] font-mono pointer-events-none shadow-lg -translate-x-1/2 -translate-y-8"
              style={{
                left: `${customRuler.current.x}%`,
                top: `${customRuler.current.y}%`,
              }}
            >
              {(customRuler.distanceMm / 10).toFixed(1)} cm ({customRuler.distanceMm} mm)
            </div>
          )}
        </div>

        {/* Viewport Scale Indicator - Bottom Right */}
        <div className="absolute bottom-3 right-3 z-20 pointer-events-none">
          <div className="px-2 py-1 rounded bg-black/60 backdrop-blur-md border border-gray-800 text-[10px] font-mono text-gray-400">
            Zoom: {Math.round(zoom * 100)}% | W/L: {contrastLevel}/{brightnessLevel}
          </div>
        </div>
      </div>

      {/* Bottom DICOM Controls Toolbar - Matches Mockup Exactly */}
      <div className="flex items-center justify-between px-3 py-2 bg-[#101722] border-t border-[#1b2636] flex-wrap gap-2 text-xs">
        {/* Left Toolbar Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          {/* Zoom Control Button */}
          <div className="flex items-center gap-1 bg-[#182332] p-0.5 rounded border border-[#223145]">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(Number((z + 0.15).toFixed(2)), 4.0))}
              className="p-1.5 rounded hover:bg-[#25364d] text-gray-300 hover:text-white transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5 text-cyan-400" />
            </button>
            <span className="text-[11px] font-mono px-1.5 text-gray-200 min-w-[42px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(Number((z - 0.15).toFixed(2)), 0.4))}
              className="p-1.5 rounded hover:bg-[#25364d] text-gray-300 hover:text-white transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5 text-cyan-400" />
            </button>
          </div>

          {/* Ruler / Measurement */}
          <button
            type="button"
            onClick={() => setIsRulerActive((prev) => !prev)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors ${
              isRulerActive
                ? "bg-emerald-600/30 text-emerald-300 border-emerald-500/50 shadow-sm"
                : "bg-[#182332] text-gray-300 hover:text-white border-[#223145] hover:bg-[#223145]"
            }`}
            title="Interactive Diagnostic Measurement Caliper"
          >
            <Pencil className="w-3.5 h-3.5 text-emerald-400" />
            <span>Ruler/Measurement</span>
          </button>

          {/* Overlay Toggle */}
          <button
            type="button"
            onClick={() => setShowOverlay((prev) => !prev)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors ${
              showOverlay
                ? "bg-cyan-600/20 text-cyan-300 border-cyan-500/40"
                : "bg-[#182332] text-gray-400 border-[#223145] hover:text-gray-200"
            }`}
            title="Toggle Pathology Contours & Measurements"
          >
            <Crosshair className="w-3.5 h-3.5 text-cyan-400" />
            <span>Overlay</span>
          </button>

          {/* Contrast / Windowing */}
          <button
            type="button"
            onClick={() => {
              // Cycle through presets (Standard 100%, High Contrast 140%, Soft Tissue 120%)
              setContrastLevel((prev) => (prev === 100 ? 140 : prev === 140 ? 180 : 100));
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#182332] hover:bg-[#223145] text-gray-300 hover:text-white border border-[#223145] transition-colors"
            title="Cycle Window / Contrast Presets"
          >
            <Sun className="w-3.5 h-3.5 text-amber-400" />
            <span>Contrast</span>
          </button>

          {/* Invert Button (DICOM standard negative/positive grayscale) */}
          <button
            type="button"
            onClick={() => setIsInverted((prev) => !prev)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors ${
              isInverted
                ? "bg-amber-600/30 text-amber-300 border-amber-500/50"
                : "bg-[#182332] text-gray-300 hover:text-white border-[#223145] hover:bg-[#223145]"
            }`}
            title="Invert Grayscale (Bone White / Bone Black)"
          >
            <ContrastIcon className="w-3.5 h-3.5 text-gray-300" />
            <span>Invert</span>
          </button>

          {/* Exam Mode Toggle in Toolbar */}
          <button
            type="button"
            data-agent-id="exam-mode-toggle-btn"
            data-testid="exam-mode-toggle-btn"
            aria-label="Toggle Spot-the-Pathology Exam Mode"
            onClick={toggleExamMode}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors ${
              isExamMode
                ? "bg-amber-600/30 text-amber-200 border-amber-500/60 shadow-sm"
                : "bg-[#182332] text-gray-300 hover:text-white border-[#223145] hover:bg-[#223145]"
            }`}
            title="Spot-the-Pathology Heatmap Challenge (IoU Grading)"
          >
            <Target className="w-3.5 h-3.5 text-amber-400" />
            <span>Exam Mode</span>
          </button>

          {/* Annotations Toggle */}
          <button
            type="button"
            onClick={() => setShowAnnotations((prev) => !prev)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors ${
              showAnnotations
                ? "bg-blue-600/20 text-blue-300 border-blue-500/40"
                : "bg-[#182332] text-gray-400 border-[#223145] hover:text-gray-200"
            }`}
            title="Toggle Clinical Findings Labels"
          >
            <Tag className="w-3.5 h-3.5 text-blue-400" />
            <span>Annotations</span>
          </button>
        </div>

        {/* Right Actions: Reset */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#182332] hover:bg-[#223145] text-gray-300 hover:text-white border border-[#223145] text-xs font-medium transition-colors"
            title="Reset Pan, Zoom, and DICOM Adjustments"
          >
            <RefreshCw className="w-3.5 h-3.5 text-gray-400" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
}
