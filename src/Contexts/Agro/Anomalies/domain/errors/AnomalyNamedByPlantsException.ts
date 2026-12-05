import { DomainConflictException } from '../../../../shared/domain/errors/index.js';

const plantsLabel = (plantCount: number): string =>
  plantCount === 1 ? '1 active plant' : `${plantCount} active plants`;

export class AnomalyNamedByPlantsException extends DomainConflictException {
  readonly slug: string;
  readonly plantCount: number;

  constructor(slug: string, plantCount: number) {
    super(
      `Anomaly "${slug}" is named by ${plantsLabel(plantCount)}; list them with GET /api/v1/plants?filter[anomaly][eq]=${slug}, remove or repoint the link, then retry`
    );
    this.slug = slug;
    this.plantCount = plantCount;
  }
}
