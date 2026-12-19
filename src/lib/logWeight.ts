type HistorySet = {
  activity_id: number;
  exercise_id: number;
  set_number: number;
  completed_at: string;
  weight: number | null;
};

// History is newest first. Use the opening working set rather than a final
// lighter back-off set. Do not mix sets from different sessions.
export function lastWorkingSets<T extends HistorySet>(history: T[]) {
  const result = new Map<number, T>();
  for (const row of history) {
    const current = result.get(row.exercise_id);
    if (!current || (current.activity_id === row.activity_id &&
        row.set_number < current.set_number)) {
      result.set(row.exercise_id, row);
    }
  }
  return result;
}

export function logWeight(target: number | null, previous: number | null | undefined,
  applied: boolean) {
  return applied ? target : previous ?? target;
}
