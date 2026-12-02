'use client';

import React, { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { DemoProps } from '@/src/demos/types';
import { LP_PRESETS_2D } from '@/src/simulations/optimization/lp/presets';
import type { LpPreset } from '@/src/simulations/optimization/lp/presets';
import { formatConstraint, formatLinearExpression } from '@/src/simulations/optimization/lp/model';
import type { LpModel } from '@/src/simulations/optimization/lp/model';
import { objectiveContour } from '@/src/simulations/optimization/lp/geometry2d';
import { analyzeDuality } from '@/src/simulations/optimization/duality/lpDual';
import type { DualityReport, SlacknessRow } from '@/src/simulations/optimization/duality/lpDual';
import { formatNumber } from '@/src/simulations/optimization/format';
import { DemoFrame, LpEditor, Plot2D, statClass, tableClass, useLpModel, OR_COLORS, seriesColor } from '../shared';
import type { PlotScales } from '../shared';
import { RegionLayers } from '../lp-common/RegionLayers';
import { lpPicture } from '../lp-common/picture';

const f = (v: number) => formatNumber(v, 3);

function Vector({ s, from, v, k, color, label, width = 2 }: { s: PlotScales; from: { x: number; y: number }; v: readonly number[]; k: number; color: string; label: string; width?: number }) {
  const [x0, y0] = s.toPx(from);
  const [x1, y1] = s.toPx({ x: from.x + v[0] * k, y: from.y + v[1] * k });
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 2) return null;
  const ux = (x1 - x0) / len;
  const uy = (y1 - y0) / len;
  const head = Math.min(8, len / 2);
  const hx = x1 - ux * head;
  const hy = y1 - uy * head;
  return (
    <g>
      <title>{label}</title>
      <line x1={x0} y1={y0} x2={hx} y2={hy} stroke={color} strokeWidth={width} />
      <path d={`M${x1},${y1}L${hx - uy * (head / 2)},${hy + ux * (head / 2)}L${hx + uy * (head / 2)},${hy - ux * (head / 2)}Z`} fill={color} />
    </g>
  );
}

function Formulation({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="min-w-0 rounded-md border border-slate-200 p-2 dark:border-slate-700">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">{title}</p>
      <pre className="mt-1 overflow-x-auto whitespace-pre font-mono text-xs leading-relaxed">{lines.join('\n')}</pre>
    </div>
  );
}

function primalLines(model: LpModel): string[] {
  return [
    `${model.sense} ${formatLinearExpression(model.objective, model.variables, { unicode: true, constant: model.objectiveConstant })}`,
    ...model.constraints.map((c) => `  ${c.name}: ${formatConstraint(c, model.variables, true)}`),
    ...model.variables.map((v, j) => `  ${v} ${model.signs[j] === 'free' ? 'free' : '≥ 0'}`),
  ];
}

function dualLines(report: DualityReport): string[] {
  const d = report.dual;
  if (!d) return ['(no constraints, so no dual variables)'];
  const op = (o: string) => (o === '<=' ? '≤' : o === '>=' ? '≥' : '=');
  return [
    `${d.sense} ${formatLinearExpression(d.objective, d.variables, { unicode: true, constant: d.objectiveConstant })}`,
    ...d.constraints.map((c) => `  [${c.primalVariable}]: ${formatLinearExpression(c.coefficients, d.variables, { unicode: true })} ${op(c.op)} ${f(c.rhs).replace('-', '−')}`),
    ...d.variables.map((v, i) => `  ${v} ${d.signs[i] === 'free' ? 'free' : d.signs[i] === '>= 0' ? '≥ 0' : '≤ 0'}`),
  ];
}

