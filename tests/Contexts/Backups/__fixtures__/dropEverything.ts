import type { Db } from 'mongodb';

/** Leaves the database without collections. The test user cannot drop it. */
export const dropEverything = async (db: Db): Promise<void> => {
  const collections = await db.listCollections().toArray();
  const views = collections.filter(({ type }) => type === 'view');
  const others = collections.filter(
    ({ name, type }) => type !== 'view' && !name.startsWith('system.')
  );
  for (const { name } of [...views, ...others]) {
    await db.dropCollection(name);
  }
};
