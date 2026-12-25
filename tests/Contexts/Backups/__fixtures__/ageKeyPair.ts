import { generateHybridIdentity, identityToRecipient } from 'age-encryption';

export type AgeKeyPair = { identity: string; recipient: string };

export const ageKeyPair = async (): Promise<AgeKeyPair> => {
  const identity = await generateHybridIdentity();

  return { identity, recipient: await identityToRecipient(identity) };
};
