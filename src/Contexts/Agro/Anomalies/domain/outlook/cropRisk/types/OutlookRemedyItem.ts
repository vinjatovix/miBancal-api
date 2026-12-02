import type { RemedyPurpose } from '../../../entities/types/RemedyPurpose.js';

export type OutlookRemedyItem = {
  readonly slug: string;
  readonly name: string;
  readonly purposes: readonly RemedyPurpose[];
};

export type OutlookRemedyItemPrimitives = {
  slug: string;
  name: string;
  purposes: RemedyPurpose[];
};
