import { germinationRatioOf } from '../../../../../../src/Contexts/Agro/SeedLots/domain/germination/index.js';
import { SownSeedFactory } from '../mothers/SownSeedFactory.js';

const WITHOUT_HOLES = { withHoles: false };
const WITH_HOLES = { withHoles: true };

const HOLE_1 = '1c2d3e4f-0000-4000-8000-000000000001';
const HOLE_2 = '1c2d3e4f-0000-4000-8000-000000000002';

describe('germinationRatioOf', () => {
  it('counts a twelve-seed tray with eight sprouted, two duds and two still waiting', () => {
    const seeds = [
      ...SownSeedFactory.many(8, () => SownSeedFactory.germinated()),
      ...SownSeedFactory.many(2, () =>
        SownSeedFactory.removedAs('not_germinated')
      ),
      ...SownSeedFactory.many(2, () => SownSeedFactory.pending())
    ];

    const ratio = germinationRatioOf(seeds, WITHOUT_HOLES);

    expect(ratio).toMatchObject({
      sown: 12,
      germinated: 8,
      notGerminated: 2,
      pending: 2,
      percentage: 80
    });
    expect(ratio.batches).toHaveLength(1);
  });

  it('counts a thinned seedling as germinated once, with or without a day', () => {
    const ratio = germinationRatioOf(
      [
        SownSeedFactory.removedAs('thinned'),
        SownSeedFactory.removedAs('thinned', { germinatedAt: '2026-03-09' })
      ],
      WITHOUT_HOLES
    );

    expect(ratio).toMatchObject({ sown: 2, germinated: 2, percentage: 100 });
  });

  it('counts a growing seed without a day and a dead one as sown only', () => {
    const ratio = germinationRatioOf(
      [
        SownSeedFactory.create({ seeded: false }),
        SownSeedFactory.removedAs('dead')
      ],
      WITHOUT_HOLES
    );

    expect(ratio).toEqual({
      sown: 2,
      germinated: 0,
      notGerminated: 0,
      pending: 0,
      batches: [expect.objectContaining({ sown: 2, germinated: 0 }) as unknown]
    });
  });

  it('keeps a sprouted seed germinated after it is handed over', () => {
    const sprouted = SownSeedFactory.germinated();
    const dud = SownSeedFactory.removedAs('not_germinated');

    expect(
      germinationRatioOf(
        [{ ...sprouted, removed: true, endReason: 'handed_over' }, dud],
        WITHOUT_HOLES
      )
    ).toEqual(germinationRatioOf([sprouted, dud], WITHOUT_HOLES));
  });

  it('counts a seed handed over before it sprouted as sown only', () => {
    const ratio = germinationRatioOf(
      [
        SownSeedFactory.germinated(),
        SownSeedFactory.removedAs('handed_over'),
        SownSeedFactory.removedAs('handed_over', { seeded: false })
      ],
      WITHOUT_HOLES
    );

    expect(ratio).toMatchObject({
      sown: 3,
      germinated: 1,
      notGerminated: 0,
      pending: 0,
      percentage: 100
    });
  });

  it('leaves the percentage out while no seed has an outcome', () => {
    const ratio = germinationRatioOf(
      [SownSeedFactory.pending()],
      WITHOUT_HOLES
    );

    expect(ratio).not.toHaveProperty('percentage');
    expect(ratio.batches[0]).not.toHaveProperty('percentage');
  });

  it('rounds the percentage to one decimal', () => {
    const ratio = germinationRatioOf(
      [
        SownSeedFactory.germinated(),
        SownSeedFactory.germinated(),
        SownSeedFactory.removedAs('not_germinated')
      ],
      WITHOUT_HOLES
    );

    expect(ratio.percentage).toBe(66.7);
  });

  it('splits batches by sowing day and bed, latest day first then by bed', () => {
    const bedA = '00000000-0000-4000-8000-00000000000a';
    const bedB = '00000000-0000-4000-8000-00000000000b';
    const ratio = germinationRatioOf(
      [
        SownSeedFactory.germinated({ sowingBedId: bedB, sownAt: '2026-03-01' }),
        SownSeedFactory.germinated({ sowingBedId: bedA, sownAt: '2026-03-01' }),
        SownSeedFactory.germinated({ sowingBedId: bedB, sownAt: '2026-04-01' })
      ],
      WITHOUT_HOLES
    );

    expect(
      ratio.batches.map(({ bedId, sownAt, sown }) => ({ bedId, sownAt, sown }))
    ).toEqual([
      { bedId: bedB, sownAt: '2026-04-01', sown: 1 },
      { bedId: bedA, sownAt: '2026-03-01', sown: 1 },
      { bedId: bedB, sownAt: '2026-03-01', sown: 1 }
    ]);
  });

  it('breaks a batch down by hole, sorted, and counts seeds without a hole apart', () => {
    const ratio = germinationRatioOf(
      [
        SownSeedFactory.germinated({ holeId: HOLE_2 }),
        SownSeedFactory.removedAs('not_germinated', { holeId: HOLE_2 }),
        SownSeedFactory.germinated({ holeId: HOLE_1 }),
        SownSeedFactory.germinated()
      ],
      WITH_HOLES
    );

    expect(ratio.batches[0]?.holes).toEqual([
      { holeId: HOLE_1, sown: 1, germinated: 1 },
      { holeId: HOLE_2, sown: 2, germinated: 1 }
    ]);
    expect(ratio.batches[0]?.withoutHole).toEqual({ sown: 1, germinated: 1 });
  });

  it('adds no seeds without a hole when every seed has one', () => {
    const ratio = germinationRatioOf(
      [SownSeedFactory.germinated({ holeId: HOLE_1 })],
      WITH_HOLES
    );

    expect(ratio.batches[0]).not.toHaveProperty('withoutHole');
  });

  it('adds no breakdown when holes were not asked for', () => {
    const ratio = germinationRatioOf(
      [SownSeedFactory.germinated({ holeId: HOLE_1 })],
      WITHOUT_HOLES
    );

    expect(ratio.batches[0]).not.toHaveProperty('holes');
    expect(ratio.batches[0]).not.toHaveProperty('withoutHole');
  });

  it('reports a lot with no sown seed as sown zero with no batch', () => {
    expect(germinationRatioOf([], WITHOUT_HOLES)).toEqual({
      sown: 0,
      germinated: 0,
      notGerminated: 0,
      pending: 0,
      batches: []
    });
  });
});
