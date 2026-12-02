// The sun's path and the colour of the hour.
import { describe, expect, it } from 'vitest';
import { gradeAt, lampsAt, sunAt } from '../src/light';

describe('sunAt', () => {
  it('throws shadows west in the morning and east in the evening', () => {
    expect(sunAt(0.1).ux).toBeLessThan(0);
    expect(sunAt(0.9).ux).toBeGreaterThan(0);
  });
  it('keeps shadows short at noon and long near either end of the day', () => {
    expect(sunAt(0.5).len).toBeLessThan(sunAt(0.1).len);
    expect(sunAt(0.5).len).toBeLessThan(sunAt(0.9).len);
  });
  it('fades shadows at nightfall and under cloud', () => {
    expect(sunAt(1).alpha).toBeLessThan(0.01);
    expect(sunAt(0.5, 'showers').alpha).toBeLessThan(sunAt(0.5).alpha);
  });
});

describe('gradeAt', () => {
  it('leaves midday untinted and turns blue by nightfall', () => {
    expect(gradeAt(0.35).a).toBe(0);
    const [r, , b] = gradeAt(1).rgb;
    expect(b).toBeGreaterThan(r);
  });
});

describe('lampsAt', () => {
  it('lights the lamps only in the evening', () => {
    expect(lampsAt(0.5)).toBe(0);
    expect(lampsAt(1)).toBe(1);
  });
});
