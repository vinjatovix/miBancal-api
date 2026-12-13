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
  copies: CopyBedRequestedCopy[];
};
