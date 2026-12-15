import {
  embedRemedySummaries,
  embedsRemedies
} from '../../../../../../src/Contexts/Agro/Anomalies/application/useCases/embedRemedySummaries.js';
import { RemedySummaryReaderMock } from '../../__mocks__/RemedySummaryReaderMock.js';
import { AnomalyRemedyMother } from '../../domain/mothers/AnomalyRemedyMother.js';
import { AnomalyReadViewMother } from '../queries/AnomalyReadViewMother.js';
import { RemedySummaryViewMother } from '../queries/RemedySummaryViewMother.js';

const { of: remedy } = AnomalyRemedyMother;

describe('embedsRemedies', () => {
  it('is true when include names remedies', () => {
    expect(embedsRemedies({ include: ['remedies'] })).toBe(true);
  });

  it('is false when there is no include', () => {
    expect(embedsRemedies({})).toBe(false);
  });
});

describe('embedRemedySummaries', () => {
  let reader: RemedySummaryReaderMock;

  beforeEach(() => {
    reader = new RemedySummaryReaderMock();
  });

  it('returns the views as they are without a lookup when none holds remedies', async () => {
    const views = [AnomalyReadViewMother.base(), AnomalyReadViewMother.base()];

    await expect(embedRemedySummaries(views, reader)).resolves.toStrictEqual(
      views
    );
    reader.assertFindActiveSummariesBySlugsNotCalled();
  });

  it('reads the distinct inputs of every view in one lookup', async () => {
    const views = [
      AnomalyReadViewMother.withRemedies([
        remedy('caldo-bordeles'),
        remedy('cola-caballo')
      ]),
      AnomalyReadViewMother.withRemedies(
        [remedy('cola-caballo'), remedy('jabon-potasico')],
        'oidio'
      )
    ];

    await embedRemedySummaries(views, reader);

    reader.assertFindActiveSummariesBySlugsCalledOnceWith([
      'caldo-bordeles',
      'cola-caballo',
      'jabon-potasico'
    ]);
  });

  it('embeds each found input in order, keeping its purposes and the slug of an input not found', async () => {
    const caldo = RemedySummaryViewMother.of('caldo-bordeles');
    const manzanilla = RemedySummaryViewMother.of('infusion-manzanilla');
    reader.givenSummaries(caldo, manzanilla);

    const [embedded] = await embedRemedySummaries(
      [AnomalyReadViewMother.withRemedies()],
      reader
    );

    expect(embedded?.remedies).toStrictEqual([
      { input: caldo, purposes: ['curative'] },
      { input: 'cola-caballo', purposes: ['curative'] },
      { input: manzanilla, purposes: ['preventive', 'curative'] }
    ]);
  });

  it('leaves a view without remedies exactly as it was', async () => {
    reader.givenSummaries(RemedySummaryViewMother.of('caldo-bordeles'));
    const without = AnomalyReadViewMother.base();

    const [, embedded] = await embedRemedySummaries(
      [AnomalyReadViewMother.withRemedies(), without],
      reader
    );

    expect(embedded).toBe(without);
  });
});
