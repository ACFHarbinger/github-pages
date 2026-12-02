/**
 * Accessible chart kit (lane 6). d3 is used only for scales, shapes and
 * formatting; React renders every SVG element. Every chart:
 *   - is one keyboard tab stop (`role="img"` SVG) with arrow-key stepping
 *     through marks, a hover/focus tooltip and a polite live region that
 *     updates per keyboard step only;
 *   - renders a visible text summary and a `<details>` data table;
 *   - reads `--color-chart-1..8` (light/dark) with a validated fallback and
 *     pairs every categorical color with a marker shape;
 *   - shows an empty state instead of an empty plot.
 *
 * Import from this barrel inside client components / demos. Charts are
 * client components; load demos that use them via the demo registry's
 * dynamic `import()` so they never reach the home page bundle.
 */
export { ResponsiveContainer, useElementWidth } from './ResponsiveContainer';
export type { ContainerSize, ResponsiveContainerProps } from './ResponsiveContainer';

export { AxisBottom, AxisLeft, GridLines, ReferenceLines, isBandScale, leftMarginFor } from './Axis';
export type { AxisProps, AxisScale, ContinuousScaleLike, GridLinesProps, ReferenceLinesProps } from './Axis';

export { ChartLegend, ColorRampLegend } from './Legend';
export type { ChartLegendProps, ColorRampLegendProps, LegendItem, LegendKey } from './Legend';

export { ChartTooltip, tooltipText } from './Tooltip';
export type { ChartTooltipProps, TooltipRow } from './Tooltip';

export { ChartFrame, PLOT_SVG_CLASS } from './ChartFrame';
export type { ChartFrameProps } from './ChartFrame';

export { ChartDataTable } from './ChartDataTable';
export type { ChartDataTableProps, DataTableColumn } from './ChartDataTable';

export { LineChart } from './LineChart';
export type { LineChartProps, LineSeries, XYPoint } from './LineChart';

export { ScatterPlot } from './ScatterPlot';
export type { ScatterDatum, ScatterPlotProps } from './ScatterPlot';

export { BarChart } from './BarChart';
export type { BarChartProps, BarDatum } from './BarChart';

export { Histogram } from './Histogram';
export type { HistogramProps } from './Histogram';

export { Heatmap } from './Heatmap';
export type { HeatmapProps } from './Heatmap';

export { BoxPlot } from './BoxPlot';
export type { BoxGroup, BoxPlotProps } from './BoxPlot';

export { ScatterMatrix } from './ScatterMatrix';
export type { MatrixVariable, ScatterMatrixProps } from './ScatterMatrix';

export { SERIES_SYMBOLS, SeriesSymbol, symbolForSlot, symbolPath } from './symbols';
export type { SeriesSymbolProps, SymbolName } from './symbols';

export {
  CHART_SLOT_COUNT,
  DEFAULT_CHART_THEME,
  FALLBACK_CATEGORICAL,
  FALLBACK_CHROME,
  contrastRatio,
  divergingInterpolator,
  normalizeCssColor,
  readableTextOn,
  resolveChartTheme,
  sequentialInterpolator,
  seriesColor,
} from './theme';
export type { ChartChrome, ChartTheme, ColorMode } from './theme';

export { getDocumentColorMode, resetChartThemeCache, useChartTheme } from './useChartTheme';
export { useChartIds, useGridNavigation, useListNavigation } from './useChartNavigation';
export type { ActivationSource, GridCell, GridNavigation, ListNavigation } from './useChartNavigation';

export { axisTickFormat, estimateTextWidth, formatFixed, formatNumber, formatPercent, truncateLabel } from './format';
export type { NumberFormatter } from './format';

export { barPath, innerSize, localPoint, nearestIndex, paddedExtent, tickCount } from './plot';
export type { BandScale, ChartCommonProps, Margin, PlotContext, ReferenceLine } from './types';
