import type { AnomalyRemedyPrimitives } from '../../entities/types/AnomalyRemedyPrimitives.js';
import type { OutlookRemedyItem } from './types/index.js';

type RemedyLinkHolder = {
  readonly remedies?: readonly AnomalyRemedyPrimitives[];
};

const isPreventive = ({ purposes }: OutlookRemedyItem): boolean =>
  purposes.includes('preventive');

export const outlookRemediesOf = (
  links: readonly AnomalyRemedyPrimitives[] | undefined,
  namesBySlug: ReadonlyMap<string, string>
): OutlookRemedyItem[] => {
  const named = (links ?? []).flatMap((link): OutlookRemedyItem[] => {
    const name = namesBySlug.get(link.input);

    return name === undefined
      ? []
      : [{ slug: link.input, name, purposes: link.purposes ?? [] }];
  });

  return [
    ...named.filter(isPreventive),
    ...named.filter((remedy) => !isPreventive(remedy))
  ];
};

export const remedySlugsOf = (
  holders: readonly RemedyLinkHolder[]
): string[] => [
  ...new Set(
    holders.flatMap(({ remedies }) =>
      (remedies ?? []).map(({ input }) => input)
    )
  )
];
