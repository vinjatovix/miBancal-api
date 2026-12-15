import type { OutlookCrop } from '../../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';
import { random } from '../../../../../shared/fixtures/random.js';

export const OutlookCropMother = {
  of: (overrides: Partial<OutlookCrop> = {}): OutlookCrop => ({
    plantInstanceId: random.uuid(),
    bedId: random.uuid(),
    plantId: random.uuid(),
    plantSlug: 'zanahoria',
    anomalies: ['mosca-de-la-zanahoria'],
    ...overrides
  }),

  withoutList: (overrides: Partial<OutlookCrop> = {}): OutlookCrop => {
    const { anomalies: _omitted, ...crop } = OutlookCropMother.of(overrides);

    return crop;
  }
};
