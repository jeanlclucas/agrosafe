import { describe, expect, it } from 'vitest';
import { axisMax } from './charts';

describe('axisMax', () => {
  it('cabe o maior valor em quatro divisões inteiras', () => {
    expect([0, 1, 4, 5, 9, 17, 41, 230].map(axisMax)).toEqual([4, 4, 4, 8, 12, 20, 80, 240]);
  });
});
