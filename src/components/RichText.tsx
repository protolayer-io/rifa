import { Fragment } from 'react';
import { parseRichText, type TextRun } from '@/lib/rich-text';

function Runs({ runs }: { runs: TextRun[] }) {
  return (
    <>
      {runs.map((run, index) =>
        run.bold ? <strong key={index}>{run.text}</strong> : <Fragment key={index}>{run.text}</Fragment>,
      )}
    </>
  );
}

/** Texto del organizador con formato mínimo, dibujado siempre como texto (sin HTML). */
export function RichText({ source, className = '' }: { source: string; className?: string }) {
  return (
    <div className={`space-y-3 ${className}`}>
      {parseRichText(source).map((block, index) =>
        block.type === 'list' ? (
          <ul key={index} className="list-disc space-y-1 pl-5 text-left">
            {block.items.map((item, i) => (
              <li key={i}>
                <Runs runs={item} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={index}>
            {block.lines.map((line, i) => (
              <Fragment key={i}>
                {i > 0 && <br />}
                <Runs runs={line} />
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
