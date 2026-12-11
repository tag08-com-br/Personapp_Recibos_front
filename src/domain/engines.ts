import type {
  DemoState,
  EstadoConfirmacaoPagamento,
  EventoConfirmacaoPagamento,
  LiquidacaoFinanceira,
  MeioPagamento,
  Pagamento,
  Parcela,
  PerfilContabilVersionado,
} from './types';

/**
 * Política única de normalização e precisão monetária em centavos inteiros
 * (REC-F1-COR-01.1 / REC-F1-COR-01.2):
 * - Arredondamento half-up para centavos inteiros (2 casas decimais).
 * - Comparações sempre em centavos inteiros seguros (`Number.isSafeInteger`).
 * - Valores cujo resultado em centavos ultrapasse `Number.MAX_SAFE_INTEGER`
 *   são rejeitados explicitamente (retornam `NaN`).
 * - Valores efetivos de entrada inferiores a R$ 0,01 (1 centavo) são rejeitados.
 */
export const MAX_SAFE_CENTS = Number.MAX_SAFE_INTEGER;

export function toCents(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return Number.NaN;
  const abs = Math.abs(value);
  if (abs > MAX_SAFE_CENTS / 100) return Number.NaN;

  const scaled = abs * 100;
  if (!Number.isFinite(scaled) || scaled > MAX_SAFE_CENTS) {
    return Number.NaN;
  }

  // Para valores inteiros já exatos (incluindo >= 2^52), evitar +0.5 que
  // causaria arredondamento round-to-even para fora do inteiro exato.
  const absCents = Number.isInteger(scaled)
    ? scaled
    : Math.floor(Number(scaled.toFixed(8)) + 0.5);

  if (!Number.isSafeInteger(absCents)) return Number.NaN;
  if (absCents === 0) return 0;
  return value < 0 ? -absCents : absCents;
}

export function fromCents(cents: number): number {
  if (typeof cents !== 'number' || !Number.isSafeInteger(cents)) {
    return Number.NaN;
  }
  return Number((cents / 100).toFixed(2));
}

export function normalizeMonetaryValue(value: number): number {
  const cents = toCents(value);
  return Number.isSafeInteger(cents) ? fromCents(cents) : Number.NaN;
}

export function normalizePositiveMonetaryValue(
  value: number
): { ok: true; cents: number; value: number } | { ok: false; message: string } {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return {
      ok: false,
      message: 'O valor do pagamento deve ser um número válido e finito.',
    };
  }
  if (value <= 0) {
    return {
      ok: false,
      message: 'O valor do pagamento deve ser igual ou superior a R$ 0,01.',
    };
  }
  const cents = toCents(value);
  if (!Number.isSafeInteger(cents)) {
    return {
      ok: false,
      message:
        'O valor informado excede a precisão segura de cálculo em centavos.',
    };
  }
  if (cents < 1) {
    return {
      ok: false,
      message:
        'O valor efetivo do pagamento após arredondamento deve ser igual ou superior a R$ 0,01.',
    };
  }
  return {
    ok: true,
    cents,
    value: fromCents(cents),
  };
}

export interface PersistedMonetaryCheckOptions {
  allowZero?: boolean;
}

export type PersistedMonetaryCheckResult =
  | { ok: true; cents: number; value: number }
  | {
      ok: false;
      reason:
        | 'not_finite'
        | 'out_of_safe_range'
        | 'not_allowed_sign'
        | 'not_normalized';
    };

/**
 * Validador específico para valores monetários JÁ PERSISTIDOS (REC-F1-COR-01.2 — Correção B).
 *
 * Não aplica arredondamento silencioso: exige que o número armazenado seja finito,
 * dentro da precisão segura de centavos inteiros, compatível com a regra de sinal
 * da entidade e já normalizado exatamente para centavos (`fromCents(cents) === value`).
 */