function SlacknessTable({ caption, rows, primalHeader, dualHeader }: { caption: string; rows: SlacknessRow[]; primalHeader: string; dualHeader: string }) {
  return (
    <table className={tableClass}>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">{primalHeader}</th>
          <th scope="col">{dualHeader}</th>
          <th scope="col">Product</th>
          <th scope="col">Holds</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name}>
            <th scope="row" className="!text-left">
              {r.name}
            </th>
            <td>{f(r.primal)}</td>
            <td>{f(r.dual)}</td>
            <td>{f(r.product)}</td>
            <td>{r.holds ? '✓ yes' : '✗ no'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Part (a): an LP and its dual side by side. */
export default function LpDualityView({
  mode,
  title,
  initialPreset,
  viewSwitch,
  onResetAll,
}: {
  mode: DemoProps['mode'];
  title: string;
  initialPreset: LpPreset;
  viewSwitch: ReactNode;
  onResetAll: () => void;
}) {
  const embed = mode === 'embed';
  const [presetId, setPresetId] = useState(initialPreset.id);
  const lp = useLpModel(initialPreset.text, { exactVariables: 2 });
  const model = lp.model;
  const report = useMemo(() => (model ? analyzeDuality(model) : null), [model]);
  const picture = useMemo(() => (model ? lpPicture(model) : null), [model]);

  const onPresetChange = (p: LpPreset) => {
    setPresetId(p.id);
    lp.setText(p.text);
  };
  const reset = () => {
    setPresetId(initialPreset.id);
    lp.setText(initialPreset.text);
    onResetAll();
  };
  const editor = (
    <LpEditor
      value={lp.text}
      onChange={(t) => {
        lp.setText(t);
        setPresetId(LP_PRESETS_2D.find((p) => p.text === t)?.id ?? '');
      }}
      state={lp.state}
      presets={LP_PRESETS_2D}
      presetId={presetId}
      onPresetChange={onPresetChange}
      rows={embed ? 4 : 5}
    />
  );
  const controls = (
    <>
      {viewSwitch}
      {embed ? (
        <details className="w-full text-sm">
          <summary className="cursor-pointer select-none py-1 font-medium">Edit the primal</summary>
          <div className="pt-2">{editor}</div>
        </details>
      ) : (
        <div className="w-full">{editor}</div>
      )}
    </>
  );

  const p = report?.primal;
  const x = p?.status === 'optimal' ? p.x : null;
  const y = report?.y ?? null;
  const bindingIdx = new Set<number>();
  report?.rowSlackness.forEach((r, i) => {
    if (Math.abs(r.primal) <= 1e-7) bindingIdx.add(i);
  });

  const plot =
    model && picture ? (
      <Plot2D
        title="Primal feasible region with the optimal dual weights"
        description={
          x && y
            ? `At the optimum (${x.map(f).join(', ')}) the objective gradient equals the dual-weighted sum of constraint normals.`
            : 'The primal has no optimum, so there are no optimal dual weights to draw.'
        }
        xDomain={[picture.bounds.xMin, picture.bounds.xMax]}
        yDomain={[picture.bounds.yMin, picture.bounds.yMax]}
        equalAspect
        height={embed ? 280 : 340}
        xLabel={model.variables[0]}
        yLabel={model.variables[1]}
      >
        {(s) => {
          if (!x || !y) return <RegionLayers scales={s} bounds={picture.bounds} region={picture.region} lines={picture.lines} labels={!embed} />;
          const at = { x: x[0], y: x[1] };
          const span = Math.min(picture.bounds.xMax - picture.bounds.xMin, picture.bounds.yMax - picture.bounds.yMin);
          const c = model.objective;
          // c = Σ y_i a_i − Σ_j (Aᵀy − c)_j e_j: constraint normals plus the sign-restriction terms of variables at zero.
          const rowTerms = model.constraints.map((con, i) => ({
            key: `r${i}`,
            v: [con.coefficients[0] * y[i], con.coefficients[1] * y[i]],
            color: seriesColor(i),
            label: `y${i + 1}·a${i + 1} = ${f(y[i])} × (${con.coefficients.map(f).join(', ')}) for ${con.name}`,
          }));
          const signTerms = (report?.variableSlackness ?? []).map((r, j) => ({
            key: `v${j}`,
            v: j === 0 ? [-r.dual, 0] : [0, -r.dual],
            color: OR_COLORS.axis,
            label: `Multiplier of ${model.variables[j]} ≥ 0: ${f(-r.dual)} along ${model.variables[j]}`,
          }));
          const terms = [...rowTerms, ...signTerms].filter((t) => Math.hypot(t.v[0], t.v[1]) > 1e-9);
          const maxLen = Math.max(Math.hypot(c[0], c[1]), ...terms.map((t) => Math.hypot(t.v[0], t.v[1])), 1e-9);
          const k = (0.3 * span) / maxLen;
          const contour = objectiveContour(c, c[0] * x[0] + c[1] * x[1], picture.bounds);
          // Tip-to-tail sum of y_i a_i, which must land on c.
          let tail = at;
          return (
            <g>
              <RegionLayers scales={s} bounds={picture.bounds} region={picture.region} lines={picture.lines} highlight={bindingIdx} labels={!embed} />
              {contour ? (
                <line x1={s.x(contour[0].x)} y1={s.y(contour[0].y)} x2={s.x(contour[1].x)} y2={s.y(contour[1].y)} stroke={OR_COLORS.current} strokeWidth={1.5} strokeDasharray="2 3">
                  <title>Optimal objective contour</title>
                </line>
              ) : null}
              <Vector s={s} from={at} v={c} k={k} color={OR_COLORS.ink} width={3} label={`Objective gradient c = (${c.map(f).join(', ')})`} />
              {terms.map((t) => {
                const from = tail;
                tail = { x: tail.x + t.v[0] * k, y: tail.y + t.v[1] * k };
                return <Vector key={t.key} s={s} from={from} v={t.v} k={k} color={t.color} label={t.label} />;
              })}
              <rect x={s.x(at.x) - 6} y={s.y(at.y) - 6} width={12} height={12} fill={OR_COLORS.optimal} stroke={OR_COLORS.surface} strokeWidth={2} transform={`rotate(45 ${s.x(at.x)} ${s.y(at.y)})`}>
                <title>{`Primal optimum (${x.map(f).join(', ')})`}</title>
              </rect>
            </g>
          );
        }}
      </Plot2D>
    ) : (
      <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-600 dark:text-slate-400">No model to draw yet.</p>
    );

  const d = report?.dualResult;
  const summary =
    model && report ? (
      <div className="flex flex-col gap-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <Formulation title="Primal" lines={primalLines(model)} />
          <Formulation title="Dual" lines={dualLines(report)} />
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          <dt>Primal optimum p*</dt>
          <dd className={statClass}>{p?.status === 'optimal' && p.objective !== null ? f(p.objective) : p?.status}</dd>
          <dt>Dual optimum d*</dt>
          <dd className={statClass}>{d ? (d.status === 'optimal' && d.objective !== null ? f(d.objective) : d.status) : '—'}</dd>
          {report.gap !== null ? (
            <>
              <dt>Gap p* − d*</dt>
              <dd className={statClass}>{f(report.gap)}</dd>
            </>
          ) : null}
          {y ? (
            <>
              <dt>Shadow prices y</dt>
              <dd className={statClass}>({y.map(f).join(', ')})</dd>
            </>
          ) : null}
        </dl>
        <p>{report.message}</p>
      </div>
    ) : (
      <p>Fix the model to see its dual.</p>
    );

  const details =
    report && report.rowSlackness.length ? (
      <div className="grid gap-3 md:grid-cols-2">
        <SlacknessTable caption="Complementary slackness, constraints: slack × y = 0" rows={report.rowSlackness} primalHeader="Slack" dualHeader="y (shadow price)" />
        <SlacknessTable caption="Complementary slackness, variables: x × dual slack = 0" rows={report.variableSlackness} primalHeader="x" dualHeader="Aᵀy − c" />
      </div>
    ) : null;

  const announcement = report
    ? report.strongDuality && p?.objective != null
      ? `Primal and dual optimum both equal ${f(p.objective)}.`
      : report.message
    : '';

  return (
    <DemoFrame
      demoId="duality-explorer"
      title={title}
      claim="When an LP has an optimum, its dual has the same optimal value, and the optimal dual variables are the shadow prices of the constraints."
      mode={mode}
      controls={controls}
      plot={plot}
      summary={summary}
      details={embed && details ? <details className="text-sm"><summary className="cursor-pointer select-none py-1 font-medium">Complementary slackness tables</summary>{details}</details> : details}
      announcement={announcement}
      onReset={reset}
      error={lp.state.ok ? null : model ? 'The model text has errors (see the editor); showing the last valid model.' : 'Enter a valid two-variable LP to start.'}
      footer="Toy models; numbers are illustrative. At the optimum the gradient c (black) is the sum of the dual-weighted normals yᵢ·aᵢ of the binding constraints (coloured, drawn tip to tail; grey for a variable held at zero): that is the geometric content of strong duality and KKT for LPs."
    />
  );
}
