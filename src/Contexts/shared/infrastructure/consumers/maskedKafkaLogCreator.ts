import { type logCreator, type LogEntry, logLevel } from 'kafkajs';

import { maskRecord } from '../../plugins/masking/maskValue.js';

const writerFor = (level: logLevel): ((line: string) => void) => {
  if (level === logLevel.ERROR) return console.error;
  if (level === logLevel.WARN) return console.warn;
  return console.info;
};

const writeEntry = ({ namespace, level, label, log }: LogEntry): void => {
  const fields = maskRecord(log);
  const prefix = namespace ? `[${namespace}] ` : '';

  writerFor(level)(
    JSON.stringify({
      ...fields,
      message: `${prefix}${String(fields.message)}`,
      level: label.toLowerCase(),
      logger: 'kafkajs'
    })
  );
};

export const maskedKafkaLogCreator: logCreator = () => writeEntry;
