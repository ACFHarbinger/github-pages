/**
 * Anscombe's quartet: four small datasets with (nearly) identical summary
 * statistics (mean x = 9, var x = 11, mean y ≈ 7.50, var y ≈ 4.12,
 * r ≈ 0.816, fit y ≈ 3.00 + 0.500x, R² ≈ 0.67) that look completely
 * different when plotted.
 *
 * Source: F. J. Anscombe (1973), "Graphs in Statistical Analysis",
 * The American Statistician 27(1):17–21, https://doi.org/10.1080/00031305.1973.10478966
 * (also R's built-in `anscombe` data set).
 */

export type AnscombeSetId = 'I' | 'II' | 'III' | 'IV';

export interface AnscombeSet {
  id: AnscombeSetId;
  x: readonly number[];
  y: readonly number[];
}

const X123 = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5] as const;

export const ANSCOMBE: ReadonlyArray<AnscombeSet> = [
  { id: 'I', x: X123, y: [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68] },
  { id: 'II', x: X123, y: [9.14, 8.14, 8.74, 8.77, 9.26, 8.1, 6.13, 3.1, 9.13, 7.26, 4.74] },
  { id: 'III', x: X123, y: [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73] },
  { id: 'IV', x: [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8], y: [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.5, 5.56, 7.91, 6.89] },
];

export const ANSCOMBE_SOURCE = {
  title: 'Anscombe (1973), Graphs in Statistical Analysis',
  url: 'https://doi.org/10.1080/00031305.1973.10478966',
} as const;
