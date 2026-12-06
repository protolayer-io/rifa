'use client';

import { useState } from 'react';
import { hasStory, type RaffleStory } from '@/lib/story-types';
import { RichText } from './RichText';

const COLLAPSE_AFTER = 600;

/** "La historia" en la página pública: beneficiario, frase destacada y texto. */
export function RaffleStorySection({ story }: { story: RaffleStory }) {
  const [isExpanded, setIsExpanded] = useState(false);
  if (!hasStory(story)) return null;
  const isLong = (story.story?.length ?? 0) > COLLAPSE_AFTER;
  const details = [
    story.beneficiaryAge !== null ? `${story.beneficiaryAge} años` : null,
    story.beneficiaryLocation ? `📍 ${story.beneficiaryLocation}` : null,
  ].filter(Boolean);

  return (
    <section
      aria-labelledby="la-historia"
      className="mx-auto mt-8 max-w-2xl rounded-3xl bg-white/90 p-6 text-slate-700 shadow-sm ring-1 ring-violet-100"
    >
      <h2 id="la-historia" className="text-center text-2xl font-bold text-slate-800">
        La historia
      </h2>
      {story.beneficiaryName && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 px-4 py-3 text-white">
          <span className="text-lg font-semibold">{story.beneficiaryName}</span>
          {details.length > 0 && <span className="text-sm opacity-90">{details.join(' · ')}</span>}
        </div>
      )}
      {story.story && (
        <div className="relative mt-4">
          <div className={isLong && !isExpanded ? 'max-h-60 overflow-hidden' : ''}>
            <RichText source={story.story} className="leading-relaxed" />
          </div>
          {isLong && !isExpanded && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white" />
          )}
          {isLong && (
            <button
              type="button"
              onClick={() => setIsExpanded((value) => !value)}
              className="mt-2 font-semibold text-violet-700 hover:underline"
            >
              {isExpanded ? 'Leer menos' : 'Leer más'}
            </button>
          )}
        </div>
      )}
      {story.highlight && (
        <p className="mt-5 text-center text-xl font-semibold italic text-violet-700">{story.highlight}</p>
      )}
    </section>
  );
}
