export type SplitPlan = { kind: 'groups'; groups: number[][] } | { kind: 'size'; maxBytes: number };

export type WorkerIn =
  | { type: 'split'; file: File; plan: SplitPlan }
  | { type: 'merge'; files: File[] };

export type ErrorCode = 'encrypted' | 'invalid' | 'singlePageTooBig' | 'noPages' | 'memory' | 'generic';

export type WorkerOut =
  | { type: 'progress'; done: number; total: number }
  | { type: 'file'; index: number; group: number[]; bytes: Uint8Array; oversize: boolean }
  | { type: 'done' }
  | { type: 'error'; code: ErrorCode; detail: string };
