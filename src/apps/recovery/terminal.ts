import { createInterface } from 'node:readline/promises';

export type Terminal = {
  /** False when nobody can answer, for example in a script. */
  isInteractive: boolean;
  print: (line: string) => void;
  /** Without an answer when the input ends. */
  ask: (question: string) => Promise<string | undefined>;
};

type Streams = {
  input: NodeJS.ReadableStream & { isTTY?: boolean };
  output: NodeJS.WritableStream;
};

export const createTerminal = ({ input, output }: Streams): Terminal => ({
  isInteractive: input.isTTY === true,
  print: (line) => {
    output.write(`${line}\n`);
  },
  ask: async (question) => {
    const reader = createInterface({ input, output });
    const ended = new Promise<undefined>((resolve) => {
      reader.once('close', () => resolve(undefined));
    });
    try {
      return await Promise.race([reader.question(question), ended]);
    } finally {
      reader.close();
    }
  }
});
