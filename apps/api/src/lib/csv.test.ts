import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';

const lines = (value: string | null) =>
  toCsv([{ value }], [['Nome', (row: { value: string | null }) => row.value]]);

describe('toCsv', () => {
  it('separa por ponto e vírgula e deixa vazio o que não existe', () => {
    const csv = toCsv(
      [{ a: 'Ana', b: null }],
      [
        ['A', (row) => row.a],
        ['B', (row) => row.b],
      ],
    );
    expect(csv).toBe('\uFEFFA;B\r\nAna;\r\n');
  });

  it('protege aspas, separadores e quebras de linha', () => {
    expect(lines('Granja "Sol"; norte')).toContain('"Granja ""Sol""; norte"');
    expect(lines('a\nb')).toContain('"a\nb"');
  });

  it('não deixa um texto virar fórmula na planilha', () => {
    expect(lines('=1+1')).toContain("'=1+1");
    expect(lines('@SOMA(A1)')).toContain("'@SOMA(A1)");
  });
});
