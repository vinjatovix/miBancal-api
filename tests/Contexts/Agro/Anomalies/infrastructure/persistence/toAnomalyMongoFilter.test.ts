import type { AnomalyFilter } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyFilter.js';
import { AnomalyStatus } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyStatus.js';
import { toAnomalyMongoFilter } from '../../../../../../src/Contexts/Agro/Anomalies/infrastructure/persistence/toAnomalyMongoFilter.js';
import { MongoQueryTranslator } from '../../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoQueryTranslator.js';

describe('toAnomalyMongoFilter', () => {
  it('matches the stored remedy inputs for a single slug', () => {
    expect(
      toAnomalyMongoFilter({ remedy: { eq: 'caldo-bordeles' } })
    ).toStrictEqual({ 'remedies.input': 'caldo-bordeles' });
  });

  it('matches the stored remedy inputs for any of several slugs', () => {
    expect(
      toAnomalyMongoFilter({
        remedy: { in: ['caldo-bordeles', 'jabon-potasico'] }
      })
    ).toStrictEqual({
      'remedies.input': { $in: ['caldo-bordeles', 'jabon-potasico'] }
    });
  });

  it('translates the other keys as the generic translation does', () => {
    const others: AnomalyFilter = {
      category: { in: ['disease', 'pest'] },
      status: { eq: AnomalyStatus.ACTIVE }
    };

    expect(
      toAnomalyMongoFilter({ ...others, remedy: { eq: 'caldo-bordeles' } })
    ).toStrictEqual({
      ...MongoQueryTranslator.toMongo({ ...others }),
      'remedies.input': 'caldo-bordeles'
    });
  });

  it('leaves a filter without remedy as the generic translation does', () => {
    const filter: AnomalyFilter = {
      slug: { eq: 'mildiu' },
      category: { eq: 'disease' }
    };

    expect(toAnomalyMongoFilter(filter)).toStrictEqual(
      MongoQueryTranslator.toMongo({ ...filter })
    );
  });

  it('gives an empty filter when there is none', () => {
    expect(toAnomalyMongoFilter()).toStrictEqual({});
  });
});
