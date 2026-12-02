'use client';

import React, { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { StepBack } from 'lucide-react';
import type { DemoProps } from '@/src/demos/types';
import {
  AGGREGATIONS,
  GRAPH_KINDS,
  featureSpread,
  initialFeatures,
  makeGraph,
  neighbors,
  propagate,
  type Aggregation,
  type GraphKind,
} from '@/src/simulations/ml/gnn-message-passing';
import DemoFrame from '../shared/DemoFrame';
import DataTable from '../shared/DataTable';
import ParamSlider from '../shared/ParamSlider';
import PlaybackControls from '../shared/PlaybackControls';
import Readout from '../shared/Readout';
import { ChoiceGroup, SelectField, type Option } from '../shared/fields';
import { formatFixed, formatNumber } from '../shared/format';
import LineChart from '../shared/plot/LineChart';
import { divergingColor } from '../shared/plot/colorScales';
import { secondaryButton, stageHeight } from '../shared/styles';
import { useAnnouncement } from '../shared/useAnnouncement';
import { useChartTheme } from '../shared/useChartTheme';
import { useElementSize } from '../shared/useElementSize';
import { usePlayback } from '../shared/usePlayback';

export const MAX_LAYERS = 12;
const FEATURE_DIM = 3;
const FEATURE_SEED = 11;

const GRAPH_LABELS: Record<GraphKind, string> = {
  path: 'Path (6 nodes)',
  star: 'Star (8 nodes)',
  grid: 'Grid (4×5)',
  karate: "Zachary's karate club (34)",
};
const GRAPH_OPTIONS: readonly Option<GraphKind>[] = GRAPH_KINDS.map((k) => ({ value: k, label: GRAPH_LABELS[k] }));
const AGG_LABELS: Record<Aggregation, string> = { mean: 'Mean', sum: 'Sum', max: 'Max', gcn: 'GCN' };
const AGG_OPTIONS: readonly Option<Aggregation>[] = AGGREGATIONS.map((a) => ({ value: a, label: AGG_LABELS[a] }));
const CHANNEL_OPTIONS: readonly Option<'0' | '1' | '2'>[] = [
  { value: '0', label: '1' },
  { value: '1', label: '2' },
  { value: '2', label: '3' },
];

function isGraphKind(v: string | undefined): v is GraphKind {
  return v !== undefined && (GRAPH_KINDS as readonly string[]).includes(v);
}
function isAggregation(v: string | undefined): v is Aggregation {
  return v !== undefined && (AGGREGATIONS as readonly string[]).includes(v);
}

/**
 * GNN message passing: repeated aggregation over neighbourhoods (no learned
 * weights), with node colours for one feature channel and an over-smoothing
 * curve. Arrow keys on the graph select nodes; playback steps layers.
 */
export default function GnnMessagePassing({ mode, preset, params }: DemoProps) {
  const full = mode === 'full';
  const theme = useChartTheme();
  const hintId = useId();
  const initialGraph: GraphKind = isGraphKind(preset) ? preset : isGraphKind(params?.graph) ? params.graph : 'karate';
  const initialAgg: Aggregation = isAggregation(params?.aggregation) ? params.aggregation : 'gcn';
  const [kind, setKind] = useState<GraphKind>(initialGraph);
  const [aggregation, setAggregation] = useState<Aggregation>(initialAgg);
  const [layer, setLayer] = useState(0);
  const [selected, setSelected] = useState(0);
  const [channel, setChannel] = useState(0);
  const { announcement, announce } = useAnnouncement();

  const graph = useMemo(() => makeGraph(kind), [kind]);
  const nbrs = useMemo(() => neighbors(graph), [graph]);
  const layers = useMemo(
    () => propagate(graph, initialFeatures(graph.n, FEATURE_DIM, FEATURE_SEED), aggregation, MAX_LAYERS),
    [graph, aggregation],
  );
  const spreads = useMemo(() => layers.map(featureSpread), [layers]);
  const node = Math.min(selected, graph.n - 1);
  const features = layers[layer];
  const values = features.map((row) => row[channel]);
  const maxAbs = Math.max(...values.map(Math.abs));
  const color = useMemo(() => divergingColor(theme, maxAbs), [theme, maxAbs]);

  const done = layer >= MAX_LAYERS;
  const playback = usePlayback({
    advance: (steps) => setLayer((l) => Math.min(MAX_LAYERS, l + steps)),
    done,
    stepsPerSecond: 1.25,
    maxStepsPerFrame: 1,
    reducedMotionSteps: 4,
  });

  const nodeName = (i: number) => graph.labels?.[i] ?? `node ${i + 1}`;
  const describeNode = (i: number, l = layer) => {
    const group = graph.groups && graph.groupNames ? `, ${graph.groupNames[graph.groups[i]]}` : '';
    return `${nodeName(i)} (degree ${nbrs[i].length}${group}): feature ${channel + 1} = ${formatNumber(layers[l][i][channel])} at layer ${l}.`;
  };

  // Announce once per user step / batch / pause, never per animation frame.
  const lastAnnounced = useRef(0);
  useEffect(() => {
    if (playback.playing || layer === lastAnnounced.current) return;
    lastAnnounced.current = layer;
    announce(`Layer ${layer} of ${MAX_LAYERS}. Feature spread ${formatFixed(spreads[layer], 3)}.`);
  }, [layer, playback.playing, spreads, announce]);

  const goToLayer = (l: number) => {
    playback.pause();
    setLayer(Math.max(0, Math.min(MAX_LAYERS, l)));
  };

  const selectNode = (i: number) => {
    const next = ((i % graph.n) + graph.n) % graph.n;
    setSelected(next);
    announce(describeNode(next));
  };

  const onGraphKey = (event: KeyboardEvent<SVGSVGElement>) => {
    const map: Record<string, number> = { ArrowRight: node + 1, ArrowDown: node + 1, ArrowLeft: node - 1, ArrowUp: node - 1, Home: 0, End: graph.n - 1 };
    if (!(event.key in map)) return;
    event.preventDefault();
    selectNode(map[event.key]);
  };

  const reset = () => {
    playback.pause();
    setKind(initialGraph);
    setAggregation(initialAgg);
    setLayer(0);
    lastAnnounced.current = 0;
    setSelected(0);
    setChannel(0);
    announce('Reset to layer 0.');
  };

  // ---- layout
  const containerRef = useRef<HTMLDivElement>(null);
  const { width } = useElementSize(containerRef, { width: 360, height: stageHeight(mode) });
  const height = stageHeight(mode);
  const big = graph.n > 20;
  const r = big ? (full ? 9 : 7) : full ? 15 : 11;
  const px = (p: [number, number]): [number, number] => [r + 2 + p[0] * (width - 2 * r - 4), r + 2 + p[1] * (height - 2 * r - 4)];
  const sel = px(graph.positions[node]);

  const neighbourhood = [node, ...nbrs[node]];
  const prevValues = layer > 0 ? neighbourhood.map((j) => layers[layer - 1][j][channel]) : [];
  const shown = prevValues.slice(0, 8).map((v) => formatFixed(v, 2));
  const more = prevValues.length > 8 ? `, … ${prevValues.length - 8} more` : '';
  const formula =
    layer === 0
      ? `Layer 0: the initial random features (seed ${FEATURE_SEED}).`
      : aggregation === 'gcn'
        ? `GCN: h = Σ h_j / √(d̂_i d̂_j) over ${nodeName(node)} and its ${nbrs[node].length} neighbours (d̂ = degree + 1) = ${formatFixed(values[node], 3)}`
        : `${AGG_LABELS[aggregation]}(${shown.join(', ')}${more}) = ${formatFixed(values[node], 3)}`;

  const controls = (
    <>
      <SelectField
        label="Graph"
        value={kind}
        options={GRAPH_OPTIONS}
        onChange={(v) => {
          playback.pause();
          setKind(v);
          setLayer(0);
          lastAnnounced.current = 0;
          setSelected(0);
          announce(`${GRAPH_LABELS[v]} loaded at layer 0.`);
        }}
      />
      <ChoiceGroup
        label="Aggregation"
        value={aggregation}
        options={AGG_OPTIONS}
        onChange={(v) => {
          setAggregation(v);
          announce(`${AGG_LABELS[v]} aggregation. Feature spread at layer ${layer}: ${formatFixed(featureSpread(propagate(graph, layers[0], v, layer)[layer]), 3)}.`);
        }}
      />
      {full ? (
        <ChoiceGroup label="Colour by feature" value={String(channel) as '0' | '1' | '2'} options={CHANNEL_OPTIONS} onChange={(v) => setChannel(Number(v))} />
      ) : null}
      {full ? <ParamSlider label="Layer" value={layer} min={0} max={MAX_LAYERS} step={1} onChange={goToLayer} format={(v) => `${v} of ${MAX_LAYERS}`} /> : null}
      <div className={full ? '' : 'sm:col-span-2'}>
        <PlaybackControls playback={playback} stepLabel="Next layer" label="Layer playback">
          <button type="button" className={secondaryButton} onClick={() => goToLayer(layer - 1)} disabled={layer === 0}>
            <StepBack aria-hidden="true" size={15} />
            Back
          </button>
        </PlaybackControls>
      </div>
    </>
  );

  const incoming = layer > 0 && !playback.reducedMotion ? nbrs[node] : [];

  return (
    <DemoFrame
      mode={mode}
      title="GNN message passing"
      claim="Each layer replaces a node's features with an aggregate of its neighbourhood, so after many layers the nodes become hard to tell apart (over-smoothing)."
      controls={controls}
      onReset={reset}
      announcement={announcement}
      summary={
        <Readout
          items={[
            { label: 'Layer', value: `${layer} / ${MAX_LAYERS}` },
            { label: 'Selected', value: nodeName(node) },
            { label: `Feature ${channel + 1}`, value: formatFixed(values[node], 3) },
            { label: 'Feature spread', value: formatFixed(spreads[layer], 3) },
          ]}
          note={full ? formula : undefined}
        />
      }
      details={
        <DataTable
          caption={`Feature ${channel + 1} per node at layer ${layer}`}
          columns={[
            { key: 'name', header: 'Node', render: (row) => row.name },
            { key: 'degree', header: 'Degree', numeric: true, render: (row) => String(row.degree) },
            { key: 'value', header: 'Value', numeric: true, render: (row) => formatFixed(row.value, 3) },
          ]}
          rows={values.map((value, i) => ({ i, name: nodeName(i), degree: nbrs[i].length, value }))}
          rowKey={(row) => String(row.i)}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <div ref={containerRef} className="w-full">
          <svg
            width={width}
            height={height}
            role="group"
            aria-roledescription="graph"
            aria-label={`${graph.name}, ${graph.n} nodes and ${graph.edges.length} edges, colour shows feature ${channel + 1} at layer ${layer}`}
            aria-describedby={hintId}
            tabIndex={0}
            onKeyDown={onGraphKey}
            className="block max-w-full rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <g aria-hidden="true">
              {graph.edges.map(([a, b]) => {
                const [x1, y1] = px(graph.positions[a]);
                const [x2, y2] = px(graph.positions[b]);
                const hot = a === node || b === node;
                return (
                  <line
                    key={`${a}-${b}`}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={hot ? theme.ink.focus : theme.ink.axis}
                    strokeOpacity={hot ? 1 : 0.55}
                    strokeWidth={hot ? 2.5 : 1}
                  />
                );
              })}
              {incoming.map((j) => {
                const [x1, y1] = px(graph.positions[j]);
                return (
                  <circle key={`m-${layer}-${j}`} r={3} fill={theme.ink.focus} cx={sel[0]} cy={sel[1]} data-message="">
                    <animate attributeName="cx" from={x1} to={sel[0]} dur="0.6s" fill="freeze" />
                    <animate attributeName="cy" from={y1} to={sel[1]} dur="0.6s" fill="freeze" />
                    <animate attributeName="opacity" from="1" to="0" begin="0.6s" dur="0.2s" fill="freeze" />
                  </circle>
                );
              })}
              {graph.positions.map((p, i) => {
                const [cx, cy] = px(p);
                const isSel = i === node;
                return (
                  <circle
                    key={i}
                    cx={cx}
                    cy={cy}
                    r={isSel ? r + 2 : r}
                    fill={color(values[i])}
                    stroke={isSel ? theme.ink.focus : theme.ink.surface}
                    strokeWidth={isSel ? 3 : 2}
                    strokeDasharray={graph.groups && graph.groups[i] === 1 && !isSel ? '3 2' : undefined}
                    className="motion-safe:transition-[fill] motion-safe:duration-500"
                    data-node={i}
                    onClick={() => selectNode(i)}
                    style={{ cursor: 'pointer' }}
                  />
                );
              })}
            </g>
          </svg>
          <p id={hintId} className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Focus the graph and use the arrow keys (Home/End) to select a node.
            {graph.groups ? ' Dashed outlines: members who joined the officer’s club after the split.' : ''} Colour: blue negative, red positive, rescaled per layer.
          </p>
        </div>
        {full ? (
          <LineChart
            title="Feature spread by layer (1 = node features point in different directions, 0 = all the same direction)"
            series={[{ id: 'spread', label: `${AGG_LABELS[aggregation]} spread`, points: spreads.slice(0, layer + 1).map((y, x) => ({ x, y })) }]}
            height={170}
            xLabel="Layer"
            yLabel="Spread"
            xDomain={[0, MAX_LAYERS]}
            yDomain={[0, 1]}
            formatX={(v) => String(Math.round(v))}
            formatY={(v) => formatFixed(v, 2)}
          />
        ) : null}
      </div>
    </DemoFrame>
  );
}
