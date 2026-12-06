'use client';

import type { FundraisingGoal } from '@/lib/goal-types';
import { GoalForm } from '../GoalForm';
import { Card } from './Card';

export function GoalSection({ goal }: { goal: FundraisingGoal }) {
  return (
    <Card title="Meta de recaudación">
      <GoalForm initial={goal} />
    </Card>
  );
}
