import type { DemoState, Documento } from './types';

export type EntityIdPrefix =
  | 'pes'
  | 'cob'
  | 'par'
  | 'pag'
  | 'evc'
  | 'alo'
  | 'liq'
  | 'evf'
  | 'doc'
  | 'sol'
  | 'perf'
  | 'exp'
  | 'expi'
  | 'toast';

export interface IdGeneratorOptions {
  now?: () => number;
  randomPart?: () => string;
  initialSequence?: number;
}

export interface EntityIdGenerator {
  next: (prefix: EntityIdPrefix, existingIds?: ReadonlySet<string>) => string;
  resetSequence: (value?: number) => void;
}

function defaultRandomPart(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(4);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0');
}

/**
 * Gerador centralizado de identificadores únicos resistentes a colisão (RSK-03).
 *
 * Mantém contador monotônico por instância + timestamp + entropia e verifica
 * opcionalmente um conjunto de IDs existentes para impedir colisões mesmo em
 * chamadas síncronas consecutivas no mesmo milissegundo.
 *
 * Observação de fronteira: tokens de segurança de links de paciente possuem
 * gerador separado (`generatePatientLinkToken`).
 */
export function createIdGenerator(options: IdGeneratorOptions = {}): EntityIdGenerator {
  const getNow = options.now ?? (() => Date.now());
  const getRandom = options.randomPart ?? defaultRandomPart;
  let seq = options.initialSequence ?? 0;

  return {
    next(prefix: EntityIdPrefix, existingIds?: ReadonlySet<string>): string {
      let candidate = '';
      do {
        seq += 1;
        const tsPart = Math.max(0, Math.floor(getNow())).toString(36);
        const seqPart = seq.toString(36).padStart(3, '0');
        const rndPart = getRandom();
        candidate = `${prefix}_${tsPart}_${seqPart}_${rndPart}`;
      } while (existingIds?.has(candidate));
      return candidate;
    },
    resetSequence(value = 0) {
      seq = value;
    },
  };
}

export const defaultEntityIdGenerator = createIdGenerator();

/**
 * Gerador separado para tokens opacos de links de solicitação do paciente.
 * Nunca reutiliza nem mistura o padrão de IDs internos de entidades.
 */
export function generatePatientLinkToken(existingTokens?: ReadonlySet<string>): string {
  let token = '';
  do {
    let entropy = '';
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(8);
      globalThis.crypto.getRandomValues(bytes);
      entropy = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    } else {
      entropy =
        Math.random().toString(36).slice(2, 10) +
        Math.random().toString(36).slice(2, 10);
    }
    token = `prs_tok_${entropy}_demo`;
  } while (existingTokens?.has(token));
  return token;
}

export function collectExistingEntityIds(state: DemoState): Set<string> {
  const ids = new Set<string>();
  ids.add(state.conta.id);
  ids.add(state.executante.id);
  ids.add(state.emissor.id);
  ids.add(state.vinculoAtuacao.id);
  for (const p of state.pessoas) ids.add(p.id);
  for (const s of state.servicos) ids.add(s.id);
  for (const pl of state.planos) ids.add(pl.id);
  for (const ses of state.sessoes) ids.add(ses.id);
  for (const c of state.cobrancas) ids.add(c.id);
  for (const par of state.parcelas) ids.add(par.id);
  for (const pag of state.pagamentos) ids.add(pag.id);
  for (const evc of state.eventosConfirmacao) ids.add(evc.id);
  for (const alo of state.alocacoes) ids.add(alo.id);
  for (const liq of state.liquidacoes) ids.add(liq.id);
  for (const evf of state.eventosFinanceiros) ids.add(evf.id);
  for (const doc of state.documentos) ids.add(doc.id);
  for (const sol of state.solicitacoes) ids.add(sol.id);
  for (const imp of state.importacaoLotes) ids.add(imp.id);
  for (const perf of state.perfisContabeis) ids.add(perf.id);
  for (const exp of state.exportacaoLotes) {
    ids.add(exp.id);
    for (const item of exp.itens) ids.add(item.id);
  }
  return ids;
}

const AUX_NUMBER_PATTERN = /^AUX-(\d{4})-(\d+)$/;

export function parseAuxiliaryNumber(
  numeroAuxiliar: string
): { year: string; sequence: number } | null {
  const match = AUX_NUMBER_PATTERN.exec(numeroAuxiliar.trim());
  if (!match) return null;
  const sequence = Number.parseInt(match[2], 10);
  if (!Number.isFinite(sequence) || sequence < 0) return null;
  return { year: match[1], sequence };
}

export function formatAuxiliaryNumber(year: string | number, sequence: number): string {
  const yearStr = String(year).slice(0, 4).padStart(4, '0');
  const seqInt = Math.max(1, Math.floor(sequence));
  // Mínimo de 4 dígitos com zero à esquerda; nunca truncar acima de 9999 (AUD-B03)
  const seqStr = seqInt < 10000 ? String(seqInt).padStart(4, '0') : String(seqInt);
  return `AUX-${yearStr}-${seqStr}`;
}

export function computeMaxAuxiliarySequenceByYear(
  documentos: readonly Documento[],
  contaId: string,
  historicoAnterior?: Record<string, number>
): Record<string, number> {
  const maxByYear: Record<string, number> = { ...(historicoAnterior ?? {}) };
  for (const doc of documentos) {
    if (doc.contaId !== contaId) continue;
    const parsed = parseAuxiliaryNumber(doc.numeroAuxiliar);
    if (!parsed) continue;
    const current = maxByYear[parsed.year] ?? 0;
    if (parsed.sequence > current) {
      maxByYear[parsed.year] = parsed.sequence;
    }
  }
  return maxByYear;
}

/**
 * Gera o próximo número auxiliar `AUX-YYYY-NNNN` no escopo da Conta e do ano (AUD-B03).
 *
 * - Baseado na maior sequência já existente na Conta para o mesmo ano (mais histórico
 *   monotônico de emissões anteriores, impedindo reuso mesmo após remoção).
 * - Zero-padding mínimo de 4 dígitos; nunca trunca acima de 9999.
 */
export function generateNextAuxiliaryNumber(params: {
  documentos: readonly Documento[];
  contaId: string;
  year: string | number;
  historicoPorAno?: Record<string, number>;
}): {
  numeroAuxiliar: string;
  year: string;
  sequence: number;
  updatedHistoricoPorAno: Record<string, number>;
} {
  const yearMatch = String(params.year).match(/^(\d{4})/);
  const yearStr = yearMatch ? yearMatch[1] : String(new Date().getFullYear());

  const maxByYear = computeMaxAuxiliarySequenceByYear(
    params.documentos,
    params.contaId,
    params.historicoPorAno
  );
  const nextSeq = (maxByYear[yearStr] ?? 0) + 1;

  return {
    numeroAuxiliar: formatAuxiliaryNumber(yearStr, nextSeq),
    year: yearStr,
    sequence: nextSeq,
    updatedHistoricoPorAno: {
      ...maxByYear,
      [yearStr]: nextSeq,
    },
  };
}
