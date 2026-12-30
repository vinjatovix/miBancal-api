export type CopyBedRequestedCopy = {
  id: string;
  position: {
    x: number;
    y: number;
  };
};

export type CopyBedInput = {
  bedId: string;
  includeCrops: boolean;
  /** Confirms the copies whose original is confirmed, on the day of the copy. */
  sownHere?: boolean | undefined;
  copies: CopyBedRequestedCopy[];
};
