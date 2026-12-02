"use client";

import React, { useMemo } from "react";
import { hierarchy, tree } from "d3";
import type {
  BnbNode,
  BnbNodeView,
} from "@/src/simulations/optimization/bnb/branchAndBound";
import { nodeStateAt } from "@/src/simulations/optimization/bnb/branchAndBound";
import { formatNumber } from "@/src/simulations/optimization/format";
import { PlotSvg, OR_COLORS } from "../shared";

export const OUTCOME_LABELS: Record<BnbNodeView, string> = {
  hidden: "",
  open: "open",
  branched: "branched",
  "pruned-bound": "pruned: bound",
  "pruned-infeasible": "pruned: infeasible",
  integral: "integral",
  unbounded: "unbounded",
};

/** Short tag drawn inside the node box (shape/label, so colour is never the only cue). */
const OUTCOME_TAGS: Record<BnbNodeView, string> = {
  hidden: "",
  open: "open",
  branched: "branch",
  "pruned-bound": "✂ bound",
  "pruned-infeasible": "✕ infeas.",
  integral: "★ integer",
  unbounded: "∞",
};

function outcomeColor(view: BnbNodeView): string {
  switch (view) {
    case "integral":
      return OR_COLORS.optimal;
    case "pruned-bound":
      return OR_COLORS.warning;
    case "pruned-infeasible":
    case "unbounded":
      return OR_COLORS.infeasible;
    case "branched":
      return OR_COLORS.feasibleEdge;
    default:
      return OR_COLORS.axis;
  }
}

interface TreeDatum {
  node: BnbNode;
  children: TreeDatum[];
}

const BOX_W = 74;
const BOX_H = 40;
const GAP_X = 10;
const LEVEL_H = 74;

/**
 * Branch-and-bound tree laid out with d3-hierarchy's tidy tree. Shows the
 * nodes created up to `step`; the node processed in this step gets a thick
 * outline. Each box shows the node id, its relaxation value and its outcome.
 */
export default function BnbTree({
  nodes,
  step,
  currentId,
  incumbentId,
  sense,
}: {
  nodes: readonly BnbNode[];
  step: number;
  currentId: number | null;
  incumbentId: number | null;
  sense: "max" | "min";
}) {
  const layout = useMemo(() => {
    const visible = (n: BnbNode) => nodeStateAt(n, step) !== "hidden";
    const build = (n: BnbNode): TreeDatum => ({
      node: n,
      children: n.children
        .map((c) => nodes[c])
        .filter(visible)
        .map(build),
    });
    if (!nodes.length) return null;
    const root = hierarchy<TreeDatum>(build(nodes[0]), (d) => d.children);
    const laid = tree<TreeDatum>()
      .nodeSize([BOX_W + GAP_X, LEVEL_H])
      .separation((a, b) => (a.parent === b.parent ? 1 : 1.15))(root);
    const all = laid.descendants();
    const xs = all.map((d) => d.x);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const depth = Math.max(...all.map((d) => d.depth));
    return {
      all,
      links: laid.links(),
      minX,
      width: Math.max(320, maxX - minX + BOX_W + 24),
      height: (depth + 1) * LEVEL_H + 8,
    };
  }, [nodes, step]);

  if (!layout) return null;
  const offsetX = -layout.minX + BOX_W / 2 + 12;
  const processedCount = layout.all.filter(
    (d) => nodeStateAt(d.data.node, step) !== "open",
  ).length;

  return (
    // Wide trees scroll sideways instead of shrinking their labels below legibility.
    <div className="overflow-x-auto">
      <PlotSvg
        width={layout.width}
        height={layout.height}
        title="Branch-and-bound tree"
        description={`${layout.all.length} nodes shown, ${processedCount} processed. The node table lists every node.`}
        // Never upscale a small tree (a lone root would render with giant text).
        style={{ minWidth: Math.round(layout.width * 0.72), maxWidth: layout.width, marginInline: 'auto' }}
      >
        <g transform={`translate(${offsetX},${BOX_H / 2 + 6})`} fontSize={11}>
          {layout.links.map((link) => {
            const child = link.target.data.node;
            const midX = (link.source.x + link.target.x) / 2;
            const midY =
              (link.source.y + BOX_H / 2 + link.target.y - BOX_H / 2) / 2;
            return (
              <g key={`e${child.id}`}>
                <line
                  x1={link.source.x}
                  y1={link.source.y + BOX_H / 2}
                  x2={link.target.x}
                  y2={link.target.y - BOX_H / 2}
                  stroke={OR_COLORS.axis}
                  strokeWidth={1.25}
                />
                {child.branch ? (
                  <text
                    x={midX}
                    y={midY}
                    dy="0.32em"
                    textAnchor="middle"
                    paintOrder="stroke"
                    stroke={OR_COLORS.surface}
                    strokeWidth={4}
                    style={{ fill: OR_COLORS.ink }}
                  >
                    {child.branch.label}
                  </text>
                ) : null}
              </g>
            );
          })}
          {layout.all.map((d) => {
            const n = d.data.node;
            const view = nodeStateAt(n, step);
            const isCurrent = n.id === currentId;
            const isIncumbent = n.id === incumbentId && view === "integral";
            const color = outcomeColor(view);
            const value =
              n.lpObjective !== null && view !== "open"
                ? `${sense === "max" ? "≤" : "≥"} ${formatNumber(n.lpObjective, 2)}`
                : view === "open"
                  ? ""
                  : "—";
            const tip = `Node ${n.id}${n.path.length ? ` (${n.path.map((b) => b.label).join(", ")})` : " (root)"}: ${
              view === "open"
                ? "not yet solved"
                : `relaxation ${n.lpObjective !== null ? formatNumber(n.lpObjective, 3) : "none"}, ${OUTCOME_LABELS[view]}`
            }${isIncumbent ? ", incumbent" : ""}`;
            return (
              <g
                key={`n${n.id}`}
                transform={`translate(${d.x - BOX_W / 2},${d.y - BOX_H / 2})`}
              >
                <title>{tip}</title>
                <rect
                  width={BOX_W}
                  height={BOX_H}
                  rx={view === "integral" ? 2 : 8}
                  fill={OR_COLORS.surface}
                  stroke={isCurrent ? OR_COLORS.current : color}
                  strokeWidth={isCurrent ? 3.5 : isIncumbent ? 2.5 : 1.5}
                  strokeDasharray={view === "open" ? "4 3" : undefined}
                />
                <text x={6} y={13} style={{ fill: OR_COLORS.ink2 }}>
                  #{n.id}
                </text>
                <text
                  x={BOX_W - 6}
                  y={13}
                  textAnchor="end"
                  fontWeight={600}
                  style={{ fill: OR_COLORS.ink }}
                >
                  {value}
                </text>
                <text
                  x={BOX_W / 2}
                  y={31}
                  textAnchor="middle"
                  style={{
                    fill: view === "open" ? OR_COLORS.ink2 : OR_COLORS.ink,
                  }}
                >
                  {OUTCOME_TAGS[view]}
                </text>
                <rect
                  x={0}
                  y={BOX_H - 4}
                  width={BOX_W}
                  height={4}
                  fill={view === "open" ? "none" : color}
                />
              </g>
            );
          })}
        </g>
      </PlotSvg>
    </div>
  );
}
