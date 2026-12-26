import {
  type CollectionSummary,
  CopyManifest,
  type CopyManifestPrimitives,
  IncompleteCopyException,
  InvalidManifestException
} from '../../../../src/Contexts/Backups/domain/index.js';
import { throughJson } from '../../../shared/utils/throughJson.js';
import {
  collectionSummary,
  manifestPrimitives
} from '../__fixtures__/copies.js';

const users = collectionSummary({ name: 'users', documents: 2 });
const beds = collectionSummary({ name: 'beds', documents: 3 });

const manifestOf = (...collections: CollectionSummary[]): CopyManifest =>
  CopyManifest.fromPrimitives(manifestPrimitives({ collections }));

describe('CopyManifest', () => {
  it('keeps its content when it is written and read', () => {
    const primitives = manifestPrimitives({ collections: [users, beds] });

    expect(
      CopyManifest.fromPrimitives(
        throughJson(CopyManifest.fromPrimitives(primitives).toPrimitives())
      ).toPrimitives()
    ).toEqual(primitives);
  });

  it('gives the totals of its collections', () => {
    expect(manifestOf(users, beds).totalDocuments).toBe(5);
  });

  it('writes the current format version when it is created', () => {
    const {
      formatVersion: _version,
      createdAt,
      ...rest
    } = manifestPrimitives();

    expect(
      CopyManifest.create({
        ...rest,
        createdAt: new Date(createdAt)
      }).toPrimitives()
    ).toEqual(manifestPrimitives());
  });

  it.each<[string, unknown]>([
    ['nothing', undefined],
    ['a text', 'manifest'],
    ['another format version', { ...manifestPrimitives(), formatVersion: 2 }],
    ['no creation date', { ...manifestPrimitives(), createdAt: 'yesterday' }],
    ['no database', { ...manifestPrimitives(), database: '' }],
    ['no server version', { ...manifestPrimitives(), serverVersion: 8 }],
    ['no list of collections', { ...manifestPrimitives(), collections: {} }],
    ['a collection that is not one', withCollection(null)],
    ['a negative count', withCollection({ ...users, documents: -1 })],
    ['a fractional index count', withCollection({ ...users, indexes: 1.5 })],
    ['a hash that is not one', withCollection({ ...users, sha256: 'abc' })]
  ])('refuses %s', (_case, content) => {
    expect(() => CopyManifest.fromPrimitives(content)).toThrow(
      InvalidManifestException
    );
  });

  it('refuses two collections with the same name', () => {
    expect(() => manifestOf(users, users)).toThrow(InvalidManifestException);
  });

  it('accepts the collections that it lists, in any order', () => {
    expect(() =>
      manifestOf(users, beds).assertComplete([beds, users])
    ).not.toThrow();
  });

  it.each<[string, CollectionSummary[]]>([
    ['is missing', [users]],
    ['is not listed', [users, beds, collectionSummary({ name: 'extra' })]],
    ['has another hash', [users, { ...beds, sha256: 'f'.repeat(64) }]],
    ['has another count', [users, { ...beds, documents: 2 }]],
    ['has another number of indexes', [users, { ...beds, indexes: 9 }]]
  ])('fails when a collection %s', (_case, found) => {
    expect(() => manifestOf(users, beds).assertComplete(found)).toThrow(
      IncompleteCopyException
    );
  });
});

function withCollection(
  collection: unknown
): Omit<CopyManifestPrimitives, 'collections'> & { collections: unknown[] } {
  return { ...manifestPrimitives(), collections: [collection] };
}
