import * as SQLite from 'expo-sqlite';
import { BreakdownReport, Machine, ServiceRecord, SyncQueueItem } from '../types/models';
import { api, ApiError } from './api';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('workshopcare.db');
  }
  return dbPromise;
}

export async function initOfflineDb(): Promise<void> {
  const db = await getDb();
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS cached_machines (
      id TEXT PRIMARY KEY NOT NULL,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cached_services (
      id TEXT PRIMARY KEY NOT NULL,
      machine_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cached_breakdowns (
      id TEXT PRIMARY KEY NOT NULL,
      machine_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY NOT NULL,
      entity_type TEXT NOT NULL,
      action TEXT NOT NULL,
      payload TEXT NOT NULL,
      client_id TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL
    );
  `);
}

export async function cacheMachines(machines: Machine[]): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execAsync('DELETE FROM cached_machines;');
  for (const m of machines) {
    await db.runAsync(
      'INSERT OR REPLACE INTO cached_machines (id, payload, updated_at) VALUES (?, ?, ?);',
      [m.id, JSON.stringify(m), now]
    );
  }
}

export async function getCachedMachines(): Promise<Machine[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ payload: string }>('SELECT payload FROM cached_machines;');
  return rows.map((r) => JSON.parse(r.payload) as Machine);
}

export async function cacheServices(records: ServiceRecord[]): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  for (const r of records) {
    await db.runAsync(
      'INSERT OR REPLACE INTO cached_services (id, machine_id, payload, updated_at) VALUES (?, ?, ?, ?);',
      [r.id, r.machine_id, JSON.stringify(r), now]
    );
  }
}

export async function getCachedServices(): Promise<ServiceRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ payload: string }>('SELECT payload FROM cached_services;');
  return rows.map((r) => JSON.parse(r.payload) as ServiceRecord);
}

export async function cacheBreakdowns(items: BreakdownReport[]): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  for (const b of items) {
    await db.runAsync(
      'INSERT OR REPLACE INTO cached_breakdowns (id, machine_id, payload, updated_at) VALUES (?, ?, ?, ?);',
      [b.id, b.machine_id, JSON.stringify(b), now]
    );
  }
}

export async function getCachedBreakdowns(): Promise<BreakdownReport[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ payload: string }>('SELECT payload FROM cached_breakdowns;');
  return rows.map((r) => JSON.parse(r.payload) as BreakdownReport);
}

export async function enqueueOfflineAction(
  entityType: SyncQueueItem['entity_type'],
  action: SyncQueueItem['action'],
  payload: Record<string, unknown>,
  clientId: string
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT OR IGNORE INTO sync_queue (id, entity_type, action, payload, client_id, status, attempts, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', 0, ?);`,
    [clientId, entityType, action, JSON.stringify({ ...payload, client_id: clientId }), clientId, now]
  );
}

export async function getPendingSyncCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM sync_queue WHERE status = 'pending';"
  );
  return row?.cnt ?? 0;
}

export async function syncPendingQueue(
  token: string
): Promise<{ synced: number; conflicts: number; failed: number }> {
  const db = await getDb();
  const items = await db.getAllAsync<SyncQueueItem>(
    "SELECT * FROM sync_queue WHERE status = 'pending' ORDER BY created_at ASC;"
  );

  let synced = 0;
  let conflicts = 0;
  let failed = 0;

  for (const item of items) {
    const body = JSON.parse(item.payload) as Record<string, unknown>;
    try {
      if (item.entity_type === 'machine' && item.action === 'create') {
        await api.createMachine(token, body);
      } else if (item.entity_type === 'machine' && item.action === 'update' && typeof body.id === 'string') {
        await api.updateMachine(token, body.id, body);
      } else if (item.entity_type === 'service' && item.action === 'create') {
        await api.createService(token, body);
      } else if (item.entity_type === 'breakdown' && item.action === 'create') {
        await api.createBreakdown(token, body);
      } else if (item.entity_type === 'breakdown' && item.action === 'update' && typeof body.id === 'string') {
        await api.updateBreakdown(token, body.id, body);
      }
      await db.runAsync("UPDATE sync_queue SET status = 'synced', attempts = attempts + 1 WHERE id = ?;", [
        item.id,
      ]);
      synced += 1;
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        await db.runAsync(
          "UPDATE sync_queue SET status = 'conflict', attempts = attempts + 1, last_error = ? WHERE id = ?;",
          [err.message, item.id]
        );
        conflicts += 1;
      } else {
        const msg = err instanceof Error ? err.message : 'Sync failed';
        await db.runAsync(
          'UPDATE sync_queue SET attempts = attempts + 1, last_error = ? WHERE id = ?;',
          [msg, item.id]
        );
        failed += 1;
      }
    }
  }
  return { synced, conflicts, failed };
}
