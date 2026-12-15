import {
  outlookRemediesOf,
  remedySlugsOf
} from '../../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';
import { AnomalyRemedyMother } from '../../mothers/AnomalyRemedyMother.js';

const NAMES = new Map([
  ['caldo-bordeles', 'Caldo bordelés'],
  ['azufre', 'Azufre'],
  ['leche', 'Leche'],
  ['malla-antiinsectos', 'Malla antiinsectos']
]);

describe('outlook remedies', () => {
  it('puts the preventive links first, keeping the stored order in each group', () => {
    const links = [
      AnomalyRemedyMother.of('caldo-bordeles', ['curative']),
      AnomalyRemedyMother.of('azufre', ['preventive', 'curative']),
      AnomalyRemedyMother.of('leche', ['preventive'])
    ];

    expect(outlookRemediesOf(links, NAMES).map(({ slug }) => slug)).toEqual([
      'azufre',
      'leche',
      'caldo-bordeles'
    ]);
  });

  it('lists a link without purposes after the preventive ones, with no purpose', () => {
    const links = [
      AnomalyRemedyMother.of('malla-antiinsectos'),
      AnomalyRemedyMother.of('leche', ['preventive'])
    ];

    expect(outlookRemediesOf(links, NAMES)).toStrictEqual([
      { slug: 'leche', name: 'Leche', purposes: ['preventive'] },
      { slug: 'malla-antiinsectos', name: 'Malla antiinsectos', purposes: [] }
    ]);
  });

  it('leaves out a link whose garden input has no active name and keeps the others', () => {
    const links = [
      AnomalyRemedyMother.of('retirado', ['preventive']),
      AnomalyRemedyMother.of('azufre', ['curative'])
    ];

    expect(outlookRemediesOf(links, NAMES).map(({ slug }) => slug)).toEqual([
      'azufre'
    ]);
  });

  it('is empty without links', () => {
    expect(outlookRemediesOf(undefined, NAMES)).toEqual([]);
    expect(outlookRemediesOf([], NAMES)).toEqual([]);
  });

  it('carries only the slug, the name and the purposes', () => {
    const links = [
      AnomalyRemedyMother.withResources('azufre', [
        { type: 'article', url: 'https://example.org/azufre' }
      ])
    ];

    expect(outlookRemediesOf(links, NAMES)).toStrictEqual([
      { slug: 'azufre', name: 'Azufre', purposes: [] }
    ]);
  });

  it('collects the distinct linked slugs of every view', () => {
    expect(
      remedySlugsOf([
        {
          remedies: [
            AnomalyRemedyMother.of('azufre'),
            AnomalyRemedyMother.of('leche')
          ]
        },
        {},
        { remedies: [AnomalyRemedyMother.of('azufre')] }
      ])
    ).toEqual(['azufre', 'leche']);
  });
});
