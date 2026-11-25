export type MongoClimatologyDayDocument = {
  month: number;
  day: number;
  min: number;
  max: number;
};

export type MongoClimatologyDocument = {
  _id: string;
  period: { from: string; to: string };
  computedAt: Date;
  days: MongoClimatologyDayDocument[];
};
