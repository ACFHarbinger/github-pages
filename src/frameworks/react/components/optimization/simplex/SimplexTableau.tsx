'use client';

import React from 'react';
import type { SimplexStep } from '@/src/simulations/optimization/lp/simplex';
import { formatFraction } from '@/src/simulations/optimization/format';
import { tableClass } from '../shared';

const enteringBg = 'bg-amber-50 dark:bg-amber-950/60';
const leavingBg = 'bg-sky-50 dark:bg-sky-950/60';

/**
 * The simplex tableau at one recorded step. The entering column and leaving
 * row are tinted and named in the caption; the pivot cell is outlined and
 * carries a visually hidden "(pivot)" note, so colour is never the only cue.
 * The ratio column shows the minimum-ratio test for the entering column.
 */
export default function SimplexTableau({ step }: { step: SimplexStep }) {
  const { columns, tableau, basis, entering, leavingRow, ratios } = step;
  const m = tableau.length - 1;
  const showRatios = ratios !== undefined && entering !== undefined;
  const enteringName = entering !== undefined ? columns[entering]?.name : undefined;
  const leavingName = leavingRow !== undefined ? columns[basis[leavingRow]]?.name : undefined;
  const minRatio = showRatios ? Math.min(...ratios!.filter((r): r is number => r !== null)) : NaN;

  const caption = [
    `Tableau, phase ${step.phase}.`,
    enteringName ? `Entering column ${enteringName}.` : '',
    leavingName ? `Leaving row ${leavingName}.` : '',
    step.pivotValue !== undefined ? `Pivot element ${formatFraction(step.pivotValue)}.` : '',
    step.phase === 1 ? 'The bottom row is the phase 1 objective (sum of artificials).' : 'The bottom row holds z_j − c_j; a negative entry can enter.',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <table className={tableClass}>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Basis</th>
          {columns.map((c, k) => (
            <th key={`${c.name}-${k}`} scope="col" className={k === entering ? enteringBg : undefined}>
              {c.name}
              {k === entering ? <span className="sr-only"> (entering)</span> : null}
            </th>
          ))}
          <th scope="col">RHS</th>
          {showRatios ? (
            <th scope="col" title="Minimum-ratio test: RHS divided by the positive entries of the entering column">
              Ratio
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {tableau.map((row, r) => {
          const isObjective = r === m;
          const isLeaving = r === leavingRow;
          const label = isObjective ? (step.phase === 1 ? 'w' : 'z') : (columns[basis[r]]?.name ?? '?');
          return (
            <tr key={r} className={isLeaving ? leavingBg : isObjective ? 'font-semibold' : undefined}>
              <th scope="row" className="text-left">
                {label}
                {isLeaving ? <span className="sr-only"> (leaving)</span> : null}
              </th>
              {row.slice(0, columns.length).map((v, k) => {
                const isPivot = isLeaving && k === entering;
                return (
                  <td
                    key={k}
                    className={[
                      k === entering && !isLeaving ? enteringBg : '',
                      isPivot ? 'font-bold outline outline-2 -outline-offset-2 outline-slate-900 dark:outline-slate-100' : '',
                    ].join(' ')}
                  >
                    {formatFraction(v)}
                    {isPivot ? <span className="sr-only"> (pivot)</span> : null}
                  </td>
                );
              })}
              <td>{formatFraction(row[columns.length])}</td>
              {showRatios ? (
                <td className={!isObjective && ratios![r] !== null && ratios![r] === minRatio ? 'font-semibold' : 'text-slate-400 dark:text-slate-500'}>
                  {isObjective ? '' : ratios![r] === null || ratios![r] === undefined ? '—' : formatFraction(ratios![r]!)}
                </td>
              ) : null}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
