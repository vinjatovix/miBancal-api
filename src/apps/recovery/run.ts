import { runRecoveryCommand } from './runRecoveryCommand.js';
import { createTerminal } from './terminal.js';

process.exitCode = await runRecoveryCommand(process.argv.slice(2), {
  terminal: createTerminal({ input: process.stdin, output: process.stdout })
});
