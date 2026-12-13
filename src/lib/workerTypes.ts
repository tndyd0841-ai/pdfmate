import type { PageEdit, ImagePageOptions } from '../core/organize';
import type { PageNumberOptions, WatermarkOptions, Permissions } from '../core/edit';

export type EditOp =
  | { kind: 'pageNumbers'; options: PageNumberOptions }
  | { kind: 'watermark'; options: WatermarkOptions }
  | { kind: 'strip' }
  | { kind: 'protect'; userPassword: string; ownerPassword: string; permissions: Permissions }
  | { kind: 'unlock'; password: string };

export type SplitPlan = { kind: 'groups'; groups: number[][] } | { kind: 'size'; maxBytes: number };

export type WorkerIn =
  | { type: 'split'; file: File; plan: SplitPlan }
  | { type: 'merge'; files: File[] }
  | { type: 'organize'; file: File; edits: PageEdit[] }
  | { type: 'images'; files: File[]; options: ImagePageOptions }
  | { type: 'edit'; file: File; op: EditOp; fontUrl: string };

export type ErrorCode = 'encrypted' | 'invalid' | 'singlePageTooBig' | 'noPages' | 'memory' | 'generic' | 'empty' | 'cropTooBig' | 'badImage' | 'badPassword' | 'notEncrypted' | 'needFont' | 'emptyText' | 'fontLoad';

export type WorkerOut =
  | { type: 'progress'; done: number; total: number; note?: string }
  | { type: 'file'; index: number; group: number[]; bytes: Uint8Array; oversize: boolean }
  | { type: 'done' }
  | { type: 'error'; code: ErrorCode; detail: string };
