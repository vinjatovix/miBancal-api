import {
  CalendarDate,
  Coordinates
} from '../../../../../shared/domain/value-objects/index.js';
import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { DomainEvent } from '../../../../shared/domain/events/index.js';
import type { WriteOutcome } from '../../../../shared/domain/repositories/WriteOutcome.js';
import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { PlantRepository } from '../../../Plants/domain/repositories/interfaces/PlantRepository.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import type {
  CropSite,
  PlantInstancePrimitives
} from '../../domain/entities/types/index.js';
import {
  createPlantInstanceId,
  type PlantInstanceId
} from '../../domain/PlantInstanceId.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import { placementRuleFor } from '../../domain/services/CropPlacementRule.js';
import type {
  BatchSpatialItem,
  CropSpatialService
} from '../../domain/services/CropSpatialService.js';
import { assertBatchVersions } from './assertBatchVersions.js';
import { loadOwnedBatchCrops } from './loadOwnedBatchCrops.js';
import { loadPlacedNeighbors } from './loadPlacedNeighbors.js';

export type TransplantPlantInstanceItemInput = {
  id: string;
  version: number;
  bedId: string;
  position?: { x: number; y: number } | undefined;
};

export type TransplantPlantInstancesInput = {
  transplantedAt: string;
  items: TransplantPlantInstanceItemInput[];
};

export type TransplantPlantInstancesDependencies = {
  bedRepository: BedRepository;
  plantRepository: PlantRepository;
  plantInstanceRepository: PlantInstanceRepository;
  cropSpatialService: CropSpatialService;
  unitOfWork: UnitOfWork;
  eventBus: EventBus;
};

type RequestedMove = {
  index: number;
  item: TransplantPlantInstanceItemInput;
  crop: PlantInstance;
};

type PlannedMove = RequestedMove & {
  current: PlantInstancePrimitives;
  target: Bed;
};

const siteOf = (bed: Bed): CropSite => ({
  bedId: bed.id,
  ...(bed.locationId !== null && { locationId: bed.locationId }),
  ...(bed.bedType !== undefined && { bedType: bed.bedType })
});

const positionOf = (
  item: TransplantPlantInstanceItemInput
): Coordinates | undefined =>
  item.position && new Coordinates(item.position.x, item.position.y);

type TargetGroup = { target: Bed; moves: PlannedMove[] };

const groupByTarget = (moves: PlannedMove[]): TargetGroup[] => {
  const groups = new Map<string, TargetGroup>();
  for (const move of moves) {
    const group = groups.get(move.target.id) ?? {
      target: move.target,
      moves: []
    };
    group.moves.push(move);
    groups.set(move.target.id, group);
  }

  return [...groups.values()];
};

export class TransplantPlantInstances {
  private readonly bedRepository: BedRepository;
  private readonly plantRepository: PlantRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly cropSpatialService: CropSpatialService;
  private readonly unitOfWork: UnitOfWork;
  private readonly eventBus: EventBus;

  constructor({
    bedRepository,
    plantRepository,
    plantInstanceRepository,
    cropSpatialService,
    unitOfWork,
    eventBus
  }: TransplantPlantInstancesDependencies) {
    this.bedRepository = bedRepository;
    this.plantRepository = plantRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.cropSpatialService = cropSpatialService;
    this.unitOfWork = unitOfWork;
    this.eventBus = eventBus;
  }

  async execute(
    input: TransplantPlantInstancesInput,
    user: UserSessionInfo
  ): Promise<PlantInstance[]> {
    const on = CalendarDate.parse(input.transplantedAt, 'transplantedAt');
    const { cropsMap } = await loadOwnedBatchCrops({
      items: input.items,
      userId: user.id,
      plantInstanceRepository: this.plantInstanceRepository
    });
    const requested = this.requestedMoves(input.items, cropsMap);
    const beds = await this.loadBeds(requested, user.id);
    assertBatchVersions(input.items, cropsMap);

    const planned = this.moveCrops(requested, beds, on, user.username);
    await this.checkTargetBeds(planned, user.id);

    // Pulled before `run` because the unit of work may retry its callback.
    const events = planned.flatMap(({ crop }) => crop.pullDomainEvents());
    const outcomes = await this.commit(planned, [...beds.values()], events);

    planned.forEach(({ crop }, index) => {
      crop.syncVersion(outcomes[index] ?? 'written');
    });

    return planned.map(({ crop }) => crop);
  }

