export const progressShare = ({ done, total }: { done: number; total: number }): number => total > 0 ? Math.min(1, done / total) : 0;
