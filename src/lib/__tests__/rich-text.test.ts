import { describe, expect, test } from 'vitest';
import { parseRichText } from '../rich-text';

describe('parseRichText', () => {
  test('separa párrafos por línea en blanco y respeta saltos simples', () => {
    expect(parseRichText('Hola\nmundo\n\nSegundo')).toEqual([
      { type: 'paragraph', lines: [[{ text: 'Hola', bold: false }], [{ text: 'mundo', bold: false }]] },
      { type: 'paragraph', lines: [[{ text: 'Segundo', bold: false }]] },
    ]);
  });

  test('negrita con **texto**', () => {
    expect(parseRichText('Tiene **insuficiencia renal** y más')).toEqual([
      {
        type: 'paragraph',
        lines: [
          [
            { text: 'Tiene ', bold: false },
            { text: 'insuficiencia renal', bold: true },
            { text: ' y más', bold: false },
          ],
        ],
      },
    ]);
  });

  test('listas con "- " o "• "', () => {
    expect(parseRichText('Necesitamos:\n- Medicamentos\n• **Pañales**')).toEqual([
      { type: 'paragraph', lines: [[{ text: 'Necesitamos:', bold: false }]] },
      {
        type: 'list',
        items: [[{ text: 'Medicamentos', bold: false }], [{ text: 'Pañales', bold: true }]],
      },
    ]);
  });

  test('el HTML y los links quedan como texto literal (nunca se interpretan)', () => {
    const blocks = parseRichText('<script>alert(1)</script> [x](javascript:alert(1))');
    expect(blocks).toEqual([
      {
        type: 'paragraph',
        lines: [[{ text: '<script>alert(1)</script> [x](javascript:alert(1))', bold: false }]],
      },
    ]);
  });

  test('asteriscos sin cerrar quedan como texto; vacío no genera bloques', () => {
    expect(parseRichText('5 ** 2')).toEqual([{ type: 'paragraph', lines: [[{ text: '5 ** 2', bold: false }]] }]);
    expect(parseRichText('  \n\n ')).toEqual([]);
  });
});
