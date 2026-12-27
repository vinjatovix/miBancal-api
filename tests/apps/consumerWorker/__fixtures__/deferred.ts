export type Deferred = {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
};

export const deferred = (): Deferred => {
  let settle: Omit<Deferred, 'promise'> | undefined;
  const promise = new Promise<void>((resolve, reject) => {
    settle = { resolve, reject };
  });

  return {
    promise,
    resolve: () => settle?.resolve(),
    reject: (error) => settle?.reject(error)
  };
};
