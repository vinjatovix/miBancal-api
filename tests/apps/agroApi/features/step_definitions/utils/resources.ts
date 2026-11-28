export type Resource = 'anomaly' | 'bed' | 'plant' | 'family';

/** Raw collection and World id field behind each `{resource}` step parameter. */
export const RESOURCES: Readonly<
  Record<
    Resource,
    {
      collection: string;
      idKey: 'anomalyId' | 'bedId' | 'plantId' | 'familyId';
    }
  >
> = {
  anomaly: { collection: 'anomalies', idKey: 'anomalyId' },
  bed: { collection: 'beds', idKey: 'bedId' },
  plant: { collection: 'plants', idKey: 'plantId' },
  family: { collection: 'families', idKey: 'familyId' }
};
