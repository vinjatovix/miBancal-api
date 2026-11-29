export const installCrashGuards = (): void => {
  process.on('uncaughtException', (err: Error) => {
    console.error(`Uncaught Exception: ${err.message}, ${err.stack}`);
    process.exit(1);
  });

  process.on('unhandledRejection', (reason: unknown) => {
    if (reason instanceof Error) {
      console.error(
        `Unhandled Rejection: ${reason.name} - ${reason.message}, ${reason.stack}`
      );
    } else {
      console.error(`Unhandled Rejection: ${JSON.stringify(reason)}`);
    }
    process.exit(1);
  });
};
