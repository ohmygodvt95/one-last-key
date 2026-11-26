import { ZxcvbnFactory } from '@zxcvbn-ts/core';
import * as common from '@zxcvbn-ts/language-common';

let factory: ZxcvbnFactory | null = null;

/** 0 (very weak) … 4 (very strong). */
export function passwordScore(pw: string): number {
  if (!pw) return 0;
  factory ??= new ZxcvbnFactory({ dictionary: { ...common.dictionary }, graphs: common.adjacencyGraphs });
  return factory.check(pw.slice(0, 128)).score;
}
