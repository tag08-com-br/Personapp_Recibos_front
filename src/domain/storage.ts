import { normalizePositiveMonetaryValue } from './engines';
import { computeMaxAuxiliarySequenceByYear } from './ids';
import { createInitialDemoState, DEMO_STORAGE_KEY } from './seed';
import type {
  Cobranca,
  DemoState,
  EstadoConciliacao,
  EstadoConfirmacaoPagamento,
  EstadoDocumento,
  EstadoLiquidacao,
  EstadoSessao,
  EstadoSolicitacaoPaciente,
  LiquidacaoFinanceira,
  MeioPagamento,
  NaturezaEventoFinanceiro,
  Pagamento,
  Parcela,
  TipoDocumento,
} from './types';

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

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

const VALID_MEIOS: ReadonlySet<MeioPagamento> = new Set([
  'pix',
  'cartao_credito',
  'cartao_debito',
  'transferencia',
  'dinheiro',
]);

const VALID_ESTADOS_CONFIRMACAO: ReadonlySet<EstadoConfirmacaoPagamento> = new Set([
  'nao_confirmado',
  'declarado_profissional',
  'confirmado_por_evidencia',
  'transacao_capturada',
]);

const VALID_ESTADOS_SESSAO: ReadonlySet<EstadoSessao> = new Set([
  'agendada',
  'realizada',
  'reagendada',
  'cancelada',
]);

const VALID_ESTADOS_LIQUIDACAO: ReadonlySet<EstadoLiquidacao> = new Set([
  'nao_aplicavel',
  'aguardando_liquidacao',
  'liquidacao_futura_programada',
  'liquidado_confirmado',
  'antecipado',
  'liquidado_com_divergencia',
]);

const VALID_ESTADOS_CONCILIACAO: ReadonlySet<EstadoConciliacao> = new Set([
  'nao_exigivel',
  'pendente',
  'conciliado',
  'divergente',
  'ajustado_com_justificativa',
]);

const VALID_NATUREZAS_FINANCEIRAS: ReadonlySet<NaturezaEventoFinanceiro> = new Set([
  'taxa_adquirencia',
  'custo_antecipacao',
  'ajuste_financeiro',
  'estorno',
  'chargeback',
  'recuperacao_chargeback',
  'outro_desconto_ou_credito',
]);

const VALID_TIPOS_DOCUMENTO: ReadonlySet<TipoDocumento> = new Set([
  'recibo_auxiliar',
  'recibo_receita_saude',
  'nfse',
  'danfse',
  'comprovante_financeiro',
  'relatorio_contabil',
  'arquivo_escrituracao',
]);

const VALID_ESTADOS_DOCUMENTO: ReadonlySet<EstadoDocumento> = new Set([
  'nao_preparado',
  'auxiliar_preparado',
  'auxiliar_revisado',
  'substituido',
  'cancelado_auxiliar',
  'referencia_registrada_sem_verificacao',
  'recebido_externo',
  'vinculado',
]);

const VALID_ESTADOS_SOLICITACAO: ReadonlySet<EstadoSolicitacaoPaciente> = new Set([
  'criada',
  'enviada',
  'email_validado_demo',
  'recebida',
  'em_revisao',
  'dados_confirmados',
  'devolvida_ajuste',
  'expirada',
  'revogada',
]);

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

/**
 * Validação estrutural e referencial profunda do estado demonstrativo salvo no navegador
 * (REC-F1-COR-01.1 — Correção B).
 *
 * Verifica registros nulos, IDs ausentes/duplicados, campos obrigatórios inválidos,
 * referências obrigatórias inexistentes e inconsistências entre entidades, preservando
 * relacionamentos opcionais ausentes.
 */
