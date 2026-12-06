import { describe, it, expect } from 'vitest';
import {
  calculateAndValidateWeights,
  formatWeightNumber,
  formatWeightWithUnit,
  formatContainerNumber,
  parseWeightValue,
} from '@/lib/validation/weight';

describe('Weight Calculation & Validation', () => {
  it('calculates exact Net Weight = Gross Weight - Tare Weight without float drift', () => {
    const res1 = calculateAndValidateWeights('28.44', '3.44');
    expect(res1.valid).toBe(true);
    expect(res1.grossWeight).toBe(28.44);
    expect(res1.tareWeight).toBe(3.44);
    expect(res1.netWeight).toBe(25);
    expect(formatWeightNumber(res1.netWeight)).toBe('25.00');

    const res2 = calculateAndValidateWeights(29.5, 3.5);
    expect(res2.valid).toBe(true);
    expect(res2.netWeight).toBe(26);

    const res3 = calculateAndValidateWeights('10.125', '1.005');
    expect(res3.valid).toBe(true);
    expect(res3.netWeight).toBe(9.12);
  });

  it('prevents negative gross or tare weights', () => {
    const negGross = calculateAndValidateWeights(-5, 1);
    expect(negGross.valid).toBe(false);
    expect(negGross.error).toContain('cannot be negative');

    const negTare = calculateAndValidateWeights(10, -2);
    expect(negTare.valid).toBe(false);
    expect(negTare.error).toContain('cannot be negative');
  });

  it('prevents Gross Weight less than Tare Weight (negative Net Weight)', () => {
    const res = calculateAndValidateWeights('10.00', '12.50');
    expect(res.valid).toBe(false);
    expect(res.error).toContain('cannot be less than Tare Weight');
  });

  it('handles equal Gross and Tare weights cleanly (Net Weight = 0)', () => {
    const res = calculateAndValidateWeights('5.00', '5.00');
    expect(res.valid).toBe(true);
    expect(res.netWeight).toBe(0);
    expect(formatWeightWithUnit(res.netWeight, 'Kgs')).toBe('0.00 Kgs');
  });

  it('formats weights consistently with units without double-appending units', () => {
    expect(formatWeightWithUnit(28.44, 'Kgs')).toBe('28.44 Kgs');
    expect(formatWeightWithUnit('25', 'Kgs')).toBe('25.00 Kgs');
    expect(formatWeightWithUnit('12.00 Kg', 'Kgs')).toBe('12.00 Kg');
    expect(parseWeightValue('28.44 Kgs')).toBe(28.44);
  });

  it('formats container numbers consistently', () => {
    expect(formatContainerNumber(1, 2)).toBe('01/02');
    expect(formatContainerNumber(2, 2)).toBe('02/02');
    expect(formatContainerNumber(1)).toBe('01');
  });
});
