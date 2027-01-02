import { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import type { UncheckedDetails } from '../../../CultivationLogs/domain/entities/types/CultivationLogDetails.js';
import type { LoggedCrop } from '../../../CultivationLogs/domain/LoggedCrop.js';
import {
  identifierAt,
  rejectField
} from '../../../CultivationLogs/domain/value-objects/fieldChecks.js';
import type { LogTargetInput } from '../../../CultivationLogs/domain/value-objects/LogTarget.js';
import type { ReportedWorkInput } from '../../../CultivationLogs/domain/value-objects/ReportedWork.js';
import { createPlantId, type PlantId } from '../../../Plants/domain/PlantId.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type {
  SpeciesHarvest,
  WorkDone
} from '../useCases/interfaces/CompleteReminderInput.js';

type HarvestedPlace = LogTargetInput & Pick<ReportedWorkInput, 'plantId'>;

const ANOMALY_FIELD = 'details.anomalySlug';

export const harvestField = (
  index: number,
  field: keyof SpeciesHarvest
): string => `harvests.${index}.${field}`;

const bedOfAll = (crops: readonly LoggedCrop[], day: CalendarDate): string => {
  const beds = new Set(crops.map((crop) => crop.bedOn(day)));
  const [bedId] = beds;

  return bedId === undefined || beds.size > 1
    ? rejectField('date', 'must be a day when the crops were in one bed')
    : bedId;
};

const placeOfCrops = (
  crops: readonly LoggedCrop[],
  day: CalendarDate
): LogTargetInput => {
  const bedId = bedOfAll(crops, day);
  const [plantInstanceId, ...others] = crops.map(({ id }) => id);

  return others.length === 0
    ? { scope: 'instance', plantInstanceId }
    : { scope: 'crops', bedId, plantInstanceIds: crops.map(({ id }) => id) };
};

const placeOf = (
  { target }: Reminder,
  crops: readonly LoggedCrop[],
  day: CalendarDate
): LogTargetInput =>
  target.scope === 'bed'
    ? { scope: 'bed', bedId: target.bedId }
    : placeOfCrops(crops, day);

const speciesMarkedIn = (harvests: readonly SpeciesHarvest[]): PlantId[] => {
  if (harvests.length === 0) {
    rejectField('harvests', 'must name at least one species');
  }

  const species = harvests.map(({ plantId }, index) =>
    identifierAt(createPlantId, plantId, harvestField(index, 'plantId'))
  );
  const repeated = species.findIndex(
    (plantId, index) => species.indexOf(plantId) !== index
  );
  if (repeated !== -1) {
    rejectField(harvestField(repeated, 'plantId'), 'is repeated');
  }

  return species;
};

const harvestedPlaces = (
  reminder: Reminder,
  species: readonly PlantId[],
  crops: readonly LoggedCrop[],
  day: CalendarDate
): HarvestedPlace[] => {
  if (reminder.target.scope === 'bed') {
    const { bedId } = reminder.target;

    return species.map((plantId) => ({ scope: 'bed', bedId, plantId }));
  }

  const cropsBySpecies = species.map((plantId, index) => {
    const ofSpecies = crops.filter((crop) => crop.plantId === plantId);

    return ofSpecies.length === 0
      ? rejectField(
          harvestField(index, 'plantId'),
          'must be a species of the reminder'
        )
      : ofSpecies;
  });

  return cropsBySpecies.map((ofSpecies) => placeOfCrops(ofSpecies, day));
};

const withPlannedAnomaly = (
  { anomalySlug }: Reminder,
  details: UncheckedDetails | undefined
): UncheckedDetails | undefined => {
  if (anomalySlug === undefined) return details;

  const given = details?.anomalySlug;
  if (given !== undefined && given !== anomalySlug) {
    rejectField(ANOMALY_FIELD, 'must be the anomaly of the reminder');
  }

  return { ...details, anomalySlug };
};

/**
 * One reported work per log entry. Those of a harvest keep the order of its
 * species, so the index of a work is that of its species in the request.
 */
export const workOfReminder = (
  reminder: Reminder,
  done: WorkDone,
  crops: readonly LoggedCrop[]
): ReportedWorkInput[] => {
  const { type, date, notes } = done;
  const day = CalendarDate.parse(date, 'date');
  const shared = { type, date, ...(notes !== undefined && { notes }) };

  if (done.type === 'harvest') {
    const { harvests } = done;
    const places = harvestedPlaces(
      reminder,
      speciesMarkedIn(harvests),
      crops,
      day
    );

    return places.map((place, index) => {
      const yieldGrams = harvests[index]?.yieldGrams;

      return {
        ...place,
        ...shared,
        ...(yieldGrams !== undefined && { details: { yieldGrams } })
      };
    });
  }

  const details = withPlannedAnomaly(reminder, done.details);

  return [
    {
      ...placeOf(reminder, crops, day),
      ...shared,
      ...(details !== undefined && { details })
    }
  ];
};
