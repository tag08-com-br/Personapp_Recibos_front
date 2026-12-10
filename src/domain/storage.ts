import { createInitialDemoState, DEMO_STORAGE_KEY } from './seed';
import { computeMaxAuxiliarySequenceByYear } from './ids';
import type { DemoState } from './types';

export const CURRENT_STORAGE_SCHEMA_VERSION = 2;
export const DEMO_STORAGE_BACKUP_KEY = `${DEMO_STORAGE_KEY}_backup_legacy`;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PersistedDemoEnvelope {
  schemaVersion: number;
  savedAt: string;
  migratedFromVersion?: number;
  data: DemoState;
}

export type StorageLoadStatus =
  | 'empty'
  | 'loaded'
  | 'migrated'
  | 'corrupted'
  | 'unknown_version';

export interface LoadStorageResult {
  status: StorageLoadStatus;
  state: DemoState;
  /**
   * Quando false (dados corrompidos ou versão futura/desconhecida), o store
   * NÃO deve sobrescrever silenciosamente a chave principal no localStorage
   * até ação explícita do usuário (ex.: restaurar demonstração).
   */
  canPersist: boolean;
  schemaVersion?: number;
  backupKey?: string;
  message?: string;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const REQUIRED_DEMO_ARRAY_KEYS = [
  'pessoas',
  'servicos',
  'planos',
  'sessoes',
  'cobrancas',
  'parcelas',
  'pagamentos',
  'eventosConfirmacao',
  'alocacoes',
  'liquidacoes',
  'eventosFinanceiros',
  'documentos',
  'solicitacoes',
  'importacaoLotes',
  'perfisContabeis',
  'exportacaoLotes',
  'adquirentes',
] as const;

export function validateDemoStateStructure(candidate: unknown): candidate is DemoState {
  if (!isPlainObject(candidate)) return false;

  const conta = candidate.conta;
  if (
    !isPlainObject(conta) ||
    typeof conta.id !== 'string' ||
    !conta.id.trim() ||
    typeof conta.nome !== 'string' ||
    typeof conta.dataReferencia !== 'string' ||
    typeof conta.periodoAtual !== 'string'
  ) {
    return false;
  }

  const executante = candidate.executante;
  if (
    !isPlainObject(executante) ||
    typeof executante.id !== 'string' ||
    typeof executante.pessoaId !== 'string'
  ) {
    return false;
  }

  const emissor = candidate.emissor;
  if (
    !isPlainObject(emissor) ||
    typeof emissor.id !== 'string' ||
    typeof emissor.pessoaId !== 'string' ||
    emissor.naturezaJuridica !== 'PF' ||
    emissor.entidadeJuridicaId !== null
  ) {
    return false;
  }

  const vinculoAtuacao = candidate.vinculoAtuacao;
  if (!isPlainObject(vinculoAtuacao) || typeof vinculoAtuacao.id !== 'string') {
    return false;
  }

  for (const key of REQUIRED_DEMO_ARRAY_KEYS) {
    if (!Array.isArray(candidate[key])) {
      return false;
    }
  }

  return true;
}

/**
 * Migração controlada do estado legado (v1 sem envelope/versão) para v2.
 * Preserva integralmente os registros existentes e inicializa o marcador
 * monotônico de numeração auxiliar por ano a partir dos documentos existentes.
 */
export function migrateLegacyStateToCurrent(legacy: DemoState): DemoState {
  const sequenciais = computeMaxAuxiliarySequenceByYear(
    legacy.documentos,
    legacy.conta.id,
    legacy.conta.ultimoSequencialAuxiliarPorAno
  );

  return {
    ...legacy,
    conta: {
      ...legacy.conta,
      ultimoSequencialAuxiliarPorAno: sequenciais,
    },
  };
}

export function createPersistedEnvelope(
  data: DemoState,
  options?: { migratedFromVersion?: number; savedAt?: string }
): PersistedDemoEnvelope {
  return {
    schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
    savedAt: options?.savedAt ?? new Date().toISOString(),
    ...(options?.migratedFromVersion !== undefined
      ? { migratedFromVersion: options.migratedFromVersion }
      : {}),
    data,
  };
}

export function saveVersionedDemoState(
  state: DemoState,
  storage: StorageLike | null = getDefaultStorage(),
  options?: { migratedFromVersion?: number; savedAt?: string }
): boolean {
  if (!storage) return false;
  try {
    const envelope = createPersistedEnvelope(state, options);
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}

export function loadVersionedDemoState(
  storage: StorageLike | null = getDefaultStorage(),
  options?: { nowIso?: string }
): LoadStorageResult {
  if (!storage) {
    return {
      status: 'empty',
      state: createInitialDemoState(),
      canPersist: true,
    };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(DEMO_STORAGE_KEY);
  } catch {
    return {
      status: 'corrupted',
      state: createInitialDemoState(),
      canPersist: false,
      message:
        'Não foi possível ler o armazenamento local. Nenhum dado existente foi sobrescrito.',
    };
  }

  if (!raw || !raw.trim()) {
    return {
      status: 'empty',
      state: createInitialDemoState(),
      canPersist: true,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Nunca sobrescrever dados corrompidos silenciosamente (RSK-01)
    return {
      status: 'corrupted',
      state: createInitialDemoState(),
      canPersist: false,
      message:
        'Os dados salvos no navegador estão corrompidos e foram preservados sem sobrescrita automática. Restaure a demonstração manualmente se desejar reiniciar.',
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      status: 'corrupted',
      state: createInitialDemoState(),
      canPersist: false,
      message:
        'Estrutura de armazenamento local inválida. Os dados originais foram preservados sem sobrescrita automática.',
    };
  }

  // Caso 1: Formato versionado com envelope { schemaVersion, data }
  if ('schemaVersion' in parsed) {
    const version = parsed.schemaVersion;
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
      return {
        status: 'unknown_version',
        state: createInitialDemoState(),
        canPersist: false,
        message:
          'Versão de armazenamento desconhecida ou inválida. Os dados salvos foram preservados sem sobrescrita.',
      };
    }

    if (version > CURRENT_STORAGE_SCHEMA_VERSION) {
      return {
        status: 'unknown_version',
        state: createInitialDemoState(),
        canPersist: false,
        schemaVersion: version,
        message: `Os dados salvos pertencem a uma versão mais recente do schema (v${version}). Eles foram preservados sem sobrescrita.`,
      };
    }

    if (version === CURRENT_STORAGE_SCHEMA_VERSION) {
      if (validateDemoStateStructure(parsed.data)) {
        return {
          status: 'loaded',
          state: parsed.data,
          canPersist: true,
          schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
        };
      }
      return {
        status: 'corrupted',
        state: createInitialDemoState(),
        canPersist: false,
        schemaVersion: version,
        message:
          'Envelope de armazenamento v2 contém dados incompletos ou corrompidos. Os dados originais foram preservados sem sobrescrita.',
      };
    }

    // Versão 1 explícita -> migrar com backup recuperável
    if (version === 1 && validateDemoStateStructure(parsed.data)) {
      return performControlledMigration(storage, raw, parsed.data, 1, options?.nowIso);
    }

    return {
      status: 'corrupted',
      state: createInitialDemoState(),
      canPersist: false,
      schemaVersion: version,
      message:
        'Dados da versão anterior não puderam ser validados para migração. O conteúdo original foi preservado.',
    };
  }

  // Caso 2: Formato legado sem campo schemaVersion (DemoState direto v1)
  if (validateDemoStateStructure(parsed)) {
    return performControlledMigration(storage, raw, parsed, 1, options?.nowIso);
  }

  // Caso 3: Objeto desconhecido / corrompido
  return {
    status: 'corrupted',
    state: createInitialDemoState(),
    canPersist: false,
    message:
      'Os dados encontrados no navegador não correspondem ao esquema esperado e foram preservados sem sobrescrita automática.',
  };
}

function performControlledMigration(
  storage: StorageLike,
  rawOriginal: string,
  legacyState: DemoState,
  fromVersion: number,
  nowIso?: string
): LoadStorageResult {
  // 1. Salvar backup recuperável ANTES de sobrescrever a chave principal
  try {
    storage.setItem(DEMO_STORAGE_BACKUP_KEY, rawOriginal);
  } catch {
    return {
      status: 'corrupted',
      state: createInitialDemoState(),
      canPersist: false,
      message:
        'Falha ao criar backup de segurança antes da migração. Os dados legados foram preservados sem alteração.',
    };
  }

  // 2. Executar migração controlada e validar o resultado
  const migrated = migrateLegacyStateToCurrent(legacyState);
  if (!validateDemoStateStructure(migrated)) {
    return {
      status: 'corrupted',
      state: createInitialDemoState(),
      canPersist: false,
      backupKey: DEMO_STORAGE_BACKUP_KEY,
      message:
        'A validação do estado migrado falhou. O backup legado foi preservado e a chave principal não foi sobrescrita.',
    };
  }

  // 3. Persistir estado migrado na versão atual
  const saved = saveVersionedDemoState(migrated, storage, {
    migratedFromVersion: fromVersion,
    savedAt: nowIso,
  });

  if (!saved) {
    return {
      status: 'migrated',
      state: migrated,
      canPersist: false,
      schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
      backupKey: DEMO_STORAGE_BACKUP_KEY,
      message:
        'Estado migrado em memória com backup preservado, mas não foi possível gravar a nova versão no navegador.',
    };
  }

  return {
    status: 'migrated',
    state: migrated,
    canPersist: true,
    schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
    backupKey: DEMO_STORAGE_BACKUP_KEY,
    message: `Armazenamento migrado com segurança da v${fromVersion} para v${CURRENT_STORAGE_SCHEMA_VERSION} com backup recuperável.`,
  };
}

export function resetVersionedDemoState(
  storage: StorageLike | null = getDefaultStorage()
): DemoState {
  const fresh = createInitialDemoState();
  const initialized = migrateLegacyStateToCurrent(fresh);
  saveVersionedDemoState(initialized, storage);
  return initialized;
}
