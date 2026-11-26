import { normaliseRemedies } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/normaliseRemedies.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { AnomalyRemedyMother } from '../mothers/AnomalyRemedyMother.js';

const refusedKeysOf = (values: unknown): string[] =>
  Object.keys(invalidArgumentErrorsOf(() => normaliseRemedies(values)));

describe('normaliseRemedies', () => {
  it('keeps the order sent and trims each input', () => {
    const remedies = normaliseRemedies([
      AnomalyRemedyMother.of('  cola-caballo '),
      AnomalyRemedyMother.of('caldo-bordeles', ['curative'])
    ]);

    expect(remedies).toStrictEqual([
      AnomalyRemedyMother.of('cola-caballo'),
      AnomalyRemedyMother.of('caldo-bordeles', ['curative'])
    ]);
  });

  it('returns purposes as preventive then curative whatever the order sent', () => {
    const [remedy] = normaliseRemedies([
      AnomalyRemedyMother.of('infusion-manzanilla', ['curative', 'preventive'])
    ]);

    expect(remedy?.purposes).toStrictEqual(['preventive', 'curative']);
  });

  it('drops an empty purposes set', () => {
    const [remedy] = normaliseRemedies([
      AnomalyRemedyMother.of('caldo-bordeles', [])
    ]);

    expect(remedy).toStrictEqual(AnomalyRemedyMother.of('caldo-bordeles'));
    expect(remedy).not.toHaveProperty('purposes');
  });

  it('returns an empty list as empty', () => {
    expect(normaliseRemedies([])).toStrictEqual([]);
  });

  it.each([
    { remedies: 'caldo-bordeles' },
    { remedies: null },
    { remedies: {} }
  ])('refuses a value that is not a list ($remedies)', ({ remedies }) => {
    expect(refusedKeysOf(remedies)).toEqual(['remedies']);
  });

  it.each([
    { label: 'an item that is not an object', item: 'caldo-bordeles' },
    { label: 'a null item', item: null },
    { label: 'an input that is not a text', item: { input: 7 } },
    { label: 'a missing input', item: { purposes: ['curative'] } },
    { label: 'a blank input', item: { input: '   ' } }
  ])('refuses $label at its input', ({ item }) => {
    expect(
      refusedKeysOf([AnomalyRemedyMother.of('caldo-bordeles'), item])
    ).toEqual(['remedies.1.input']);
  });

  it('refuses an input already in the list ignoring letter case, at the repeat', () => {
    expect(
      refusedKeysOf([
        AnomalyRemedyMother.of('caldo-bordeles', ['curative']),
        AnomalyRemedyMother.of('cola-caballo'),
        AnomalyRemedyMother.of('Caldo-Bordeles', ['preventive'])
      ])
    ).toEqual(['remedies.2.input']);
  });

  it.each([{ purposes: 'curative' }, { purposes: null }, { purposes: {} }])(
    'refuses purposes that are not a list ($purposes)',
    ({ purposes }) => {
      expect(refusedKeysOf([{ input: 'caldo-bordeles', purposes }])).toEqual([
        'remedies.0.purposes'
      ]);
    }
  );

  it('refuses a purpose other than preventive or curative, at its index', () => {
    expect(
      refusedKeysOf([
        AnomalyRemedyMother.of('cola-caballo'),
        { input: 'caldo-bordeles', purposes: ['curative', 'repellent'] }
      ])
    ).toEqual(['remedies.1.purposes.1']);
  });

  it('refuses a repeated purpose', () => {
    expect(
      refusedKeysOf([
        AnomalyRemedyMother.of('caldo-bordeles', ['preventive', 'preventive'])
      ])
    ).toEqual(['remedies.0.purposes']);
  });
});
