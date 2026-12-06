'use client';

import type { RaffleStory } from '@/lib/story-types';
import { StoryForm } from '../StoryForm';
import { Card } from './Card';

export function StorySection({ story }: { story: RaffleStory }) {
  return (
    <Card title="La historia">
      <StoryForm initial={story} />
    </Card>
  );
}
