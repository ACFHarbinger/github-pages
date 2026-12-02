'use client';

import { useMemo, useRef, useState } from 'react';
import type { LpModel } from '@/src/simulations/optimization/lp/model';
import { parseLp } from '@/src/simulations/optimization/lp/parse';
import type { LpParseIssue, LpParseOptions } from '@/src/simulations/optimization/lp/parse';

export interface LpModelRequirements extends LpParseOptions {
  /** Require exactly this many variables (2 for the 2D demos). */
  exactVariables?: number;
  /** Require at least one integer variable (branch and bound). */
  requireInteger?: boolean;
}

export type LpTextState =
  | { ok: true; model: LpModel; warnings: LpParseIssue[]; errors: [] }
  | { ok: false; model: null; warnings: LpParseIssue[]; errors: LpParseIssue[] };

/** Parse `text` and apply demo-specific requirements. Pure. */
export function parseLpForDemo(text: string, requirements: LpModelRequirements = {}): LpTextState {
  const result = parseLp(text, requirements);
  if (!result.ok) return { ok: false, model: null, warnings: result.warnings, errors: result.errors };
  const errors: LpParseIssue[] = [];
  const { model } = result;
  if (requirements.exactVariables !== undefined && model.variables.length !== requirements.exactVariables) {
    errors.push({
      line: 1,
      column: 1,
      message: `This tool draws exactly ${requirements.exactVariables} variables; the model has ${model.variables.length} (${model.variables.join(', ')}).`,
    });
  }
  if (requirements.requireInteger && !model.integer.some(Boolean)) {
    errors.push({ line: 1, column: 1, message: 'Mark at least one variable as integer, e.g. "int x, y".' });
  }
  if (errors.length) return { ok: false, model: null, warnings: result.warnings, errors };
  return { ok: true, model, warnings: result.warnings, errors: [] };
}

export interface UseLpModel {
  text: string;
  setText(text: string): void;
  /** Parse state of the current text. */
  state: LpTextState;
  /** The most recent model that parsed (stays put while the visitor types an invalid edit). */
  model: LpModel | null;
  /** Bumps whenever `model` changes; pass as `usePlayback({ resetKey })`. */
  modelVersion: number;
}

/**
 * Text + parsed model for an LP editor. Parsing is synchronous (tiny models),
 * memoized on the text. Invalid text keeps the last good model so the plot
 * does not blank out mid-edit; show `state.errors` next to the editor.
 */
export function useLpModel(initialText: string, requirements: LpModelRequirements = {}): UseLpModel {
  const [text, setText] = useState(initialText);
  const { exactVariables, requireInteger, maxConstraints, maxVariables } = requirements;
  const state = useMemo(
    () => parseLpForDemo(text, { exactVariables, requireInteger, maxConstraints, maxVariables }),
    [text, exactVariables, requireInteger, maxConstraints, maxVariables],
  );
  const lastGood = useRef<{ model: LpModel | null; version: number }>({ model: null, version: 0 });
  if (state.ok && state.model !== lastGood.current.model) {
    lastGood.current = { model: state.model, version: lastGood.current.version + 1 };
  }
  return { text, setText, state, model: lastGood.current.model, modelVersion: lastGood.current.version };
}
