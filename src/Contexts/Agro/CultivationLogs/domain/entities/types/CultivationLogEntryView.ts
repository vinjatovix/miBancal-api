import type { TransplantDetails } from './CultivationLogDetails.js';
import type { CultivationLogEntryPrimitives } from './CultivationLogEntryPrimitives.js';

type OneSideOfAMove<TDetails, THidden extends string = never> = Omit<
  CultivationLogEntryPrimitives,
  | 'details'
  | 'originBedName'
  | 'originLocationId'
  | 'originLocationName'
  | 'version'
  | THidden
> & { details: TDetails };

/**
 * What a reader is shown of an entry. A transplant with one side that they
 * cannot open is no longer a whole entry, so no aggregate is made from it.
 */
export type CultivationLogEntryView =
  | { kind: 'complete'; fields: CultivationLogEntryPrimitives }
  | {
      kind: 'arrival';
      fields: OneSideOfAMove<Pick<TransplantDetails, 'toBedId'>>;
    }
  | {
      kind: 'departure';
      fields: OneSideOfAMove<Pick<TransplantDetails, 'fromBedId'>, 'notes'>;
    };
