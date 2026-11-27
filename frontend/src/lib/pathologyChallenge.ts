import type { MedicalScanItem } from "@/lib/medicalData";

export interface NormalizedBox {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

export interface GroundTruthTarget {
  id: string;
  label: string;
  box: NormalizedBox;
  centerX: number;
  centerY: number;
  rx: number;
  ry: number;
}

export type PathologyGrade = "full" | "partial" | "none";

export interface PathologyChallengeEvaluation {
  iou: number;
  iouPercent: number;
  marksAwarded: number;
  maxMarks: number;
  scorePercent: number;
  grade: PathologyGrade;
  title: string;
  feedback: string;
  studentBox: NormalizedBox;
  matchedTarget: GroundTruthTarget;
  allTargets: GroundTruthTarget[];
}

function clampPct(value: number): number {
  return Math.min(100, Math.max(0, value));
}

export function boxFromCenter(
  centerX: number,
  centerY: number,
  width: number,
  height: number,
): NormalizedBox {
  const halfW = Math.max(2, width) / 2;
  const halfH = Math.max(2, height) / 2;
  return {
    xMin: clampPct(centerX - halfW),
    yMin: clampPct(centerY - halfH),
    xMax: clampPct(centerX + halfW),
    yMax: clampPct(centerY + halfH),
  };
}

/**
 * Converts faculty scan annotations into normalized ground-truth bounding boxes
 * in 0..100% coordinate space.
 */
export function extractGroundTruthTargets(
  scan: Pick<MedicalScanItem, "annotations" | "finding">,
): GroundTruthTarget[] {
  if (scan.annotations && scan.annotations.length > 0) {
    return scan.annotations.map((ann) => {
      const width = ann.width ?? (ann.type === "ellipse" ? 24 : 18);
      const height = ann.height ?? (ann.type === "ellipse" ? 20 : 18);
      const box = boxFromCenter(ann.x, ann.y, width, height);
      return {
        id: ann.id,
        label: ann.label || scan.finding || "Pathology Region",
        box,
        centerX: clampPct(ann.x),
        centerY: clampPct(ann.y),
        rx: width / 2,
        ry: height / 2,
      };
    });
  }

  const fallbackBox = boxFromCenter(52, 58, 26, 24);
  return [
    {
      id: "default-target",
      label: scan.finding || "Primary Pathology Region",
      box: fallbackBox,
      centerX: 52,
      centerY: 58,
      rx: 13,
      ry: 12,
    },
  ];
}

/**
 * Converts a student click or drag-drawn box into a normalized 0..100% bounding box.
 * Single clicks (< 3% drag delta) expand into a diagnostic target box centered on the click.
 */
export function normalizeStudentSelection(
  start: { x: number; y: number },
  end: { x: number; y: number },
  defaultSize: { width: number; height: number } = { width: 24, height: 20 },
): NormalizedBox {
  const dx = Math.abs(end.x - start.x);
  const dy = Math.abs(end.y - start.y);

  if (dx < 3 && dy < 3) {
    return boxFromCenter(start.x, start.y, defaultSize.width, defaultSize.height);
  }

  return {
    xMin: clampPct(Math.min(start.x, end.x)),
    yMin: clampPct(Math.min(start.y, end.y)),
    xMax: clampPct(Math.max(start.x, end.x)),
    yMax: clampPct(Math.max(start.y, end.y)),
  };
}

/**
 * Computes Intersection-over-Union (IoU) between two normalized bounding boxes.
 */
export function calculateBoxIoU(a: NormalizedBox, b: NormalizedBox): number {
  const interXMin = Math.max(a.xMin, b.xMin);
  const interYMin = Math.max(a.yMin, b.yMin);
  const interXMax = Math.min(a.xMax, b.xMax);
  const interYMax = Math.min(a.yMax, b.yMax);

  const interW = Math.max(0, interXMax - interXMin);
  const interH = Math.max(0, interYMax - interYMin);
  const intersectionArea = interW * interH;

  if (intersectionArea <= 0) return 0;

  const areaA = Math.max(0, a.xMax - a.xMin) * Math.max(0, a.yMax - a.yMin);
  const areaB = Math.max(0, b.xMax - b.xMin) * Math.max(0, b.yMax - b.yMin);
  const unionArea = areaA + areaB - intersectionArea;

  if (unionArea <= 0) return 0;
  return intersectionArea / unionArea;
}

/**
 * Evaluates a student's bounding box against all faculty ground-truth targets,
 * awarding full, partial, or zero marks based on the best IoU overlap.
 */
export function evaluatePathologyChallenge(
  studentBox: NormalizedBox,
  targets: GroundTruthTarget[],
): PathologyChallengeEvaluation {
  const effectiveTargets =
    targets.length > 0
      ? targets
      : [
          {
            id: "fallback",
            label: "Primary Pathology Region",
            box: boxFromCenter(50, 50, 24, 20),
            centerX: 50,
            centerY: 50,
            rx: 12,
            ry: 10,
          },
        ];

  let bestTarget = effectiveTargets[0];
  let bestIoU = calculateBoxIoU(studentBox, bestTarget.box);

  for (let i = 1; i < effectiveTargets.length; i++) {
    const candidateIoU = calculateBoxIoU(studentBox, effectiveTargets[i].box);
    if (candidateIoU > bestIoU) {
      bestIoU = candidateIoU;
      bestTarget = effectiveTargets[i];
    }
  }

  const iouPercent = Number((bestIoU * 100).toFixed(1));
  const maxMarks = 10;

  let marksAwarded = 0;
  let scorePercent = 0;
  let grade: PathologyGrade = "none";
  let title = "0/10 Marks — Outside Pathology Region";
  let feedback = `No overlap with the faculty ground-truth region (${bestTarget.label}). Compare your selection against the revealed pathology heatmap.`;

  if (bestIoU >= 0.5) {
    marksAwarded = 10;
    scorePercent = 100;
    grade = "full";
    title = "Full Marks (10/10) — Accurate Pathology Localization";
    feedback = `Excellent precision! Your selection achieved ${iouPercent}% IoU overlap with ${bestTarget.label}.`;
  } else if (bestIoU >= 0.35) {
    marksAwarded = 8;
    scorePercent = 80;
    grade = "partial";
    title = "Partial Marks (8/10) — Strong Pathology Overlap";
    feedback = `Strong localization (${iouPercent}% IoU) on ${bestTarget.label}. Tightening your margins closer to the heatmap core earns full marks.`;
  } else if (bestIoU >= 0.15) {
    marksAwarded = 5;
    scorePercent = 50;
    grade = "partial";
    title = "Partial Marks (5/10) — Moderate Overlap";
    feedback = `Partial overlap (${iouPercent}% IoU) with ${bestTarget.label}. Inspect the thermal heatmap to refine the lesion boundaries.`;
  } else if (bestIoU >= 0.01) {
    marksAwarded = 2;
    scorePercent = 20;
    grade = "partial";
    title = "Partial Marks (2/10) — Peripheral Proximity";
    feedback = `Minimal edge overlap (${iouPercent}% IoU) near ${bestTarget.label}. Re-examine the focal density changes and try again.`;
  }

  return {
    iou: bestIoU,
    iouPercent,
    marksAwarded,
    maxMarks,
    scorePercent,
    grade,
    title,
    feedback,
    studentBox,
    matchedTarget: bestTarget,
    allTargets: effectiveTargets,
  };
}
