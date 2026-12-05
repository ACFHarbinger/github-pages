'use client';

import React, { useMemo, useState } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { BarChart, BoxPlot, Heatmap, Histogram, LineChart, ScatterMatrix, ScatterPlot, formatFixed } from '../../charts';
import type { PlotContext } from '../../charts';
import { IRIS_SOURCE } from '@/src/utils/stats/datasets/iris';
import { DemoShell, Notice, SelectField } from '../DemoShell';
import {
  irisCorrelation,
  irisFeatureLabels,
  irisMatrixRows,
  irisMeanPetalLength,
  irisPetalFit,
  irisPetalLengthBySpecies,
  irisScatter,
  irisSepalLengths,
  irisSpeciesOf,
  irisVariables,
  syntheticCurves,
} from './galleryData';

export type GalleryChart = 'line' | 'scatter' | 'bar' | 'histogram' | 'heatmap' | 'box' | 'matrix';

export const GALLERY_CHARTS: ReadonlyArray<{ value: GalleryChart; label: string }> = [
  { value: 'line', label: 'Line chart' },
  { value: 'scatter', label: 'Scatter plot' },
  { value: 'bar', label: 'Bar chart' },
  { value: 'histogram', label: 'Histogram' },
  { value: 'heatmap', label: 'Heatmap (diverging)' },
  { value: 'box', label: 'Box plot' },
  { value: 'matrix', label: 'Scatter-plot matrix' },
];

type Choice = GalleryChart | 'all';

function isChoice(v: string | undefined): v is Choice {
  return v === 'all' || GALLERY_CHARTS.some((c) => c.value === v);
}

const irisCitation = (
  <>
    Data: Fisher&rsquo;s Iris measurements (
    <a className="underline" href={IRIS_SOURCE.url} rel="noopener noreferrer" target="_blank">
      Fisher 1936
    </a>
    ;{' '}
    <a className="underline" href={IRIS_SOURCE.datasetUrl} rel="noopener noreferrer" target="_blank">
      UCI repository
    </a>
    ).
  </>
);

function GalleryItem({ chart }: { chart: GalleryChart }) {
  const curves = useMemo(() => syntheticCurves(), []);
  const fit = useMemo(() => irisPetalFit(), []);
  const corr = useMemo(() => irisCorrelation(), []);
  switch (chart) {
    case 'line':
      return (
        <LineChart
          title="Line chart: three decay curves"
          description="Synthetic, seeded curves for illustration only; not measured results."
          series={curves}
          xLabel="Step"
          yLabel="Value"
          footer="Synthetic data generated in the browser with a fixed seed."
        />
      );
    case 'scatter': {
      const [b0, b1] = fit.coefficients.map((c) => c.estimate);
      return (
        <ScatterPlot
          title="Scatter plot: petal length vs petal width"
          description={`Least-squares line: width = ${formatFixed(b0, 2)} + ${formatFixed(b1, 3)} × length (R² = ${formatFixed(fit.rSquared, 3)}).`}
          points={irisScatter}
          xLabel="Petal length (cm)"
          yLabel="Petal width (cm)"
          overlay={({ xScale, yScale, theme }: PlotContext) => {
            const [x0, x1] = xScale.domain();
            return <line aria-hidden="true" x1={xScale(x0)} x2={xScale(x1)} y1={yScale(b0 + b1 * x0)} y2={yScale(b0 + b1 * x1)} stroke={theme.textMuted} strokeWidth={1.5} />;
          }}
          footer={irisCitation}
        />
      );
    }
    case 'bar':
      return (
        <BarChart
          title="Bar chart: mean petal length by species"
          data={irisMeanPetalLength}
          categoryLabel="Species"
          valueLabel="Mean petal length (cm)"
          valueFormat={(v) => formatFixed(v, 2)}
          footer={irisCitation}
        />
      );
    case 'histogram':
      return (
        <Histogram
          title="Histogram: sepal length"
          description="Bin width from the Freedman–Diaconis rule."
          values={irisSepalLengths}
          xLabel="Sepal length (cm)"
          footer={irisCitation}
        />
      );
    case 'heatmap':
      return (
        <Heatmap
          title="Heatmap: Pearson correlations between measurements"
          rowLabels={irisFeatureLabels}
          colLabels={irisFeatureLabels}
          values={corr}
          colorScale="diverging"
          domain={[-1, 0, 1]}
          valueLabel="Pearson r"
          valueFormat={(v) => formatFixed(v, 2)}
          rowTitle="Measurement"
          footer={irisCitation}
        />
      );
    case 'box':
      return (
        <BoxPlot
          title="Box plot: petal length by species"
          description="Boxes span the quartiles; whiskers reach the furthest point within 1.5 × IQR; the diamond marks the mean."
          groups={irisPetalLengthBySpecies}
          groupLabel="Species"
          valueLabel="Petal length (cm)"
          footer={irisCitation}
        />
      );
    case 'matrix':
    default:
      return (
        <ScatterMatrix
          title="Scatter-plot matrix: the four Iris measurements"
          variables={irisVariables}
          rows={irisMatrixRows}
          groupOf={irisSpeciesOf}
          footer={irisCitation}
        />
      );
  }
}

/**
 * chart-kit-gallery: every chart in the kit with sample data. `preset` or
 * `params.chart` picks the initial chart (e.g. `::demo{id="chart-kit-gallery" preset="heatmap"}`).
 */
export default function ChartKitGallery({ mode, preset, params }: DemoProps) {
  const requested = params?.chart ?? preset;
  const initial: Choice = isChoice(requested) ? requested : mode === 'full' ? 'all' : 'line';
  const [choice, setChoice] = useState<Choice>(initial);
  const [status, setStatus] = useState('');
  const options = useMemo(() => [...(mode === 'full' ? [{ value: 'all' as Choice, label: 'All charts' }] : []), ...GALLERY_CHARTS], [mode]);
  const shown: GalleryChart[] = choice === 'all' ? GALLERY_CHARTS.map((c) => c.value) : [choice];

  return (
    <DemoShell
      title="Chart kit gallery"
      claim="Every chart here can be read three ways: by sight, by keyboard (focus a chart and use the arrow keys), and as a data table."
      mode={mode}
      status={status}
      controls={
        <SelectField<Choice>
          id={`gallery-chart-${mode}`}
          label="Chart"
          value={choice}
          options={options}
          onChange={(v) => {
            setChoice(v);
            setStatus(`Showing ${options.find((o) => o.value === v)?.label ?? v}.`);
          }}
        />
      }
      notice={
        shown.includes('line') ? (
          <Notice tone="synthetic">The line chart uses seeded synthetic curves for illustration; every other chart uses the real Iris data set.</Notice>
        ) : undefined
      }
    >
      <div className={choice === 'all' ? 'grid grid-cols-1 gap-8 lg:grid-cols-2' : ''}>
        {shown.map((c) => (
          <div key={c} className="min-w-0">
            <GalleryItem chart={c} />
          </div>
        ))}
      </div>
    </DemoShell>
  );
}
