import { ensureNoActivePlantNames } from '../../../../../../src/Contexts/Agro/Anomalies/application/useCases/ensureNoActivePlantNames.js';
import { AnomalyNamedByPlantsException } from '../../../../../../src/Contexts/Agro/Anomalies/domain/errors/index.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { AffectedPlantsReaderMock } from '../../__mocks__/AffectedPlantsReaderMock.js';

const SLUG = 'pulgones';

describe('ensureNoActivePlantNames', () => {
  let reader: AffectedPlantsReaderMock;

  beforeEach(() => {
    reader = new AffectedPlantsReaderMock();
  });

  it('accepts an anomaly no active plant names', async () => {
    reader.givenActivePlantsNaming(0);

    await expect(ensureNoActivePlantNames(reader, SLUG)).resolves.toBe(
      undefined
    );
    reader.assertCountActiveNamingCalledOnceWith(SLUG);
  });

  it('refuses an anomaly named by active plants as a conflict carrying the slug and the count', async () => {
    reader.givenActivePlantsNaming(2);

    const refusal = ensureNoActivePlantNames(reader, SLUG);

    await expect(refusal).rejects.toBeInstanceOf(AnomalyNamedByPlantsException);
    await expect(refusal).rejects.toBeInstanceOf(DomainConflictException);
    await expect(refusal).rejects.toMatchObject({
      slug: SLUG,
      plantCount: 2
    });
    reader.assertCountActiveNamingCalledOnceWith(SLUG);
  });

  it('points the refusal to the plant filter by anomaly', async () => {
    reader.givenActivePlantsNaming(1);

    const refusal = ensureNoActivePlantNames(reader, SLUG);

    await expect(refusal).rejects.toThrow(`filter[anomaly][eq]=${SLUG}`);
  });
});
