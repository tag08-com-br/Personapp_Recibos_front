import { describe, expect, it } from 'vitest';
import { createInitialDemoState, DEMO_STORAGE_KEY } from '../seed';
import {
  CURRENT_STORAGE_SCHEMA_VERSION,
  DEMO_STORAGE_BACKUP_KEY,
  loadVersionedDemoState,
  resetVersionedDemoState,
  saveVersionedDemoState,
  type PersistedDemoEnvelope,
  type StorageLike,
} from '../storage';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  dump: () => Record<string, string>;
} {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
    dump() {
      return Object.fromEntries(store.entries());
    },
  };
}

describe('RSK-01 — Versionamento e migração controlada do armazenamento local', () => {
  it('carrega estado inicial limpo quando o armazenamento está vazio', () => {
    const storage = createMemoryStorage();
    const result = loadVersionedDemoState(storage);
    expect(result.status).toBe('empty');
    expect(result.canPersist).toBe(true);
    expect(result.state.conta.id).toBe('conta_demo_01');
  });

  it('salva e carrega estado na versão atual (schemaVersion 2) sem perda de dados', () => {
    const storage = createMemoryStorage();
    const initial = createInitialDemoState();
    initial.conta.nome = 'Consultório Personalizado';

    const saved = saveVersionedDemoState(initial, storage);
    expect(saved).toBe(true);

    const loaded = loadVersionedDemoState(storage);
    expect(loaded.status).toBe('loaded');
    expect(loaded.canPersist).toBe(true);
    expect(loaded.schemaVersion).toBe(CURRENT_STORAGE_SCHEMA_VERSION);
    expect(loaded.state.conta.nome).toBe('Consultório Personalizado');
  });

  it('migra estado legado sem versão para v2 preservando backup recuperável antes da gravação', () => {
    const legacy = createInitialDemoState();
    legacy.conta.nome = 'Consultório Legado V1';
    const rawLegacy = JSON.stringify(legacy);

    const storage = createMemoryStorage({
      [DEMO_STORAGE_KEY]: rawLegacy,
    });

    const result = loadVersionedDemoState(storage, {
      nowIso: '2026-12-10T12:00:00Z',
    });

    expect(result.status).toBe('migrated');
    expect(result.canPersist).toBe(true);
    expect(result.schemaVersion).toBe(CURRENT_STORAGE_SCHEMA_VERSION);
    expect(result.backupKey).toBe(DEMO_STORAGE_BACKUP_KEY);

    // Backup recuperável deve preservar integralmente o conteúdo legado original
    expect(storage.getItem(DEMO_STORAGE_BACKUP_KEY)).toBe(rawLegacy);

    // Chave principal deve conter o envelope v2 migrado com marcador de numeração preenchido
    const persisted = JSON.parse(
      storage.getItem(DEMO_STORAGE_KEY)!
    ) as PersistedDemoEnvelope;
    expect(persisted.schemaVersion).toBe(CURRENT_STORAGE_SCHEMA_VERSION);
    expect(persisted.migratedFromVersion).toBe(1);
    expect(persisted.data.conta.nome).toBe('Consultório Legado V1');
    expect(persisted.data.conta.ultimoSequencialAuxiliarPorAno?.['2026']).toBe(42);
    expect(persisted.data.pessoas.length).toBe(legacy.pessoas.length);
  });

  it('não sobrescreve silenciosamente JSON corrompido ou estrutura inválida', () => {
    const corruptedRaw = '{json-quebrado';
    const storage1 = createMemoryStorage({
      [DEMO_STORAGE_KEY]: corruptedRaw,
    });

    const res1 = loadVersionedDemoState(storage1);
    expect(res1.status).toBe('corrupted');
    expect(res1.canPersist).toBe(false);
    // Conteúdo original deve permanecer intocado!
    expect(storage1.getItem(DEMO_STORAGE_KEY)).toBe(corruptedRaw);

    const partialRaw = JSON.stringify({ conta: { id: 'x' }, pessoas: [] });
    const storage2 = createMemoryStorage({
      [DEMO_STORAGE_KEY]: partialRaw,
    });

    const res2 = loadVersionedDemoState(storage2);
    expect(res2.status).toBe('corrupted');
    expect(res2.canPersist).toBe(false);
    expect(storage2.getItem(DEMO_STORAGE_KEY)).toBe(partialRaw);
  });

  it('não sobrescreve silenciosamente dados de versão futura desconhecida', () => {
    const futureRaw = JSON.stringify({
      schemaVersion: 99,
      savedAt: '2028-01-01T00:00:00Z',
      data: createInitialDemoState(),
    });
    const storage = createMemoryStorage({
      [DEMO_STORAGE_KEY]: futureRaw,
    });

    const res = loadVersionedDemoState(storage);
    expect(res.status).toBe('unknown_version');
    expect(res.canPersist).toBe(false);
    expect(res.schemaVersion).toBe(99);
    // Dados futuros preservados integralmente
    expect(storage.getItem(DEMO_STORAGE_KEY)).toBe(futureRaw);
  });

  it('resetVersionedDemoState restaura o estado sintético inicial no formato versionado atual', () => {
    const storage = createMemoryStorage({
      [DEMO_STORAGE_KEY]: '{corrompido',
    });

    const fresh = resetVersionedDemoState(storage);
    expect(fresh.conta.id).toBe('conta_demo_01');
    expect(fresh.conta.ultimoSequencialAuxiliarPorAno?.['2026']).toBe(42);

    const reloaded = loadVersionedDemoState(storage);
    expect(reloaded.status).toBe('loaded');
    expect(reloaded.canPersist).toBe(true);
    expect(reloaded.schemaVersion).toBe(CURRENT_STORAGE_SCHEMA_VERSION);
  });
});
