import { BED_NAME_MAX_LENGTH } from '../BedName.js';

const collator = new Intl.Collator('es', { sensitivity: 'base' });

function areNamesEqual(first: string, second: string): boolean {
  return collator.compare(first.trim(), second.trim()) === 0;
}

function isNameOccupied(
  candidate: string,
  takenNames: readonly string[],
  chosenNames: readonly string[]
): boolean {
  return (
    takenNames.some((name) => areNamesEqual(candidate, name)) ||
    chosenNames.some((name) => areNamesEqual(candidate, name))
  );
}

function truncateBase(baseName: string, maxLength: number): string {
  if (baseName.length <= maxLength) {
    return baseName;
  }

  return baseName
    .slice(0, maxLength)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd();
}

function buildCandidate(baseName: string, copyNumber: number): string {
  const suffix = ` ${copyNumber}`;
  const maxBaseLength = BED_NAME_MAX_LENGTH - suffix.length;
  const effectiveBase = truncateBase(baseName, maxBaseLength);

  return `${effectiveBase}${suffix}`;
}

export function bedCopyNames(
  baseName: string,
  takenNames: readonly string[],
  count: number
): string[] {
  const trimmedBase = baseName.trim();
  const chosenNames: string[] = [];
  let copyNumber = 2;

  while (chosenNames.length < count) {
    const candidate = buildCandidate(trimmedBase, copyNumber);

    if (!isNameOccupied(candidate, takenNames, chosenNames)) {
      chosenNames.push(candidate);
    }

    copyNumber += 1;
  }

  return chosenNames;
}
