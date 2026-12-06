/**
 * Formato mínimo para textos del organizador (historia, novedades):
 * párrafos, saltos de línea, **negrita** y listas con "- " o "• ".
 * Devuelve una estructura que se dibuja con React como texto: el HTML y los
 * links nunca se interpretan.
 */
export interface TextRun {
  text: string;
  bold: boolean;
}

export type RichBlock =
  | { type: 'paragraph'; lines: TextRun[][] }
  | { type: 'list'; items: TextRun[][] };

const LIST_ITEM = /^\s*[-•]\s+/;

export function parseInline(text: string): TextRun[] {
  const runs: TextRun[] = [];
  const pattern = /\*\*(?=\S)(.+?)(?<=\S)\*\*/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) runs.push({ text: text.slice(last, match.index), bold: false });
    runs.push({ text: match[1], bold: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), bold: false });
  return runs;
}

export function parseRichText(source: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  for (const chunk of source.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    let paragraph: TextRun[][] = [];
    let list: TextRun[][] = [];
    const flush = () => {
      if (paragraph.length) blocks.push({ type: 'paragraph', lines: paragraph });
      if (list.length) blocks.push({ type: 'list', items: list });
      paragraph = [];
      list = [];
    };
    for (const rawLine of chunk.split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      if (LIST_ITEM.test(line)) {
        if (paragraph.length) {
          blocks.push({ type: 'paragraph', lines: paragraph });
          paragraph = [];
        }
        list.push(parseInline(line.replace(LIST_ITEM, '')));
      } else {
        if (list.length) {
          blocks.push({ type: 'list', items: list });
          list = [];
        }
        paragraph.push(parseInline(line));
      }
    }
    flush();
  }
  return blocks;
}
