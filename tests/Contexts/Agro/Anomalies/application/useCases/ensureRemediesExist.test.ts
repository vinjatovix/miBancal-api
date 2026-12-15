import { ensureRemediesExist } from '../../../../../../src/Contexts/Agro/Anomalies/application/useCases/ensureRemediesExist.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { RemedySummaryReaderMock } from '../../__mocks__/RemedySummaryReaderMock.js';
import { AnomalyRemedyMother } from '../../domain/mothers/AnomalyRemedyMother.js';

const refusalOf = async (
  promise: Promise<void>
): Promise<InvalidArgumentException> => {
  const refusal: unknown = await promise.then(
    () => undefined,
    (error: unknown) => error
  );

  expect(refusal).toBeInstanceOf(InvalidArgumentException);
  return refusal as InvalidArgumentException;
};

describe('ensureRemediesExist', () => {
  let reader: RemedySummaryReaderMock;

  beforeEach(() => {
    reader = new RemedySummaryReaderMock();
  });

  it.each([
    { label: 'no list', remedies: undefined },
    { label: 'an empty list', remedies: [] }
  ])('makes no lookup for $label', async ({ remedies }) => {
    await ensureRemediesExist(reader, remedies);

    reader.assertFindExistingSlugsNotCalled();
  });

  it('looks up every input of the list at once and accepts active inputs', async () => {
    reader.givenExistingSlugs(
      'caldo-bordeles',
      'cola-caballo',
      'infusion-manzanilla'
    );

    await ensureRemediesExist(reader, AnomalyRemedyMother.mildiuList());

    reader.assertFindExistingSlugsCalledOnceWith([
      'caldo-bordeles',
      'cola-caballo',
      'infusion-manzanilla'
    ]);
  });

  it('refuses the list naming every input that is not active', async () => {
    reader.givenExistingSlugs('cola-caballo');

    const refusal = await refusalOf(
      ensureRemediesExist(reader, AnomalyRemedyMother.mildiuList())
    );

    expect(Object.keys(refusal.errors ?? {})).toEqual(['remedies']);
    expect(refusal.message).toContain('caldo-bordeles');
    expect(refusal.message).toContain('infusion-manzanilla');
    expect(refusal.message).not.toContain('cola-caballo');
  });
});
