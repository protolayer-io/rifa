import { describe, expect, test } from 'vitest';
import { buildShareMessage, whatsappShareUrl } from '../share';

const URL_RIFA = 'https://rifa.example.com';

describe('buildShareMessage', () => {
  test('con descripción: nombre, para qué es y el link', () => {
    expect(
      buildShareMessage({
        raffleName: 'Rifa del Club',
        description: 'Para arreglar el techo del comedor',
        url: URL_RIFA,
      }),
    ).toBe(
      '🎟️ ¡Participá de Rifa del Club!\nPara arreglar el techo del comedor\nElegí tus números acá: https://rifa.example.com',
    );
  });

  test('sin descripción (o solo espacios) no deja una línea vacía', () => {
    for (const description of [null, '', '   ']) {
      expect(buildShareMessage({ raffleName: 'Rifa', description, url: URL_RIFA })).toBe(
        '🎟️ ¡Participá de Rifa!\nElegí tus números acá: https://rifa.example.com',
      );
    }
  });

  test('acorta una descripción muy larga para que el mensaje siga siendo corto', () => {
    const message = buildShareMessage({ raffleName: 'Rifa', description: 'a'.repeat(500), url: URL_RIFA });
    const descriptionLine = message.split('\n')[1];
    expect(descriptionLine.length).toBeLessThanOrEqual(160);
    expect(descriptionLine.endsWith('…')).toBe(true);
  });
});

describe('whatsappShareUrl', () => {
  test('codifica el mensaje completo (saltos de línea, acentos, emojis y &)', () => {
    const url = whatsappShareUrl('¡Hola & chau!\nhttps://rifa.example.com/?a=1&b=2');
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(url.slice('https://wa.me/?text='.length))).toBe(
      '¡Hola & chau!\nhttps://rifa.example.com/?a=1&b=2',
    );
  });
});
