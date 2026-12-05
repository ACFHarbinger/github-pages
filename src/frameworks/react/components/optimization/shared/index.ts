/**
 * Shared building blocks for the optimization demos. Import from here or from
 * the individual files. `loadHighs` is deliberately NOT re-exported: import it
 * from './loadHighs' only in the WASM demo so other demos never reference it.
 */
export { default as DemoFrame } from './DemoFrame';
export type { DemoFrameProps } from './DemoFrame';
export { default as PlaybackControls } from './PlaybackControls';
export type { PlaybackControlsProps } from './PlaybackControls';
export { usePlayback } from './usePlayback';
export type { Playback, PlaybackOptions } from './usePlayback';
export { default as LpEditor } from './LpEditor';
export type { LpEditorProps } from './LpEditor';
export { useLpModel, parseLpForDemo } from './useLpModel';
export type { LpModelRequirements, LpTextState, UseLpModel } from './useLpModel';
export { Plot2D, PlotSvg, Axes, createPlotScales, pathFromPoints, svgPointFromClient, DEFAULT_MARGIN } from './plot';
export type { Margin, PlotScales, PlotScaleOptions, Plot2DProps, PlotSvgProps, AxesProps } from './plot';
export { OR_COLORS, OR_SERIES, seriesColor, buttonClass, primaryButtonClass, selectClass, inputClass, labelClass, statClass, tableClass } from './ui';
export { pickPreset, paramNumber, paramSeed, paramChoice } from './demoParams';