  private requestedMoves(
    items: TransplantPlantInstanceItemInput[],
    cropsMap: ReadonlyMap<PlantInstanceId, PlantInstance>
  ): RequestedMove[] {
    return items.map((item, index) => ({
      index,
      item,
      crop: ensureFound(
        cropsMap.get(createPlantInstanceId(item.id)) ?? null,
        'PlantInstance',
        item.id
      )
    }));
  }

  private async loadBeds(
    moves: RequestedMove[],
    userId: string
  ): Promise<Map<string, Bed>> {
    const bedIds = [
      ...new Set(moves.flatMap(({ crop, item }) => [crop.bedId, item.bedId]))
    ];
    const found = await this.bedRepository.findOwnedActiveByIds(bedIds, userId);
    const beds = new Map<string, Bed>(found.map((bed) => [bed.id, bed]));

    for (const bedId of bedIds) {
      ensureFound(beds.get(bedId) ?? null, 'Bed', bedId);
    }

    return beds;
  }

  private moveCrops(
    moves: RequestedMove[],
    beds: ReadonlyMap<string, Bed>,
    on: CalendarDate,
    actingUser: string
  ): PlannedMove[] {
    const at = new Date();

    return moves.map((move) => {
      const origin = this.bedFrom(beds, move.crop.bedId);
      const target = this.bedFrom(beds, move.item.bedId);
      const current = move.crop.toPrimitives();

      move.crop.transplantTo(
        {
          from: siteOf(origin),
          to: siteOf(target),
          position: positionOf(move.item),
          on
        },
        actingUser,
        at
      );

      return { ...move, current, target };
    });
  }

  private async checkTargetBeds(
    moves: PlannedMove[],
    userId: string
  ): Promise<void> {
    const positioned = groupByTarget(moves).filter((group) =>
      group.moves.some(({ item }) => item.position !== undefined)
    );
    if (positioned.length === 0) return;

    const vitalRadii = await this.vitalRadiiOf(
      positioned.flatMap((group) => group.moves)
    );
    const excludeCropIds = new Set(moves.map(({ crop }) => crop.id));
    const neighbours = await Promise.all(
      positioned.map(({ target }) =>
        loadPlacedNeighbors(
          this.plantInstanceRepository,
          this.plantRepository,
          {
            bedId: target.id,
            userId
          }
        )
      )
    );

    positioned.forEach(({ target, moves: group }, groupIndex) => {
      this.cropSpatialService.validateBatchMovement({
        bed: { width: target.width.value, height: target.height.value },
        items: group.map((move) => this.spatialItemOf(move, vitalRadii)),
        existingCrops: neighbours[groupIndex] ?? [],
        excludeCropIds,
        rule: placementRuleFor(target.bedType)
      });
    });
  }

  private async vitalRadiiOf(
    moves: PlannedMove[]
  ): Promise<Map<string, number>> {
    const plantIds = [...new Set(moves.map(({ crop }) => crop.plantId))];
    const plants = await this.plantRepository.findByIds(plantIds);

    return new Map(
      plants.map((plant) => [plant.id, plant.traits.spacingCm.min / 2])
    );
  }

  private spatialItemOf(
    { index, item, crop }: PlannedMove,
    vitalRadii: ReadonlyMap<string, number>
  ): BatchSpatialItem {
    return {
      itemIndex: index,
      id: crop.id,
      position: item.position,
      vitalRadiusCm: vitalRadii.get(crop.plantId) ?? 0
    };
  }

  private async commit(
    moves: PlannedMove[],
    touchedBeds: Bed[],
    events: DomainEvent[]
  ): Promise<WriteOutcome[]> {
    return this.unitOfWork.run(async () => {
      const outcomes: WriteOutcome[] = [];
      // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      for (const bed of touchedBeds) {
        await this.bedRepository.conditionalIncrementVersion(
          bed.id,
          bed.version
        );
      }
      for (const { current, crop } of moves) {
        outcomes.push(
          await this.plantInstanceRepository.updateWithDiff(
            current,
            crop.toPrimitives()
          )
        );
      }
      await this.eventBus.publish(events);

      return outcomes;
    });
  }

  private bedFrom(beds: ReadonlyMap<string, Bed>, bedId: string): Bed {
    return ensureFound(beds.get(bedId) ?? null, 'Bed', bedId);
  }
}
