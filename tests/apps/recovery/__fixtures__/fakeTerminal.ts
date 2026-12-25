import type { Terminal } from '../../../../src/apps/recovery/terminal.js';

export type FakeTerminal = Terminal & {
  printed: string[];
  questions: string[];
  text: () => string;
};

/** Answers each question in turn, and then as if the input had ended. */
export const fakeTerminal = (
  answers: readonly string[] = [],
  isInteractive = true
): FakeTerminal => {
  const pending = [...answers];
  const printed: string[] = [];
  const questions: string[] = [];

  return {
    isInteractive,
    printed,
    questions,
    text: () => printed.join('\n'),
    print: (line) => {
      printed.push(line);
    },
    ask: (question) => {
      questions.push(question);
      return Promise.resolve(pending.shift());
    }
  };
};
