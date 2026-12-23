export type LineState = 'waiting' | 'packed' | 'swapped' | 'missing';
export type Line = { id: string; qty: number; state: LineState; swap: string | null };
export type Job = {
  id: string; code?: string; status: 'paid' | 'packing' | 'ready'; ifMissing: 'swap' | 'refund';
  at: number; bags: number | null; who: string; mine: boolean; lines: Line[];
};
export type Verdict = 'ok' | 'used' | 'expired' | 'other store' | 'not ready' | 'unknown' | 'to pack';
export type Check = { storeId?: string; result: Verdict; mode?: 'aisle' | 'collect'; total?: number; bags?: number | null; usedAt?: number | null; lines?: { id: string; qty: number }[] };
export type Today = {
  sales: number; orders: number; packMinutes: number | null; passes: number; stopped: number; finished: string[];
  returns: { id: string; product: string; qty: number; reason: string; amount: number }[];
  walletPaid: number; givenBack: number; prices: Record<string, number>; packers: { name: string; orders: number; minutes: number | null }[];
};
export type Role = 'packer' | 'door' | 'manager';