export function validateDemoStateStructure(candidate: unknown): candidate is DemoState {
  if (!isPlainObject(candidate)) return false;

  // 1. Conta
  const conta = candidate.conta;
  if (
    !isPlainObject(conta) ||
    !isNonEmptyString(conta.id) ||
    !isNonEmptyString(conta.nome) ||
    !isNonEmptyString(conta.dataReferencia) ||
    !isNonEmptyString(conta.periodoAtual)
  ) {
    return false;
  }
  if (conta.ultimoSequencialAuxiliarPorAno !== undefined) {
    if (!isPlainObject(conta.ultimoSequencialAuxiliarPorAno)) return false;
    for (const [yearKey, seqVal] of Object.entries(
      conta.ultimoSequencialAuxiliarPorAno
    )) {
      if (
        !/^\d{4}$/.test(yearKey) ||
        typeof seqVal !== 'number' ||
        !Number.isInteger(seqVal) ||
        seqVal < 0
      ) {
        return false;
      }
    }
  }
  const contaId = conta.id;

  // 2. Presença de todas as coleções obrigatórias como arrays
  for (const key of REQUIRED_DEMO_ARRAY_KEYS) {
    if (!Array.isArray(candidate[key])) return false;
  }

  // 3. Pessoas
  const pessoaIds = new Set<string>();
  for (const item of candidate.pessoas as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      pessoaIds.has(item.id) ||
      item.contaId !== contaId ||
      !isNonEmptyString(item.nome) ||
      !isNonEmptyString(item.cpf)
    ) {
      return false;
    }
    pessoaIds.add(item.id);
  }

  // 4. Profissional Executante
  const executante = candidate.executante;
  if (
    !isPlainObject(executante) ||
    !isNonEmptyString(executante.id) ||
    executante.contaId !== contaId ||
    !isNonEmptyString(executante.pessoaId) ||
    !pessoaIds.has(executante.pessoaId) ||
    !isNonEmptyString(executante.conselho) ||
    !isNonEmptyString(executante.numeroRegistro) ||
    !isNonEmptyString(executante.especialidade)
  ) {
    return false;
  }

  // 5. Prestador Emissor (PF na demonstração — XOR: pessoaId obrigatório, entidadeJuridicaId nulo)
  const emissor = candidate.emissor;
  if (
    !isPlainObject(emissor) ||
    !isNonEmptyString(emissor.id) ||
    emissor.contaId !== contaId ||
    emissor.naturezaJuridica !== 'PF' ||
    emissor.entidadeJuridicaId !== null ||
    !isNonEmptyString(emissor.pessoaId) ||
    !pessoaIds.has(emissor.pessoaId) ||
    typeof emissor.elegivelReceitaSaude !== 'boolean'
  ) {
    return false;
  }

  // 6. Vínculo de Atuação
  const vinculoAtuacao = candidate.vinculoAtuacao;
  if (
    !isPlainObject(vinculoAtuacao) ||
    !isNonEmptyString(vinculoAtuacao.id) ||
    vinculoAtuacao.contaId !== contaId ||
    vinculoAtuacao.profissionalExecutanteId !== executante.id ||
    vinculoAtuacao.prestadorEmissorId !== emissor.id
  ) {
    return false;
  }

  // 7. Adquirentes
  const adquirenteIds = new Set<string>();
  for (const item of candidate.adquirentes as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      adquirenteIds.has(item.id) ||
      !isNonEmptyString(item.nome) ||
      !isFiniteNonNegative(item.taxaDebitoPct) ||
      !isFiniteNonNegative(item.taxaCreditoAvistaPct) ||
      !isFiniteNonNegative(item.taxaCreditoParceladoPct) ||
      !isFiniteNonNegative(item.taxaAntecipacaoMensalPct) ||
      !isFiniteNonNegative(item.prazoDebitoDias) ||
      !isFiniteNonNegative(item.prazoCreditoDias)
    ) {
      return false;
    }
    adquirenteIds.add(item.id);
  }

  // 8. Serviços
  const servicoIds = new Set<string>();
  for (const item of candidate.servicos as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      servicoIds.has(item.id) ||
      item.contaId !== contaId ||
      !isNonEmptyString(item.titulo) ||
      !isNonEmptyString(item.descricaoAdministrativa) ||
      !isFiniteNonNegative(item.valorPadrao)
    ) {
      return false;
    }
    servicoIds.add(item.id);
  }

  // 9. Planos
  const planoIds = new Set<string>();
  for (const item of candidate.planos as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      planoIds.has(item.id) ||
      item.contaId !== contaId ||
      !isNonEmptyString(item.servicoId) ||
      !servicoIds.has(item.servicoId) ||
      !isNonEmptyString(item.beneficiarioPessoaId) ||
      !pessoaIds.has(item.beneficiarioPessoaId) ||
      !isNonEmptyString(item.pagadorHabitualPessoaId) ||
      !pessoaIds.has(item.pagadorHabitualPessoaId) ||
      !isNonEmptyString(item.titulo) ||
      !isPositiveInteger(item.quantidadeContratada) ||
      !normalizePositiveMonetaryValue(item.valorContratado as number).ok
    ) {
      return false;
    }
    planoIds.add(item.id);
  }

  // 10. Sessões
  const sessaoIds = new Set<string>();
  for (const item of candidate.sessoes as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      sessaoIds.has(item.id) ||
      item.contaId !== contaId ||
      !isNonEmptyString(item.servicoId) ||
      !servicoIds.has(item.servicoId) ||
      item.profissionalExecutanteId !== executante.id ||
      !isNonEmptyString(item.beneficiarioPessoaId) ||
      !pessoaIds.has(item.beneficiarioPessoaId) ||
      !isNonEmptyString(item.dataAtendimento) ||
      !VALID_ESTADOS_SESSAO.has(item.estadoSessao as EstadoSessao)
    ) {
      return false;
    }
    if (
      item.planoId !== undefined &&
      (!isNonEmptyString(item.planoId) || !planoIds.has(item.planoId))
    ) {
      return false;
    }
    sessaoIds.add(item.id);
  }

  // 11. Cobranças
  const cobrancaMap = new Map<string, Cobranca>();
  for (const item of candidate.cobrancas as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      cobrancaMap.has(item.id) ||
      item.contaId !== contaId ||
      item.prestadorEmissorId !== emissor.id ||
      !isNonEmptyString(item.beneficiarioPessoaId) ||
      !pessoaIds.has(item.beneficiarioPessoaId) ||
      !isNonEmptyString(item.pagadorPrevistoPessoaId) ||
      !pessoaIds.has(item.pagadorPrevistoPessoaId) ||
      !isNonEmptyString(item.descricao) ||
      !normalizePositiveMonetaryValue(item.valorContratado as number).ok ||
      !isNonEmptyString(item.criadaEm)
    ) {
      return false;
    }
    if (
      item.planoId !== undefined &&
      (!isNonEmptyString(item.planoId) || !planoIds.has(item.planoId))
    ) {
      return false;
    }
    cobrancaMap.set(item.id, item as unknown as Cobranca);
  }

  // 12. Parcelas
  const parcelaMap = new Map<string, Parcela>();
  for (const item of candidate.parcelas as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      parcelaMap.has(item.id) ||
      !isNonEmptyString(item.cobrancaId) ||
      !cobrancaMap.has(item.cobrancaId) ||
      !isPositiveInteger(item.numero) ||
      !isPositiveInteger(item.totalParcelas) ||
      item.numero > item.totalParcelas ||
      !isNonEmptyString(item.vencimento) ||
      !normalizePositiveMonetaryValue(item.valorPrevisto as number).ok
    ) {
      return false;
    }
    parcelaMap.set(item.id, item as unknown as Parcela);
  }

  // 13. Pagamentos
  const pagamentoMap = new Map<string, Pagamento>();
  for (const item of candidate.pagamentos as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      pagamentoMap.has(item.id) ||
      item.contaId !== contaId ||
      !isNonEmptyString(item.pagadorPessoaId) ||
      !pessoaIds.has(item.pagadorPessoaId) ||
      !isNonEmptyString(item.dataEfetiva) ||
      !normalizePositiveMonetaryValue(item.valorBruto as number).ok ||
      !VALID_MEIOS.has(item.meioPagamento as MeioPagamento)
    ) {
      return false;
    }
    if (
      item.adquirenteId !== undefined &&
      (!isNonEmptyString(item.adquirenteId) || !adquirenteIds.has(item.adquirenteId))
    ) {
      return false;
    }
    pagamentoMap.set(item.id, item as unknown as Pagamento);
  }

  // 14. Eventos de Confirmação
  const evConfIds = new Set<string>();
  for (const item of candidate.eventosConfirmacao as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      evConfIds.has(item.id) ||
      !isNonEmptyString(item.pagamentoId) ||
      !pagamentoMap.has(item.pagamentoId) ||
      !isPositiveInteger(item.sequenciaEvento) ||
      (item.estadoAnterior !== null &&
        !VALID_ESTADOS_CONFIRMACAO.has(
          item.estadoAnterior as EstadoConfirmacaoPagamento
        )) ||
      !VALID_ESTADOS_CONFIRMACAO.has(
        item.novoEstado as EstadoConfirmacaoPagamento
      ) ||
      !isNonEmptyString(item.dataEfetivaConfirmacao) ||
      !isNonEmptyString(item.registradoEm) ||
      !isNonEmptyString(item.usuarioResponsavel)
    ) {
      return false;
    }
    evConfIds.add(item.id);
  }

  // 15. Alocações (também indexa beneficiários ativos por pagamento para checagem de consistência com Documentos)
  const alocacaoIds = new Set<string>();
  const beneficiariosAtivosPorPagamento = new Map<string, Set<string>>();
  for (const item of candidate.alocacoes as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      alocacaoIds.has(item.id) ||
      !isNonEmptyString(item.pagamentoId) ||
      !pagamentoMap.has(item.pagamentoId) ||
      !isNonEmptyString(item.parcelaId) ||
      !parcelaMap.has(item.parcelaId) ||
      !normalizePositiveMonetaryValue(item.valorAlocado as number).ok ||
      !isNonEmptyString(item.dataAlocacao) ||
      (item.estadoAlocacao !== 'ativa' && item.estadoAlocacao !== 'cancelada')
    ) {
      return false;
    }
    alocacaoIds.add(item.id);

    if (item.estadoAlocacao === 'ativa') {
      const par = parcelaMap.get(item.parcelaId)!;
      const cob = cobrancaMap.get(par.cobrancaId)!;
      const set =
        beneficiariosAtivosPorPagamento.get(item.pagamentoId) ?? new Set<string>();
      set.add(cob.beneficiarioPessoaId);
      beneficiariosAtivosPorPagamento.set(item.pagamentoId, set);
    }
  }

  // 16. Liquidações
  const liquidacaoMap = new Map<string, LiquidacaoFinanceira>();
  for (const item of candidate.liquidacoes as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      liquidacaoMap.has(item.id) ||
      !isNonEmptyString(item.pagamentoId) ||
      !pagamentoMap.has(item.pagamentoId) ||
      !isNonEmptyString(item.dataPrevista) ||
      !isFiniteNonNegative(item.valorPrevisto) ||
      !VALID_ESTADOS_LIQUIDACAO.has(item.estadoLiquidacao as EstadoLiquidacao) ||
      !VALID_ESTADOS_CONCILIACAO.has(item.estadoConciliacao as EstadoConciliacao)
    ) {
      return false;
    }
    if (
      item.valorEfetivamenteLiquidado !== undefined &&
      !isFiniteNonNegative(item.valorEfetivamenteLiquidado)
    ) {
      return false;
    }
    liquidacaoMap.set(item.id, item as unknown as LiquidacaoFinanceira);
  }

  // 17. Eventos Financeiros
  const evFinIds = new Set<string>();
  for (const item of candidate.eventosFinanceiros as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      evFinIds.has(item.id) ||
      !isNonEmptyString(item.pagamentoId) ||
      !pagamentoMap.has(item.pagamentoId) ||
      !VALID_NATUREZAS_FINANCEIRAS.has(
        item.natureza as NaturezaEventoFinanceiro
      ) ||
      (item.direcao !== 'debito' && item.direcao !== 'credito') ||
      !isFiniteNonNegative(item.valor) ||
      !isNonEmptyString(item.dataEfetiva) ||
      (item.estado !== 'estimado' &&
        item.estado !== 'efetivado' &&
        item.estado !== 'cancelado') ||
      !isNonEmptyString(item.referencia) ||
      !isNonEmptyString(item.origem) ||
      typeof item.conciliado !== 'boolean'
    ) {
      return false;
    }
    if (item.liquidacaoId !== undefined) {
      if (!isNonEmptyString(item.liquidacaoId)) return false;
      const liq = liquidacaoMap.get(item.liquidacaoId);
      if (!liq || liq.pagamentoId !== item.pagamentoId) {
        return false;
      }
    }
    evFinIds.add(item.id);
  }

  // 18. Documentos + consistência entre Documento, Pagamento e Alocação/Cobrança
  const documentoIds = new Set<string>();
  for (const item of candidate.documentos as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      documentoIds.has(item.id) ||
      item.contaId !== contaId ||
      !isNonEmptyString(item.numeroAuxiliar) ||
      !VALID_TIPOS_DOCUMENTO.has(item.tipo as TipoDocumento) ||
      !VALID_ESTADOS_DOCUMENTO.has(item.estadoDocumento as EstadoDocumento) ||
      item.prestadorEmissorId !== emissor.id ||
      item.profissionalExecutanteId !== executante.id ||
      item.vinculoAtuacaoId !== vinculoAtuacao.id ||
      !isNonEmptyString(item.beneficiarioPessoaId) ||
      !pessoaIds.has(item.beneficiarioPessoaId) ||
      !isNonEmptyString(item.pagadorPessoaId) ||
      !pessoaIds.has(item.pagadorPessoaId) ||
      !isNonEmptyString(item.pagamentoId) ||
      !pagamentoMap.has(item.pagamentoId) ||
      !normalizePositiveMonetaryValue(item.valorBruto as number).ok ||
      !VALID_MEIOS.has(item.meioPagamento as MeioPagamento) ||
      !isNonEmptyString(item.descricaoServico) ||
      !isNonEmptyString(item.dataPrestacao) ||
      !isNonEmptyString(item.dataPagamento) ||
      !isNonEmptyString(item.criadoEm) ||
      !Array.isArray(item.sessaoIds)
    ) {
      return false;
    }
    if (
      item.planoId !== undefined &&
      (!isNonEmptyString(item.planoId) || !planoIds.has(item.planoId))
    ) {
      return false;
    }
    for (const sId of item.sessaoIds as unknown[]) {
      if (!isNonEmptyString(sId) || !sessaoIds.has(sId)) return false;
    }

    // Consistência entre Documento e Pagamento/Alocação vinculados
    const pag = pagamentoMap.get(item.pagamentoId)!;
    if (pag.pagadorPessoaId !== item.pagadorPessoaId) {
      return false;
    }
    const bensAtivos = beneficiariosAtivosPorPagamento.get(item.pagamentoId);
    if (bensAtivos && bensAtivos.size > 0 && !bensAtivos.has(item.beneficiarioPessoaId)) {
      return false;
    }

    documentoIds.add(item.id);
  }

  // 19. Solicitações de Paciente
  const solicitacaoIds = new Set<string>();
  const solicitacaoTokens = new Set<string>();
  for (const item of candidate.solicitacoes as unknown[]) {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      solicitacaoIds.has(item.id) ||
      item.contaId !== contaId ||
      item.profissionalExecutanteId !== executante.id ||
      !isNonEmptyString(item.tokenSeguro) ||
      solicitacaoTokens.has(item.tokenSeguro) ||
      !isNonEmptyString(item.criadaEm) ||
      !isNonEmptyString(item.expiraEm) ||
      !VALID_ESTADOS_SOLICITACAO.has(
        item.estadoSolicitacao as EstadoSolicitacaoPaciente
      ) ||
      !Array.isArray(item.historicoRevisao)
    ) {
      return false;
    }
    if (
      item.beneficiarioPessoaId !== undefined &&
      (!isNonEmptyString(item.beneficiarioPessoaId) ||
        !pessoaIds.has(item.beneficiarioPessoaId))
    ) {
      return false;
    }
    for (const h of item.historicoRevisao as unknown[]) {
      if (
        !isPlainObject(h) ||
        !isNonEmptyString(h.em) ||
        !isNonEmptyString(h.acao) ||
        !isNonEmptyString(h.responsavel)
      ) {
        return false;
      }
    }
    solicitacaoIds.add(item.id);
    solicitacaoTokens.add(item.tokenSeguro);
  }

  // 20. Demais coleções auxiliares (identificadores únicos e registros não nulos)
  for (const auxKey of [
    'importacaoLotes',
    'perfisContabeis',
    'exportacaoLotes',
  ] as const) {
    const ids = new Set<string>();
    for (const item of candidate[auxKey] as unknown[]) {
      if (!isPlainObject(item) || !isNonEmptyString(item.id) || ids.has(item.id)) {
        return false;
      }
      ids.add(item.id);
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
          'Envelope de armazenamento v2 contém dados incompletos ou inconsistentes. Os dados originais foram preservados sem sobrescrita.',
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
