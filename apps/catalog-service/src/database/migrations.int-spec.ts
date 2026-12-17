import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../testing/test-app.js';

describe('migrations du catalogue', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.close();
  });

  const tables = async () => {
    const rows: { table_name: string }[] = await testApp.dataSource.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> 'migrations' ORDER BY table_name`,
    );
    return rows.map((row) => row.table_name);
  };

  it('sont appliquées au démarrage et ne laissent aucun écart avec les entités', async () => {
    expect(await tables()).toEqual(['article', 'article_photo', 'category', 'outbox_event', 'price_history', 'shop']);
    // Requêtes que `synchronize` exécuterait : aucune, le schéma des migrations correspond aux entités.
    const pending = await testApp.dataSource.driver.createSchemaBuilder().log();
    expect(pending.upQueries.map((query) => query.query)).toEqual([]);
  });

  it('sont réversibles', async () => {
    await testApp.dataSource.undoLastMigration();
    await testApp.dataSource.undoLastMigration();
    expect(await tables()).toEqual([]);
    await testApp.dataSource.runMigrations();
    expect(await tables()).toHaveLength(6);
  });
});