export function validatePersistedMonetaryValue(
  value: unknown,
  options: PersistedMonetaryCheckOptions = {}
): PersistedMonetaryCheckResult {
  const allowZero = options.allowZero ?? false;

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { ok: false, reason: 'not_finite' };
  }

  if (Object.is(value, -0)) {
    return { ok: false, reason: 'not_normalized' };
  }

  const cents = toCents(value);
  if (!Number.isSafeInteger(cents)) {
    return { ok: false, reason: 'out_of_safe_range' };
  }

  if (allowZero ? value < 0 : value <= 0) {
    return { ok: false, reason: 'not_allowed_sign' };
  }

  const normalized = fromCents(cents);
  if (!Number.isFinite(normalized) || normalized !== value) {
    return { ok: false, reason: 'not_normalized' };
  }

  if (allowZero ? cents < 0 : cents < 1) {
    return { ok: false, reason: 'not_allowed_sign' };
  }

  return { ok: true, cents, value: normalized };
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatDateBR(isoDate?: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function formatDateTimeBR(iso?: string): string {
  if (!iso) return '—';
  const datePart = formatDateBR(iso);
  const timeMatch = iso.match(/T(\d{2}:\d{2})/);
  return timeMatch ? `${datePart} às ${timeMatch[1]}` : datePart;
}

export function getMeioLabel(meio: MeioPagamento | ''): string {
  switch (meio) {
    case 'pix':
      return 'Pix';
    case 'cartao_credito':
      return 'Cartão de crédito';
    case 'cartao_debito':
      return 'Cartão de débito';
    case 'transferencia':
      return 'Transferência bancária';
    case 'dinheiro':
      return 'Dinheiro';
    default:
      return 'Não informado';
  }
}

export function getConfirmacaoLabel(estado: EstadoConfirmacaoPagamento): string {
  switch (estado) {
    case 'declarado_profissional':
      return 'Declarado pelo profissional';
    case 'confirmado_por_evidencia':
      return 'Confirmado por evidência';
    case 'transacao_capturada':
      return 'Capturado eletronicamente';
    case 'nao_confirmado':
      return 'Não confirmado';
  }
}

/**
 * Ordenação determinística conforme REC-PLAN-FINAL-05:
 * (dataEfetivaConfirmacao ASC, registradoEm ASC, sequenciaEvento ASC)
 */
export function sortConfirmacaoEventos(
  eventos: EventoConfirmacaoPagamento[]
): EventoConfirmacaoPagamento[] {
  return [...eventos].sort((a, b) => {
    const byEfetiva = a.dataEfetivaConfirmacao.localeCompare(
      b.dataEfetivaConfirmacao
    );
    if (byEfetiva !== 0) return byEfetiva;
    const byReg = a.registradoEm.localeCompare(b.registradoEm);
    if (byReg !== 0) return byReg;
    return a.sequenciaEvento - b.sequenciaEvento;
  });
}

/**
 * Consulta bi-temporal:
 * - modo 'vigente': último evento na ordenação determinística
 * - modo 'conhecido_em' (auditoria): filtra por registradoEm <= dataLimite
 * - modo 'efetivo_em' (operacional): filtra por dataEfetivaConfirmacao <= dataLimite
 */
export function getConfirmacaoPagamento(
  state: DemoState,
  pagamentoId: string,
  options?: { modo?: 'vigente' | 'conhecido_em' | 'efetivo_em'; dataLimite?: string }
): {
  estado: EstadoConfirmacaoPagamento;
  ultimoEvento: EventoConfirmacaoPagamento | null;
  historico: EventoConfirmacaoPagamento[];
} {
  let evs = state.eventosConfirmacao.filter((e) => e.pagamentoId === pagamentoId);
  const modo = options?.modo ?? 'vigente';
  if (modo === 'conhecido_em' && options?.dataLimite) {
    evs = evs.filter((e) => e.registradoEm.slice(0, 10) <= options.dataLimite!);
  } else if (modo === 'efetivo_em' && options?.dataLimite) {
    evs = evs.filter((e) => e.dataEfetivaConfirmacao <= options.dataLimite!);
  }
  const ordenados = sortConfirmacaoEventos(evs);
  const ultimo = ordenados.length > 0 ? ordenados[ordenados.length - 1] : null;
  return {
    estado: ultimo ? ultimo.novoEstado : 'nao_confirmado',
    ultimoEvento: ultimo,
    historico: ordenados,
  };
}

export function getParcelaSaldo(state: DemoState, parcela: Parcela) {
  const alocacoesAtivas = state.alocacoes.filter(
    (a) => a.parcelaId === parcela.id && a.estadoAlocacao === 'ativa'
  );
  const rawPrevistoCents = toCents(parcela.valorPrevisto);
  const valorPrevistoCents = Number.isSafeInteger(rawPrevistoCents)
    ? Math.max(0, rawPrevistoCents)
    : 0;
  const totalAlocadoConfirmadoCents = alocacoesAtivas.reduce((acc, a) => {
    const conf = getConfirmacaoPagamento(state, a.pagamentoId).estado;
    if (conf === 'nao_confirmado') return acc;
    const rawAlocCents = toCents(a.valorAlocado);
    const safeAlocCents = Number.isSafeInteger(rawAlocCents)
      ? Math.max(0, rawAlocCents)
      : 0;
    return acc + safeAlocCents;
  }, 0);
  const saldoRestanteCents = Math.max(
    0,
    valorPrevistoCents - totalAlocadoConfirmadoCents
  );
  return {
    alocacoesAtivas,
    totalAlocadoConfirmadoCents,
    saldoRestanteCents,
    totalAlocadoConfirmado: fromCents(totalAlocadoConfirmadoCents),
    saldoRestante: fromCents(saldoRestanteCents),
    quitada: saldoRestanteCents === 0,
    parcial: totalAlocadoConfirmadoCents > 0 && saldoRestanteCents > 0,
  };
}

export function getLiquidacaoAnalise(
  state: DemoState,
  liquidacao: LiquidacaoFinanceira
) {
  const pag = state.pagamentos.find((p) => p.id === liquidacao.pagamentoId);
  const valorBruto = pag ? pag.valorBruto : liquidacao.valorPrevisto;
  const eventosVinculados = state.eventosFinanceiros.filter(
    (ev) => ev.liquidacaoId === liquidacao.id && ev.estado === 'efetivado'
  );
  const debitosEfetivados = eventosVinculados
    .filter((e) => e.direcao === 'debito')
    .reduce((sum, e) => sum + e.valor, 0);
  const creditosEfetivados = eventosVinculados
    .filter((e) => e.direcao === 'credito')
    .reduce((sum, e) => sum + e.valor, 0);

  const valorEsperadoLiquido = Number(
    (valorBruto - debitosEfetivados + creditosEfetivados).toFixed(2)
  );
  const diferencaConciliacao =
    liquidacao.valorEfetivamenteLiquidado !== undefined
      ? Number(
          (valorEsperadoLiquido - liquidacao.valorEfetivamenteLiquidado).toFixed(2)
        )
      : 0;

  return {
    valorBruto,
    eventosVinculados,
    debitosEfetivados,
    creditosEfetivados,
    valorEsperadoLiquido,
    diferencaConciliacao,
  };
}

export interface MetricasFinanceirasPeriodo {
  periodo: string; // '2026-12' | '2026-11' | 'acumulado'
  dataReferencia: string;
  brutoDeclarado: number;
  brutoConfirmadoEvidencia: number;
  brutoCapturadoEletronicamente: number;
  brutoConfirmadoOuCapturado: number;
  estornosEfetivados: number;
  liquidoAposEstornos: number;
  chargebacksEfetivados: number;
  recuperacoesChargeback: number;
  posicaoAposReversoesERecuperacoes: number;
  liquidacoesEfetivadas: number;
  caixaDiretoDeclaradoDinheiro: number;
  recebiveisFuturos: number;
  liquidacoesVencidas: number;
}

export function calcularMetricasFinanceiras(
  state: DemoState,
  periodo: string // YYYY-MM ou 'acumulado'
): MetricasFinanceirasPeriodo {
  const inPeriod = (dateStr?: string) =>
    !dateStr
      ? false
      : periodo === 'acumulado'
        ? true
        : dateStr.startsWith(periodo);

  let brutoDeclarado = 0;
  let brutoConfirmadoEvidencia = 0;
  let brutoCapturadoEletronicamente = 0;
  let caixaDiretoDeclaradoDinheiro = 0;

  for (const pag of state.pagamentos) {
    if (!inPeriod(pag.dataEfetiva)) continue;
    const { estado } = getConfirmacaoPagamento(state, pag.id);
    // Faixas estritamente disjuntas (zero dupla contagem!)
    if (estado === 'declarado_profissional') {
      brutoDeclarado += pag.valorBruto;
      if (pag.meioPagamento === 'dinheiro') {
        caixaDiretoDeclaradoDinheiro += pag.valorBruto;
      }
    } else if (estado === 'confirmado_por_evidencia') {
      brutoConfirmadoEvidencia += pag.valorBruto;
    } else if (estado === 'transacao_capturada') {
      brutoCapturadoEletronicamente += pag.valorBruto;
    }
  }

  const brutoConfirmadoOuCapturado = Number(
    (brutoConfirmadoEvidencia + brutoCapturadoEletronicamente).toFixed(2)
  );

  // Reversões e recuperações apuradas pela dataEfetiva do próprio evento (sem reescrita retroativa)
  const eventosPeriodo = state.eventosFinanceiros.filter(
    (ev) => ev.estado === 'efetivado' && inPeriod(ev.dataEfetiva)
  );
  const estornosEfetivados = eventosPeriodo
    .filter((e) => e.natureza === 'estorno')
    .reduce((acc, e) => acc + e.valor, 0);
  const chargebacksEfetivados = eventosPeriodo
    .filter((e) => e.natureza === 'chargeback')
    .reduce((acc, e) => acc + e.valor, 0);
  const recuperacoesChargeback = eventosPeriodo
    .filter((e) => e.natureza === 'recuperacao_chargeback')
    .reduce((acc, e) => acc + e.valor, 0);

  const liquidoAposEstornos = Number(
    (brutoDeclarado + brutoConfirmadoOuCapturado - estornosEfetivados).toFixed(2)
  );
  const posicaoAposReversoesERecuperacoes = Number(
    (
      liquidoAposEstornos -
      chargebacksEfetivados +
      recuperacoesChargeback
    ).toFixed(2)
  );

  // Liquidações separadas por dataReferencia R
  const R = state.conta.dataReferencia;
  let liquidacoesEfetivadas = 0;
  let recebiveisFuturos = 0;
  let liquidacoesVencidas = 0;

  for (const liq of state.liquidacoes) {
    if (
      liq.estadoLiquidacao === 'liquidado_confirmado' ||
      liq.estadoLiquidacao === 'antecipado' ||
      liq.estadoLiquidacao === 'liquidado_com_divergencia'
    ) {
      if (inPeriod(liq.dataEfetiva)) {
        liquidacoesEfetivadas += liq.valorEfetivamenteLiquidado ?? 0;
      }
    } else if (
      liq.estadoLiquidacao === 'liquidacao_futura_programada' ||
      liq.estadoLiquidacao === 'aguardando_liquidacao'
    ) {
      if (liq.dataPrevista > R) {
        recebiveisFuturos += liq.valorPrevisto;
      } else {
        liquidacoesVencidas += liq.valorPrevisto;
      }
    }
  }

  return {
    periodo,
    dataReferencia: R,
    brutoDeclarado: Number(brutoDeclarado.toFixed(2)),
    brutoConfirmadoEvidencia: Number(brutoConfirmadoEvidencia.toFixed(2)),
    brutoCapturadoEletronicamente: Number(
      brutoCapturadoEletronicamente.toFixed(2)
    ),
    brutoConfirmadoOuCapturado,
    estornosEfetivados: Number(estornosEfetivados.toFixed(2)),
    liquidoAposEstornos,
    chargebacksEfetivados: Number(chargebacksEfetivados.toFixed(2)),
    recuperacoesChargeback: Number(recuperacoesChargeback.toFixed(2)),
    posicaoAposReversoesERecuperacoes,
    liquidacoesEfetivadas: Number(liquidacoesEfetivadas.toFixed(2)),
    caixaDiretoDeclaradoDinheiro: Number(caixaDiretoDeclaradoDinheiro.toFixed(2)),
    recebiveisFuturos: Number(recebiveisFuturos.toFixed(2)),
    liquidacoesVencidas: Number(liquidacoesVencidas.toFixed(2)),
  };
}

export interface ValidacaoFiscalItem {
  pagamentoId: string;
  beneficiarioNome: string;
  beneficiarioCpf: string;
  pagadorNome: string;
  pagadorCpf: string;
  dataPagamento: string;
  valorBruto: number;
  erros: string[];
  valido: boolean;
}

export function validarPagamentosFiscais(
  state: DemoState,
  periodo: string
): ValidacaoFiscalItem[] {
  const profPessoa = state.pessoas.find(
    (p) => p.id === state.emissor.pessoaId
  );
  const pagamentosPeriodo = state.pagamentos.filter((p) =>
    periodo === 'acumulado' ? true : p.dataEfetiva.startsWith(periodo)
  );

  return pagamentosPeriodo.map((pag) => {
    const conf = getConfirmacaoPagamento(state, pag.id).estado;
    const aloc = state.alocacoes.find(
      (a) => a.pagamentoId === pag.id && a.estadoAlocacao === 'ativa'
    );
    const parcela = aloc
      ? state.parcelas.find((pr) => pr.id === aloc.parcelaId)
      : undefined;
    const cob = parcela
      ? state.cobrancas.find((c) => c.id === parcela.cobrancaId)
      : undefined;
    const ben = cob
      ? state.pessoas.find((p) => p.id === cob.beneficiarioPessoaId)
      : undefined;
    const pagador = state.pessoas.find((p) => p.id === pag.pagadorPessoaId);

    const erros: string[] = [];
    if (conf === 'nao_confirmado') {
      erros.push('Pagamento não confirmado — não elegível para escrituração.');
    }
    if (!profPessoa?.cpf) {
      erros.push('CPF do prestador emissor ausente.');
    }
    if (!state.executante.codigoOcupacaoConfiguravel) {
      erros.push('Código de ocupação não configurado.');
    }
    if (!pagador?.cpf) {
      erros.push('CPF do pagador ausente.');
    }
    if (!ben?.cpf) {
      erros.push('CPF do beneficiário ausente.');
    }
    if (pag.valorBruto <= 0) {
      erros.push('Valor bruto inválido.');
    }

    return {
      pagamentoId: pag.id,
      beneficiarioNome: ben?.nome ?? 'Beneficiário não vinculado',
      beneficiarioCpf: ben?.cpf ?? '',
      pagadorNome: pagador?.nome ?? 'Pagador não vinculado',
      pagadorCpf: pagador?.cpf ?? '',
      dataPagamento: pag.dataEfetiva,
      valorBruto: pag.valorBruto,
      erros,
      valido: erros.length === 0,
    };
  });
}

export interface FechamentosIndependentes {
  financeiro: {
    status: 'Com divergência' | 'Em andamento' | 'Conciliado';
    tom: 'pink' | 'sun' | 'lime';
    detalhe: string;
    divergencias: number;
    parcelasVencidas: number;
    liquidacoesVencidasCount: number;
  };
  fiscal: {
    status:
      | 'Não aplicável ao perfil'
      | 'Pendências de validação'
      | 'Prévia fiscal pronta (Demo)'
      | 'Arquivo demonstrativo gerado (DEMO_NAO_IMPORTAR)';
    tom: 'sky' | 'peach' | 'lavender' | 'lime';
    detalhe: string;
    errosCount: number;
  };
  contabil: {
    status: string;
    tom: 'sky' | 'lavender' | 'peach' | 'lime';
    detalhe: string;
  };
  operacionais: {
    recibosAuxiliaresPreparados: number;
    solicitacoesPendentes: number;
  };
}

export function calcularFechamentosIndependentes(
  state: DemoState,
  periodo: string
): FechamentosIndependentes {
  const R = state.conta.dataReferencia;

  // 1. Fechamento Financeiro (somente o exigível por modalidade até R)
  const divergenciasLiq = state.liquidacoes.filter(
    (l) => l.estadoConciliacao === 'divergente'
  ).length;
  const reversoesNaoConciliadas = state.eventosFinanceiros.filter(
    (e) =>
      e.estado === 'efetivado' &&
      (e.natureza === 'estorno' ||
        e.natureza === 'chargeback' ||
        e.natureza === 'recuperacao_chargeback') &&
      !e.conciliado
  ).length;
  const totalDivergencias = divergenciasLiq + reversoesNaoConciliadas;

  const parcelasVencidas = state.parcelas.filter((par) => {
    const inScope =
      periodo === 'acumulado' ? true : par.vencimento.startsWith(periodo);
    if (!inScope || par.vencimento > R) return false;
    return !getParcelaSaldo(state, par).quitada;
  }).length;

  const liquidacoesVencidasCount = state.liquidacoes.filter(
    (l) =>
      (l.estadoLiquidacao === 'aguardando_liquidacao' ||
        l.estadoLiquidacao === 'liquidacao_futura_programada') &&
      l.dataPrevista <= R
  ).length;

  let finStatus: 'Com divergência' | 'Em andamento' | 'Conciliado' = 'Conciliado';
  let finTom: 'pink' | 'sun' | 'lime' = 'lime';
  let finDetalhe =
    'Liquidações exigíveis conciliadas; recebíveis futuros e dinheiro sem pendência artificial.';
  if (totalDivergencias > 0) {
    finStatus = 'Com divergência';
    finTom = 'pink';
    finDetalhe = `${totalDivergencias} divergência(s) de conciliação aguardando explicação ou ajuste.`;
  } else if (parcelasVencidas > 0 || liquidacoesVencidasCount > 0) {
    finStatus = 'Em andamento';
    finTom = 'sun';
    finDetalhe = `${parcelasVencidas} parcela(s) vencida(s) em aberto até ${formatDateBR(R)} e ${liquidacoesVencidasCount} liquidação(ões) vencida(s).`;
  }

  // 2. Regularização Fiscal (condicionada ao PrestadorEmissor)
  const validacoesFiscais = validarPagamentosFiscais(state, periodo);
  const errosFiscais = validacoesFiscais.filter((v) => !v.valido).length;
  const loteFiscalPeriodo = state.exportacaoLotes.find(
    (l) => l.tipoExportacao === 'fiscal' && l.periodo === periodo
  );

  let fiscStatus: FechamentosIndependentes['fiscal']['status'] =
    'Prévia fiscal pronta (Demo)';
  let fiscTom: FechamentosIndependentes['fiscal']['tom'] = 'lavender';
  let fiscDetalhe =
    'Pré-validação sem bloqueios; pronto para conferência visual (DEMO_NAO_IMPORTAR).';

  if (!state.emissor.elegivelReceitaSaude) {
    fiscStatus = 'Não aplicável ao perfil';
    fiscTom = 'sky';
    fiscDetalhe =
      'Perfil configurado fora da trilha demonstrativa do Receita Saúde / Carnê-Leão.';
  } else if (errosFiscais > 0) {
    fiscStatus = 'Pendências de validação';
    fiscTom = 'peach';
    fiscDetalhe = `${errosFiscais} lançamento(s) com inconsistência pré-exportação (CPF, ocupação ou confirmação).`;
  } else if (loteFiscalPeriodo?.estadoFiscalDemo === 'arquivo_demo_gerado') {
    fiscStatus = 'Arquivo demonstrativo gerado (DEMO_NAO_IMPORTAR)';
    fiscTom = 'lime';
    fiscDetalhe =
      'Arquivo demonstrativo gerado para visualização. Nunca substitui emissão ou retorno oficial.';
  }

  // 3. Prestação de Contas Contábil (EstadoExportacaoContabil)
  const lotesContabeisPeriodo = state.exportacaoLotes.filter(
    (l) => l.tipoExportacao === 'contabil' && l.periodo === periodo
  );
  const ultimoContabil =
    lotesContabeisPeriodo.length > 0
      ? lotesContabeisPeriodo[lotesContabeisPeriodo.length - 1]
      : null;

  let contStatus = 'Em organização';
  let contTom: FechamentosIndependentes['contabil']['tom'] = 'sky';
  let contDetalhe =
    'Movimentações do período em conferência para geração do pacote contábil.';

  if (ultimoContabil?.estadoContabil) {
    switch (ultimoContabil.estadoContabil) {
      case 'arquivo_gerado':
        contStatus = 'Pacote gerado (não enviado)';
        contTom = 'lavender';
        contDetalhe = `Gerado em ${ultimoContabil.perfilContabilNome} v${ultimoContabil.perfilContabilVersaoNumero}.`;
        break;
      case 'compartilhado':
        contStatus = 'Compartilhado (aguardando confirmação)';
        contTom = 'peach';
        contDetalhe =
          'Enviado ao escritório; compartilhamento não comprova recebimento nem importação no ERP.';
        break;
      case 'recebido_escritorio':
        contStatus = 'Recebido pelo escritório';
        contTom = 'sky';
        contDetalhe =
          'Recebimento confirmado pelo escritório; ainda sem confirmação de importação no ERP.';
        break;
      case 'importado_erp':
      case 'aceito':
      case 'conciliado':
        contStatus = 'Importado / Conciliado';
        contTom = 'lime';
        contDetalhe = 'Confirmação de importação/conciliação registrada para o lote.';
        break;
      case 'aceito_parcialmente':
      case 'rejeitado':
        contStatus = 'Rejeitado / Parcial';
        contTom = 'peach';
        contDetalhe = 'Retorno do escritório indica itens que exigem reprocessamento.';
        break;
    }
  }

  // 4. Operacionais independentes
  const recibosAuxiliaresPreparados = state.documentos.filter(
    (d) =>
      d.tipo === 'recibo_auxiliar' &&
      (d.estadoDocumento === 'auxiliar_preparado' ||
        d.estadoDocumento === 'auxiliar_revisado')
  ).length;

  const solicitacoesPendentes = state.solicitacoes.filter(
    (s) =>
      s.estadoSolicitacao === 'recebida' || s.estadoSolicitacao === 'em_revisao'
  ).length;

  return {
    financeiro: {
      status: finStatus,
      tom: finTom,
      detalhe: finDetalhe,
      divergencias: totalDivergencias,
      parcelasVencidas,
      liquidacoesVencidasCount,
    },
    fiscal: {
      status: fiscStatus,
      tom: fiscTom,
      detalhe: fiscDetalhe,
      errosCount: errosFiscais,
    },
    contabil: {
      status: contStatus,
      tom: contTom,
      detalhe: contDetalhe,
    },
    operacionais: {
      recibosAuxiliaresPreparados,
      solicitacoesPendentes,
    },
  };
}

export function buildFiscalDemoCSV(state: DemoState, periodo: string): string {
  const profPessoa = state.pessoas.find((p) => p.id === state.emissor.pessoaId);
  const validacoes = validarPagamentosFiscais(state, periodo).filter((v) => v.valido);
  const header = [
    'AVISO_LEIAUTE',
    'VERSAO_LEIAUTE_DEMO',
    'DATA_PAGAMENTO',
    'CPF_PRESTADOR_EMISSOR',
    'CODIGO_OCUPACAO_CONFIG',
    'CPF_PAGADOR',
    'CPF_BENEFICIARIO',
    'VALOR_BRUTO_RECEBIDO',
  ];
  const rows = validacoes.map((v) => [
    'DEMO_NAO_IMPORTAR_NO_CARNE_LEAO',
    'CARNE-LEAO-MODELO-DEMO-2026',
    v.dataPagamento,
    profPessoa?.cpf ?? '',
    state.executante.codigoOcupacaoConfiguravel,
    v.pagadorCpf,
    v.beneficiarioCpf,
    v.valorBruto.toFixed(2).replace('.', ','),
  ]);
  return [header, ...rows].map((r) => r.join(';')).join('\n');
}

export function buildContabilDemoCSV(
  state: DemoState,
  periodo: string,
  perfil: PerfilContabilVersionado
): string {
  const c = perfil.colunas;
  const headers: string[] = ['PERFIL_VERSAO', 'CONTA_RECEITA', 'CENTRO_CUSTO'];
  if (c.beneficiario) headers.push('BENEFICIARIO', 'CPF_BENEFICIARIO');
  if (c.pagador) headers.push('PAGADOR', 'CPF_PAGADOR');
  if (c.prestadorExecutante) headers.push('EXECUTANTE_REGISTRO', 'EMISSOR_NATUREZA');
  if (c.servicoESessoes) headers.push('SERVICO_ADMINISTRATIVO');
  if (c.datasPrestacaoEPagamento) headers.push('DATA_PAGAMENTO');
  if (c.meioEAdquirente) headers.push('MEIO_PAGAMENTO', 'NIVEL_CONFIRMACAO', 'ADQUIRENTE');
  if (c.bandeiraEParcelamento) headers.push('BANDEIRA', 'PARCELAS_CARTAO');
  if (c.taxasEAntecipacoes) headers.push('TAXAS_ADQUIRENCIA', 'CUSTO_ANTECIPACAO');
  if (c.liquidoPrevistoELiquidado)
    headers.push('VALOR_BRUTO', 'LIQUIDO_PREVISTO', 'EFETIVAMENTE_LIQUIDADO');
  if (c.estornosEChargebacks) headers.push('ESTORNOS_VINCULADOS', 'CHARGEBACKS');
  if (c.referenciaDocumento) headers.push('DOCUMENTO_AUXILIAR');

  const pagamentos = state.pagamentos.filter((p) =>
    periodo === 'acumulado' ? true : p.dataEfetiva.startsWith(periodo)
  );

  const rows = pagamentos.map((pag) => {
    const aloc = state.alocacoes.find(
      (a) => a.pagamentoId === pag.id && a.estadoAlocacao === 'ativa'
    );
    const par = aloc ? state.parcelas.find((pr) => pr.id === aloc.parcelaId) : undefined;
    const cob = par ? state.cobrancas.find((cb) => cb.id === par.cobrancaId) : undefined;
    const ben = cob ? state.pessoas.find((p) => p.id === cob.beneficiarioPessoaId) : undefined;
    const pagador = state.pessoas.find((p) => p.id === pag.pagadorPessoaId);
    const liq = state.liquidacoes.find((l) => l.pagamentoId === pag.id);
    const evs = state.eventosFinanceiros.filter(
      (e) => e.pagamentoId === pag.id && e.estado !== 'cancelado'
    );
    const taxa = evs
      .filter((e) => e.natureza === 'taxa_adquirencia')
      .reduce((s, e) => s + e.valor, 0);
    const antec = evs
      .filter((e) => e.natureza === 'custo_antecipacao')
      .reduce((s, e) => s + e.valor, 0);
    const estorno = evs
      .filter((e) => e.natureza === 'estorno' && e.estado === 'efetivado')
      .reduce((s, e) => s + e.valor, 0);
    const chb = evs
      .filter((e) => e.natureza === 'chargeback' && e.estado === 'efetivado')
      .reduce((s, e) => s + e.valor, 0);
    const doc = state.documentos.find((d) => d.pagamentoId === pag.id);
    const adq = state.adquirentes.find((a) => a.id === pag.adquirenteId);
    const conf = getConfirmacaoPagamento(state, pag.id).estado;

    const row: string[] = [
      `${perfil.nome} v${perfil.versao}`,
      perfil.planoContasReceita,
      perfil.centroCusto,
    ];
    if (c.beneficiario) row.push(ben?.nome ?? '', ben?.cpf ?? '');
    if (c.pagador) row.push(pagador?.nome ?? '', pagador?.cpf ?? '');
    if (c.prestadorExecutante)
      row.push(
        `${state.executante.conselho} ${state.executante.numeroRegistro}`,
        state.emissor.naturezaJuridica
      );
    if (c.servicoESessoes) row.push(cob?.descricao ?? 'Atendimento de saúde');
    if (c.datasPrestacaoEPagamento) row.push(pag.dataEfetiva);
    if (c.meioEAdquirente)
      row.push(getMeioLabel(pag.meioPagamento), getConfirmacaoLabel(conf), adq?.nome ?? '—');
    if (c.bandeiraEParcelamento)
      row.push(pag.bandeira ?? '—', String(pag.parcelasCartao ?? 1));
    if (c.taxasEAntecipacoes)
      row.push(taxa.toFixed(2).replace('.', ','), antec.toFixed(2).replace('.', ','));
    if (c.liquidoPrevistoELiquidado)
      row.push(
        pag.valorBruto.toFixed(2).replace('.', ','),
        (liq?.valorPrevisto ?? pag.valorBruto).toFixed(2).replace('.', ','),
        liq?.valorEfetivamenteLiquidado !== undefined
          ? liq.valorEfetivamenteLiquidado.toFixed(2).replace('.', ',')
          : 'A liquidar / N/A'
      );
    if (c.estornosEChargebacks)
      row.push(
        estorno.toFixed(2).replace('.', ','),
        chb.toFixed(2).replace('.', ',')
      );
    if (c.referenciaDocumento) row.push(doc?.numeroAuxiliar ?? 'Sem recibo auxiliar');
    return row;
  });

  return [headers, ...rows].map((r) => r.join(';')).join('\n');
}

export function triggerCSVDownload(filename: string, csvContent: string) {
  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
