import { describe, expect, it } from 'vitest';
import {
  erf,
  fSurvival,
  logGamma,
  normalCdf,
  normalPdf,
  normalQuantile,
  regularizedGammaP,
  regularizedGammaQ,
  regularizedIncompleteBeta,
  studentTCdf,
  studentTTwoSidedPValue,
} from '@/src/utils/stats';

// References: scipy.special / scipy.stats 1.15.3.
describe('special functions and distributions', () => {
  it('computes log-gamma', () => {
    expect(logGamma(0.5)).toBeCloseTo(0.5723649429247, 12);
    expect(logGamma(10.3)).toBeCloseTo(13.482036786138359, 11);
    expect(logGamma(1000.5)).toBeCloseTo(5908.674175848678, 8);
    expect(logGamma(1)).toBeCloseTo(0, 13);
    expect(logGamma(5)).toBeCloseTo(Math.log(24), 13);
  });

  it('computes regularized incomplete beta and gamma functions', () => {
    expect(regularizedIncompleteBeta(0.4, 2, 3)).toBeCloseTo(0.5248, 13);
    expect(regularizedIncompleteBeta(0.9, 0.5, 7.5)).toBeCloseTo(0.9999999932897103, 13);
    expect(regularizedIncompleteBeta(0, 2, 3)).toBe(0);
    expect(regularizedIncompleteBeta(1, 2, 3)).toBe(1);
    expect(regularizedIncompleteBeta(0.5, -1, 3)).toBeNaN();
    expect(regularizedGammaP(2.5, 1.7)).toBeCloseTo(0.36143007689620493, 13);
    expect(regularizedGammaQ(2.5, 7)).toBeCloseTo(0.01560941610026691, 13);
    expect(erf(0.5)).toBeCloseTo(0.5204998778130465, 13);
    expect(erf(-0.5)).toBeCloseTo(-0.5204998778130465, 13);
  });

  it('computes normal pdf, cdf (including tails) and quantiles', () => {
    expect(normalCdf(1)).toBeCloseTo(0.8413447460685429, 13);
    expect(normalCdf(-5) / 2.866515718791933e-7).toBeCloseTo(1, 10);
    expect(normalCdf(0)).toBe(0.5);
    expect(normalPdf(1.3, 0.5, 2)).toBeCloseTo(0.18413507015166167, 14);
    expect(normalQuantile(0.975)).toBeCloseTo(1.959963984540054, 11);
    expect(normalQuantile(0.001)).toBeCloseTo(-3.090232306167813, 10);
    expect(normalQuantile(0.5)).toBeCloseTo(0, 12);
    expect(normalQuantile(0)).toBe(-Infinity);
    expect(normalQuantile(2)).toBeNaN();
  });

  it('computes Student t and F tail probabilities', () => {
    expect(studentTCdf(2, 10)).toBeCloseTo(0.9633059826146297, 13);
    expect(studentTCdf(-1.5, 3)).toBeCloseTo(0.11529193262241141, 13);
    expect(studentTTwoSidedPValue(2, 10)).toBeCloseTo(0.07338803477074039, 13);
    expect(studentTTwoSidedPValue(-2, 10)).toBeCloseTo(0.07338803477074039, 13);
    expect(fSurvival(17.99, 1, 9)).toBeCloseTo(0.0021696073612644763, 13);
    expect(fSurvival(3.2, 4, 20)).toBeCloseTo(0.03483162372878263, 13);
    expect(fSurvival(0, 4, 20)).toBe(1);
    expect(studentTCdf(1, 0)).toBeNaN();
  });
});
