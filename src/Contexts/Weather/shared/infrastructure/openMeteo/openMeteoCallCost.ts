const DAYS_PER_CALL = 14;
const VARIABLES_PER_CALL = 10;

export type OpenMeteoRequestSize = {
  days: number;
  variables: number;
};

export const openMeteoCallCost = ({
  days,
  variables
}: OpenMeteoRequestSize): number =>
  Math.max(1, days / DAYS_PER_CALL) *
  Math.max(1, variables / VARIABLES_PER_CALL);
