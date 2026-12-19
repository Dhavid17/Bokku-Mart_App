import type { Job } from './types';

// Pitch mode only. Made up people and orders.
const job = (id: string, code: string, who: string, at: number, ifMissing: Job['ifMissing'], items: [string, number][]): Job => ({
  id, code, who, at, ifMissing, status: 'paid', bags: null, mine: false,
  lines: items.map(([p, qty]) => ({ id: p, qty, state: 'waiting', swap: null })),
});

export const sampleJobs = (now: number): Job[] => [
  job('s1', 'RQ7KMD', 'Funke', now - 17 * 60_000, 'swap', [['rice10', 1], ['oil3', 1], ['tomato', 4], ['cubes', 2], ['evap', 3], ['tissue', 1]]),
  job('s2', 'H4WTXE', 'Chidi', now - 8 * 60_000, 'refund', [['bread', 2], ['eggs', 1], ['milkpowder', 1], ['cocoa', 1]]),
  job('s3', 'ZN2GPA', 'Amina', now - 3 * 60_000, 'swap', [['detergent', 1], ['bleach', 2], ['dish', 1], ['soap', 4], ['water', 1]]),
];
export const sampleNewJob = (now: number): Job => job('new', 'LU9BSY', 'Segun', now, 'swap', [['noodles40', 1], ['eggs', 2], ['juice', 2]]);
