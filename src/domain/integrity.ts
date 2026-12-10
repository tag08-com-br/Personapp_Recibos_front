import {
  findPessoaByNormalizedCpf,
  formatCpf,
  isSameNormalizedCpf,
  validateCpf,
} from './cpf';
import {
  fromCents,
  getConfirmacaoPagamento,
  getParcelaSaldo,
  normalizePositiveMonetaryValue,
  toCents,
} from './engines';
import {
  collectExistingEntityIds,
  defaultEntityIdGenerator,
  generateNextAuxiliaryNumber,
  generatePatientLinkToken,
  type EntityIdGenerator,
} from './ids';
import type {
  ConfigAdquirente,
  DemoState,
  Documento,
  EstadoConfirmacaoPagamento,
  EventoConfirmacaoPagamento,
  LiquidacaoFinanceira,
  MeioPagamento,
  Pagamento,
  Pessoa,
  SolicitacaoPaciente,
} from './types';

export type DomainErrorCode =
  | 'VALOR_INVALIDO'
  | 'BENEFICIARIO_OBRIGATORIO'
  | 'PAGADOR_OBRIGATORIO'
  | 'PESSOA_INEXISTENTE'
  | 'CPF_INVALIDO'
  | 'CPF_DUPLICADO'
  | 'PARCELA_INEXISTENTE'
  | 'COBRANCA_INEXISTENTE'
  | 'BENEFICIARIO_DIVERGENTE_PARCELA'
  | 'PARCELA_QUITADA'
  | 'SUPERALOCACAO_PARCELA'
  | 'ADQUIRENTE_INVALIDA';

export type DomainResult<T> =
  | {
      ok: true;
      data: T;
      nextState: DemoState;
    }
  | {
      ok: false;
      code: DomainErrorCode;
      message: string;
      existingPessoa?: Pessoa;
    };

export interface CriarReciboGuiadoInput {
  beneficiarioExistenteId?: string;
  novoBeneficiario?: {
    nome: string;
    cpf: string;
    email?: string;
    telefone?: string;
  };
  pagadorIgualBeneficiario: boolean;
  pagadorExistenteId?: string;
  novoPagador?: { nome: string; cpf: string };
  parcelaExistenteId?: string;
  planoId?: string;
  descricaoServico: string;
  dataPrestacao: string;
  duracaoMinutos?: number;
  dataPagamento: string;
  valorBruto: number;
  meioPagamento: MeioPagamento;
  nivelConfirmacao: Exclude<EstadoConfirmacaoPagamento, 'nao_confirmado'>;
  evidenciaRef?: string;
  adquirenteId?: string;
  bandeira?: string;
  parcelasCartao?: number;
  antecipado?: boolean;
}

export interface RegistrarPagamentoEmParcelaInput {
  parcelaId: string;
  pagadorPessoaId: string;
  valorBruto: number;
  dataEfetiva: string;
  meioPagamento: MeioPagamento;
  nivelConfirmacao: Exclude<EstadoConfirmacaoPagamento, 'nao_confirmado'>;
  evidenciaRef?: string;
  adquirenteId?: string;
  bandeira?: string;
}

export interface DomainExecutionOptions {
  idGenerator?: EntityIdGenerator;
  nowIso?: string;
  allowKnownDemoSyntheticCpf?: boolean;
}

/**
 * Origem canônica única do nome do profissional responsável (RSK-05).
 * Nunca retorna literal fixo no código.
 */
export function getResponsavelProfissionalNome(state: DemoState): string {
  const pessoa = state.pessoas.find((p) => p.id === state.executante.pessoaId);
  const nome = pessoa?.nome?.trim();
  return nome && nome.length > 0 ? nome : 'Profissional responsável';
}

export function getDefaultAdquirente(
  adquirentes: readonly ConfigAdquirente[]
): ConfigAdquirente | undefined {
  return adquirentes[0];
}

export function resolveAdquirente(
  adquirentes: readonly ConfigAdquirente[],
  adquirenteId?: string
): ConfigAdquirente | undefined {
  if (!adquirenteId) return undefined;
  return adquirentes.find((a) => a.id === adquirenteId);
}

export function isMeioCartao(meio: MeioPagamento): boolean {
  return meio === 'cartao_credito' || meio === 'cartao_debito';
}

/**
 * Valida se uma parcela pertence à cobrança do beneficiário indicado e possui saldo aberto (AUD-A02 / AUD-A01).
 */
export function validateParcelaForBeneficiario(
  state: DemoState,
  parcelaId: string,
  beneficiarioPessoaId?: string
):
  | {
      ok: true;
      parcela: DemoState['parcelas'][number];
      cobranca: DemoState['cobrancas'][number];
      saldo: ReturnType<typeof getParcelaSaldo>;
    }
  | { ok: false; code: DomainErrorCode; message: string } {
  const parcela = state.parcelas.find((p) => p.id === parcelaId);
  if (!parcela) {
    return {
      ok: false,
      code: 'PARCELA_INEXISTENTE',
      message: 'A parcela informada não existe na base atual.',
    };
  }

  const cobranca = state.cobrancas.find(
    (c) => c.id === parcela.cobrancaId && c.contaId === state.conta.id
  );
  if (!cobranca) {
    return {
      ok: false,
      code: 'COBRANCA_INEXISTENTE',
      message: 'A cobrança vinculada à parcela informada não foi encontrada nesta conta.',
    };
  }

  if (!beneficiarioPessoaId || cobranca.beneficiarioPessoaId !== beneficiarioPessoaId) {
    return {
      ok: false,
      code: 'BENEFICIARIO_DIVERGENTE_PARCELA',
      message:
        'A parcela selecionada pertence a outro beneficiário. Limpe o vínculo ou selecione uma parcela compatível.',
    };
  }

  const saldo = getParcelaSaldo(state, parcela);
  if (saldo.quitada || saldo.saldoRestanteCents <= 0) {
    return {
      ok: false,
      code: 'PARCELA_QUITADA',
      message: 'A parcela selecionada já está quitada e não possui saldo restante para alocação.',
    };
  }

  return { ok: true, parcela, cobranca, saldo };
}

/**
 * Operação de domínio atômica para preparar recibo guiado (AUD-A01, AUD-A02, AUD-A03, AUD-B03, RSK-03, RSK-05).
 *
 * Em qualquer rejeição, retorna `{ ok: false, code, message }` sem produzir nenhuma
 * entidade nem mutação parcial de estado.
 */
export function executeCriarReciboGuiado(
  state: DemoState,
  input: CriarReciboGuiadoInput,
  options: DomainExecutionOptions = {}
): DomainResult<Documento> {
  // 1. Normalização monetária em centavos antes de qualquer validação ou persistência (REC-F1-COR-01.1)
  const moneyCheck = normalizePositiveMonetaryValue(input.valorBruto);
  if (!moneyCheck.ok) {
    return {
      ok: false,
      code: 'VALOR_INVALIDO',
      message: moneyCheck.message,
    };
  }

  const valorBruto = moneyCheck.value;
  const valorBrutoCents = moneyCheck.cents;
  const idGen = options.idGenerator ?? defaultEntityIdGenerator;
  const nowIso = options.nowIso ?? new Date().toISOString();
  const allowKnownDemoSynthetic = options.allowKnownDemoSyntheticCpf ?? false;
  const existingIds = collectExistingEntityIds(state);

  const registerId = (prefix: Parameters<EntityIdGenerator['next']>[0]) => {
    const id = idGen.next(prefix, existingIds);
    existingIds.add(id);
    return id;
  };

  // 2. Validar e resolver Beneficiário sem mutar estado ainda (AUD-A03)
  let beneficiarioId: string;
  let novoBeneficiarioEntity: Pessoa | null = null;

  if (input.beneficiarioExistenteId) {
    const ben = state.pessoas.find(
      (p) => p.id === input.beneficiarioExistenteId && p.contaId === state.conta.id
    );
    if (!ben) {
      return {
        ok: false,
        code: 'PESSOA_INEXISTENTE',
        message: 'O beneficiário selecionado não foi encontrado no cadastro da conta.',
      };
    }
    beneficiarioId = ben.id;
  } else if (input.novoBeneficiario) {
    const nome = input.novoBeneficiario.nome.trim();
    if (nome.length < 3) {
      return {
        ok: false,
        code: 'BENEFICIARIO_OBRIGATORIO',
        message: 'Informe o nome completo do novo beneficiário (mínimo 3 caracteres).',
      };
    }

    // Checa duplicidade normalizada na Conta antes de qualquer criação
    const duplicado = findPessoaByNormalizedCpf(
      state.pessoas,
      state.conta.id,
      input.novoBeneficiario.cpf
    );
    if (duplicado) {
      return {
        ok: false,
        code: 'CPF_DUPLICADO',
        message: `Já existe uma pessoa cadastrada nesta conta com este CPF (${duplicado.nome}). Reutilize o cadastro existente em vez de duplicar.`,
        existingPessoa: duplicado,
      };
    }

    const cpfCheck = validateCpf(input.novoBeneficiario.cpf, {
      allowKnownDemoSynthetic,
    });
    if (!cpfCheck.valid) {
      return {
        ok: false,
        code: 'CPF_INVALIDO',
        message: cpfCheck.error ?? 'CPF do beneficiário inválido.',
      };
    }

    beneficiarioId = registerId('pes');
    novoBeneficiarioEntity = {
      id: beneficiarioId,
      contaId: state.conta.id,
      nome,
      cpf: cpfCheck.formatted,
      email: input.novoBeneficiario.email?.trim() || undefined,
      telefone: input.novoBeneficiario.telefone?.trim() || undefined,
      confirmadoEm: input.dataPagamento,
    };
  } else {
    return {
      ok: false,
      code: 'BENEFICIARIO_OBRIGATORIO',
      message: 'Selecione um beneficiário cadastrado ou informe os dados de uma nova pessoa.',
    };
  }

  // 3. Validar e resolver Pagador sem mutar estado ainda (AUD-A03)
  let pagadorId: string;
  let novoPagadorEntity: Pessoa | null = null;

  if (input.pagadorIgualBeneficiario) {
    pagadorId = beneficiarioId;
  } else if (input.pagadorExistenteId) {
    const pag = state.pessoas.find(
      (p) => p.id === input.pagadorExistenteId && p.contaId === state.conta.id
    );
    if (!pag) {
      return {
        ok: false,
        code: 'PESSOA_INEXISTENTE',
        message: 'O pagador selecionado não foi encontrado no cadastro da conta.',
      };
    }
    pagadorId = pag.id;
  } else if (input.novoPagador) {
    const nome = input.novoPagador.nome.trim();
    if (nome.length < 3) {
      return {
        ok: false,
        code: 'PAGADOR_OBRIGATORIO',
        message: 'Informe o nome completo do novo pagador (mínimo 3 caracteres).',
      };
    }

    const duplicadoConta = findPessoaByNormalizedCpf(
      state.pessoas,
      state.conta.id,
      input.novoPagador.cpf
    );
    if (duplicadoConta) {
      return {
        ok: false,
        code: 'CPF_DUPLICADO',
        message: `Já existe uma pessoa cadastrada nesta conta com o CPF informado para o pagador (${duplicadoConta.nome}). Reutilize o cadastro existente.`,
        existingPessoa: duplicadoConta,
      };
    }

    if (
      novoBeneficiarioEntity &&
      isSameNormalizedCpf(novoBeneficiarioEntity.cpf, input.novoPagador.cpf)
    ) {
      return {
        ok: false,
        code: 'CPF_DUPLICADO',
        message:
          'O CPF do novo pagador é igual ao CPF do novo beneficiário. Se for a mesma pessoa, marque que o próprio paciente realizou o pagamento.',
        existingPessoa: novoBeneficiarioEntity,
      };
    }

    const cpfCheck = validateCpf(input.novoPagador.cpf, {
      allowKnownDemoSynthetic,
    });
    if (!cpfCheck.valid) {
      return {
        ok: false,
        code: 'CPF_INVALIDO',
        message: cpfCheck.error ?? 'CPF do pagador inválido.',
      };
    }

    pagadorId = registerId('pes');
    novoPagadorEntity = {
      id: pagadorId,
      contaId: state.conta.id,
      nome,
      cpf: formatCpf(cpfCheck.normalized),
      confirmadoEm: input.dataPagamento,
    };
  } else {
    return {
      ok: false,
      code: 'PAGADOR_OBRIGATORIO',
      message: 'Selecione um pagador cadastrado ou informe os dados do novo pagador.',
    };
  }

  // 4. Validar vínculo de Parcela -> Cobrança -> Beneficiário e saldo disponível (AUD-A01 & AUD-A02)
  let linkedCobrancaPlanoId: string | undefined = input.planoId;
  if (input.parcelaExistenteId) {
    // Nova pessoa jamais pode herdar parcela de outro beneficiário já cadastrado
    const parcelaCheck = validateParcelaForBeneficiario(
      state,
      input.parcelaExistenteId,
      input.beneficiarioExistenteId
    );
    if (!parcelaCheck.ok) {
      return parcelaCheck;
    }

    if (valorBrutoCents > parcelaCheck.saldo.saldoRestanteCents) {
      return {
        ok: false,
        code: 'SUPERALOCACAO_PARCELA',
        message: `O valor informado (R$ ${valorBruto.toFixed(2)}) excede o saldo restante da parcela selecionada (R$ ${parcelaCheck.saldo.saldoRestante.toFixed(2)}).`,
      };
    }

    linkedCobrancaPlanoId = parcelaCheck.cobranca.planoId;
  }

  // 5. Validar referência de Adquirente para meios de cartão (AUD-A03)
  const isCartao = isMeioCartao(input.meioPagamento);
  const adq = isCartao
    ? resolveAdquirente(state.adquirentes, input.adquirenteId)
    : undefined;

  if (isCartao && !adq) {
    return {
      ok: false,
      code: 'ADQUIRENTE_INVALIDA',
      message:
        'Selecione uma adquirente válida cadastrada na conta para pagamentos em cartão.',
    };
  }

  // --- A partir daqui, todas as invariantes foram validadas; construir o próximo estado atomicamente ---
  const nextPessoas = [...state.pessoas];
  if (novoBeneficiarioEntity) nextPessoas.push(novoBeneficiarioEntity);
  if (novoPagadorEntity) nextPessoas.push(novoPagadorEntity);

  const nextCobrancas = [...state.cobrancas];
  const nextParcelas = [...state.parcelas];
  let parcelaId = input.parcelaExistenteId;

  if (!parcelaId) {
    const cobId = registerId('cob');
    parcelaId = registerId('par');
    nextCobrancas.push({
      id: cobId,
      contaId: state.conta.id,
      planoId: input.planoId,
      prestadorEmissorId: state.emissor.id,
      beneficiarioPessoaId: beneficiarioId,
      pagadorPrevistoPessoaId: pagadorId,
      descricao: input.descricaoServico,
      valorContratado: valorBruto,
      criadaEm: input.dataPrestacao,
    });
    nextParcelas.push({
      id: parcelaId,
      cobrancaId: cobId,
      numero: 1,
      totalParcelas: 1,
      vencimento: input.dataPagamento,
      valorPrevisto: valorBruto,
    });
  }

  const pagamentoId = registerId('pag');
  const novoPagamento: Pagamento = {
    id: pagamentoId,
    contaId: state.conta.id,
    pagadorPessoaId: pagadorId,
    dataEfetiva: input.dataPagamento,
    valorBruto,
    meioPagamento: input.meioPagamento,
    adquirenteId: isCartao ? adq!.id : undefined,
    bandeira: isCartao ? input.bandeira : undefined,
    parcelasCartao:
      input.meioPagamento === 'cartao_credito' ? input.parcelasCartao : undefined,
    identificadorTransacao: input.evidenciaRef || undefined,
  };

  const responsavelNome = getResponsavelProfissionalNome(state);

  const novoEvConf = {
    id: registerId('evc'),
    pagamentoId,
    sequenciaEvento: 1,
    estadoAnterior: 'nao_confirmado' as const,
    novoEstado: input.nivelConfirmacao,
    dataEfetivaConfirmacao: input.dataPagamento,
    registradoEm: nowIso,
    usuarioResponsavel: responsavelNome,
    origemConfirmacao:
      input.meioPagamento === 'dinheiro'
        ? 'Declaração do profissional no fluxo guiado'
        : isCartao
          ? 'Captura eletrônica informada no fluxo guiado'
          : 'Evidência informada no fluxo guiado',
    evidenciaRef: input.evidenciaRef || undefined,
  };

  const novaAlocacao = {
    id: registerId('alo'),
    pagamentoId,
    parcelaId,
    valorAlocado: valorBruto,
    dataAlocacao: input.dataPagamento,
    estadoAlocacao: 'ativa' as const,
  };

  const nextEventosFin = [...state.eventosFinanceiros];
  const liqId = registerId('liq');
  let novaLiq: LiquidacaoFinanceira;

  if (input.meioPagamento === 'dinheiro') {
    novaLiq = {
      id: liqId,
      pagamentoId,
      dataPrevista: input.dataPagamento,
      valorPrevisto: valorBruto,
      estadoLiquidacao: 'nao_aplicavel',
      estadoConciliacao: 'nao_exigivel',
    };
  } else if (
    input.meioPagamento === 'pix' ||
    input.meioPagamento === 'transferencia'
  ) {
    novaLiq = {
      id: liqId,
      pagamentoId,
      dataPrevista: input.dataPagamento,
      dataEfetiva: input.dataPagamento,
      valorPrevisto: valorBruto,
      valorEfetivamenteLiquidado: valorBruto,
      estadoLiquidacao: 'liquidado_confirmado',
      estadoConciliacao: 'conciliado',
      evidenciaRef: input.evidenciaRef || undefined,
    };
  } else {
    const adquirente = adq!;
    const pctTaxa =
      input.meioPagamento === 'cartao_debito'
        ? adquirente.taxaDebitoPct
        : (input.parcelasCartao ?? 1) > 1
          ? adquirente.taxaCreditoParceladoPct
          : adquirente.taxaCreditoAvistaPct;
    const taxaCents = toCents((valorBruto * pctTaxa) / 100);
    const antecCents = input.antecipado
      ? toCents((valorBruto * adquirente.taxaAntecipacaoMensalPct) / 100)
      : 0;
    const valorTaxa = fromCents(taxaCents);
    const valorAntec = fromCents(antecCents);
    const liquidoPrevisto = fromCents(
      Math.max(0, valorBrutoCents - taxaCents - antecCents)
    );

    const baseDate = new Date(`${input.dataPagamento}T12:00:00`);
    const dias = input.antecipado
      ? 2
      : input.meioPagamento === 'cartao_debito'
        ? adquirente.prazoDebitoDias
        : adquirente.prazoCreditoDias;
    baseDate.setDate(baseDate.getDate() + dias);
    const dataPrevista = baseDate.toISOString().slice(0, 10);

    nextEventosFin.push({
      id: registerId('evf'),
      pagamentoId,
      liquidacaoId: liqId,
      natureza: 'taxa_adquirencia',
      direcao: 'debito',
      valor: valorTaxa,
      dataEfetiva: dataPrevista,
      estado: 'estimado',
      referencia: `${adquirente.nome} (${pctTaxa.toFixed(2)}% estimado)`,
      origem: 'Tabela comercial configurada',
      conciliado: false,
    });

    if (valorAntec > 0) {
      nextEventosFin.push({
        id: registerId('evf'),
        pagamentoId,
        liquidacaoId: liqId,
        natureza: 'custo_antecipacao',
        direcao: 'debito',
        valor: valorAntec,
        dataEfetiva: dataPrevista,
        estado: 'estimado',
        referencia: `Antecipação estimada (${adquirente.taxaAntecipacaoMensalPct}%)`,
        origem: 'Tabela comercial configurada',
        conciliado: false,
      });
    }

    novaLiq = {
      id: liqId,
      pagamentoId,
      dataPrevista,
      valorPrevisto: liquidoPrevisto,
      estadoLiquidacao: 'liquidacao_futura_programada',
      estadoConciliacao: 'pendente',
    };
  }

  const anoReferencia = /^\d{4}/.test(input.dataPagamento)
    ? input.dataPagamento.slice(0, 4)
    : state.conta.dataReferencia.slice(0, 4);

  const auxNum = generateNextAuxiliaryNumber({
    documentos: state.documentos,
    contaId: state.conta.id,
    year: anoReferencia,
    historicoPorAno: state.conta.ultimoSequencialAuxiliarPorAno,
  });

  const novoDocumento: Documento = {
    id: registerId('doc'),
    contaId: state.conta.id,
    numeroAuxiliar: auxNum.numeroAuxiliar,
    tipo: 'recibo_auxiliar',
    estadoDocumento: 'auxiliar_preparado',
    prestadorEmissorId: state.emissor.id,
    profissionalExecutanteId: state.executante.id,
    vinculoAtuacaoId: state.vinculoAtuacao.id,
    beneficiarioPessoaId: beneficiarioId,
    pagadorPessoaId: pagadorId,
    pagamentoId,
    planoId: linkedCobrancaPlanoId,
    sessaoIds: [],
    descricaoServico: input.descricaoServico,
    dataPrestacao: input.dataPrestacao,
    dataPagamento: input.dataPagamento,
    valorBruto,
    meioPagamento: input.meioPagamento,
    criadoEm: nowIso,
  };

  const nextState: DemoState = {
    ...state,
    conta: {
      ...state.conta,
      ultimoSequencialAuxiliarPorAno: auxNum.updatedHistoricoPorAno,
    },
    pessoas: nextPessoas,
    cobrancas: nextCobrancas,
    parcelas: nextParcelas,
    pagamentos: [novoPagamento, ...state.pagamentos],
    eventosConfirmacao: [...state.eventosConfirmacao, novoEvConf],
    alocacoes: [...state.alocacoes, novaAlocacao],
    liquidacoes: [...state.liquidacoes, novaLiq],
    eventosFinanceiros: nextEventosFin,
    documentos: [novoDocumento, ...state.documentos],
  };

  return {
    ok: true,
    data: novoDocumento,
    nextState,
  };
}

/**
 * Operação de domínio atômica para alocação direta de pagamento em parcela (AUD-A01, AUD-A03, RSK-03, RSK-05).
 */
export function executeRegistrarPagamentoEmParcela(
  state: DemoState,
  input: RegistrarPagamentoEmParcelaInput,
  options: DomainExecutionOptions = {}
): DomainResult<Pagamento> {
  const moneyCheck = normalizePositiveMonetaryValue(input.valorBruto);
  if (!moneyCheck.ok) {
    return {
      ok: false,
      code: 'VALOR_INVALIDO',
      message: moneyCheck.message,
    };
  }

  const valorBruto = moneyCheck.value;
  const valorBrutoCents = moneyCheck.cents;
  const parcela = state.parcelas.find((p) => p.id === input.parcelaId);
  if (!parcela) {
    return {
      ok: false,
      code: 'PARCELA_INEXISTENTE',
      message: 'Parcela não encontrada para alocação de pagamento.',
    };
  }

  const cobranca = state.cobrancas.find(
    (c) => c.id === parcela.cobrancaId && c.contaId === state.conta.id
  );
  if (!cobranca) {
    return {
      ok: false,
      code: 'COBRANCA_INEXISTENTE',
      message: 'Cobrança vinculada à parcela não encontrada na conta.',
    };
  }

  const pagador = state.pessoas.find(
    (p) => p.id === input.pagadorPessoaId && p.contaId === state.conta.id
  );
  if (!pagador) {
    return {
      ok: false,
      code: 'PESSOA_INEXISTENTE',
      message: 'Pagador informado não encontrado no cadastro da conta.',
    };
  }

  const saldoInfo = getParcelaSaldo(state, parcela);
  if (saldoInfo.quitada || saldoInfo.saldoRestanteCents <= 0) {
    return {
      ok: false,
      code: 'PARCELA_QUITADA',
      message: 'A parcela já está quitada (saldo restante R$ 0,00).',
    };
  }

  if (valorBrutoCents > saldoInfo.saldoRestanteCents) {
    return {
      ok: false,
      code: 'SUPERALOCACAO_PARCELA',
      message: `Valor deve ser igual ou superior a R$ 0,01 e não exceder o saldo restante da parcela (R$ ${saldoInfo.saldoRestante.toFixed(2)}).`,
    };
  }

  const isCartao = isMeioCartao(input.meioPagamento);
  const adq = isCartao
    ? input.adquirenteId
      ? resolveAdquirente(state.adquirentes, input.adquirenteId)
      : getDefaultAdquirente(state.adquirentes)
    : undefined;

  if (isCartao && !adq) {
    return {
      ok: false,
      code: 'ADQUIRENTE_INVALIDA',
      message: 'Nenhuma adquirente válida disponível para registrar pagamento em cartão.',
    };
  }

  const idGen = options.idGenerator ?? defaultEntityIdGenerator;
  const nowIso = options.nowIso ?? new Date().toISOString();
  const existingIds = collectExistingEntityIds(state);
  const registerId = (prefix: Parameters<EntityIdGenerator['next']>[0]) => {
    const id = idGen.next(prefix, existingIds);
    existingIds.add(id);
    return id;
  };

  const pagamentoId = registerId('pag');
  const novoPag: Pagamento = {
    id: pagamentoId,
    contaId: state.conta.id,
    pagadorPessoaId: pagador.id,
    dataEfetiva: input.dataEfetiva,
    valorBruto,
    meioPagamento: input.meioPagamento,
    adquirenteId: isCartao ? adq!.id : undefined,
    bandeira: isCartao ? input.bandeira : undefined,
    identificadorTransacao: input.evidenciaRef || undefined,
  };

  const responsavelNome = getResponsavelProfissionalNome(state);

  const novoEvConf = {
    id: registerId('evc'),
    pagamentoId,
    sequenciaEvento: 1,
    estadoAnterior: 'nao_confirmado' as const,
    novoEstado: input.nivelConfirmacao,
    dataEfetivaConfirmacao: input.dataEfetiva,
    registradoEm: nowIso,
    usuarioResponsavel: responsavelNome,
    origemConfirmacao:
      input.meioPagamento === 'dinheiro'
        ? 'Declaração registrada na parcela'
        : 'Confirmação registrada na parcela',
    evidenciaRef: input.evidenciaRef || undefined,
  };

  const novaAloc = {
    id: registerId('alo'),
    pagamentoId,
    parcelaId: parcela.id,
    valorAlocado: valorBruto,
    dataAlocacao: input.dataEfetiva,
    estadoAlocacao: 'ativa' as const,
  };

  const liqId = registerId('liq');
  const novaLiq: LiquidacaoFinanceira =
    input.meioPagamento === 'dinheiro'
      ? {
          id: liqId,
          pagamentoId,
          dataPrevista: input.dataEfetiva,
          valorPrevisto: valorBruto,
          estadoLiquidacao: 'nao_aplicavel',
          estadoConciliacao: 'nao_exigivel',
        }
      : input.meioPagamento === 'cartao_credito'
        ? {
            id: liqId,
            pagamentoId,
            dataPrevista: '2027-01-10',
            valorPrevisto: fromCents(toCents(valorBruto * 0.9651)),
            estadoLiquidacao: 'liquidacao_futura_programada',
            estadoConciliacao: 'pendente',
          }
        : {
            id: liqId,
            pagamentoId,
            dataPrevista: input.dataEfetiva,
            dataEfetiva: input.dataEfetiva,
            valorPrevisto: valorBruto,
            valorEfetivamenteLiquidado: valorBruto,
            estadoLiquidacao: 'liquidado_confirmado',
            estadoConciliacao: 'conciliado',
            evidenciaRef: input.evidenciaRef || undefined,
          };

  const nextState: DemoState = {
    ...state,
    pagamentos: [novoPag, ...state.pagamentos],
    eventosConfirmacao: [...state.eventosConfirmacao, novoEvConf],
    alocacoes: [...state.alocacoes, novaAloc],
    liquidacoes: [...state.liquidacoes, novaLiq],
  };

  return {
    ok: true,
    data: novoPag,
    nextState,
  };
}

export interface UpdatePerfilDemoPatch {
  nome?: string;
  tipoProfissional?: string;
  conselho?: string;
  numeroRegistro?: string;
  ufRegistro?: string;
  especialidade?: string;
  codigoOcupacaoConfiguravel?: string;
  cnpjCadastral?: string;
  elegivelReceitaSaude?: boolean;
}

/**
 * Atualiza o perfil do profissional executante/emissor sem reescrever
 * registros históricos anteriores (RSK-05).
 */
export function executeUpdatePerfilDemo(
  state: DemoState,
  patch: UpdatePerfilDemoPatch
): DemoState {
  return {
    ...state,
    pessoas: state.pessoas.map((p) =>
      p.id === state.executante.pessoaId
        ? {
            ...p,
            nome: patch.nome ?? p.nome,
            cnpjCadastral:
              patch.cnpjCadastral !== undefined
                ? patch.cnpjCadastral
                : p.cnpjCadastral,
          }
        : p
    ),
    executante: {
      ...state.executante,
      tipoProfissional: patch.tipoProfissional ?? state.executante.tipoProfissional,
      conselho: patch.conselho ?? state.executante.conselho,
      numeroRegistro: patch.numeroRegistro ?? state.executante.numeroRegistro,
      ufRegistro: patch.ufRegistro ?? state.executante.ufRegistro,
      especialidade: patch.especialidade ?? state.executante.especialidade,
      codigoOcupacaoConfiguravel:
        patch.codigoOcupacaoConfiguravel ??
        state.executante.codigoOcupacaoConfiguravel,
    },
    emissor: {
      ...state.emissor,
      elegivelReceitaSaude:
        patch.elegivelReceitaSaude !== undefined
          ? patch.elegivelReceitaSaude
          : state.emissor.elegivelReceitaSaude,
    },
  };
}

export function executeRegistrarEventoConfirmacao(
  state: DemoState,
  input: {
    pagamentoId: string;
    novoEstado: EstadoConfirmacaoPagamento;
    dataEfetivaConfirmacao: string;
    origemConfirmacao: string;
    evidenciaRef?: string;
    justificativaRetificacao?: string;
  },
  options: DomainExecutionOptions = {}
): { evento: EventoConfirmacaoPagamento; nextState: DemoState } {
  const idGen = options.idGenerator ?? defaultEntityIdGenerator;
  const nowIso = options.nowIso ?? new Date().toISOString();
  const existingIds = collectExistingEntityIds(state);
  const atual = getConfirmacaoPagamento(state, input.pagamentoId);
  const nextSeq = atual.historico.length + 1;

  const evento: EventoConfirmacaoPagamento = {
    id: idGen.next('evc', existingIds),
    pagamentoId: input.pagamentoId,
    sequenciaEvento: nextSeq,
    estadoAnterior: atual.estado,
    novoEstado: input.novoEstado,
    dataEfetivaConfirmacao: input.dataEfetivaConfirmacao,
    registradoEm: nowIso,
    usuarioResponsavel: getResponsavelProfissionalNome(state),
    origemConfirmacao: input.origemConfirmacao,
    evidenciaRef: input.evidenciaRef || undefined,
    justificativaRetificacao: input.justificativaRetificacao || undefined,
  };

  return {
    evento,
    nextState: {
      ...state,
      eventosConfirmacao: [...state.eventosConfirmacao, evento],
    },
  };
}

export function executeCriarSolicitacaoLink(
  state: DemoState,
  beneficiarioPessoaId?: string,
  options: DomainExecutionOptions = {}
): { solicitacao: SolicitacaoPaciente; nextState: DemoState } {
  const idGen = options.idGenerator ?? defaultEntityIdGenerator;
  const nowIso = options.nowIso ?? new Date().toISOString();
  const existingIds = collectExistingEntityIds(state);
  const existingTokens = new Set(state.solicitacoes.map((s) => s.tokenSeguro));
  const tokenSeguro = generatePatientLinkToken(existingTokens);

  const solicitacao: SolicitacaoPaciente = {
    id: idGen.next('sol', existingIds),
    contaId: state.conta.id,
    profissionalExecutanteId: state.executante.id,
    beneficiarioPessoaId,
    tokenSeguro,
    criadaEm: nowIso,
    expiraEm: '2026-12-17T23:59:00-03:00',
    estadoSolicitacao: 'enviada',
    origemInformacao: 'Link individual gerado na demonstração (mesmo navegador)',
    historicoRevisao: [
      {
        em: nowIso,
        acao: 'Solicitação criada com token opaco (sem PII na URL)',
        responsavel: getResponsavelProfissionalNome(state),
      },
    ],
  };

  return {
    solicitacao,
    nextState: {
      ...state,
      solicitacoes: [solicitacao, ...state.solicitacoes],
    },
  };
}

export function executeAtualizarEstadoSolicitacao(
  state: DemoState,
  solicitacaoId: string,
  novoEstado: 'dados_confirmados' | 'devolvida_ajuste' | 'revogada',
  nota?: string,
  options: DomainExecutionOptions = {}
): DemoState {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const responsavel = getResponsavelProfissionalNome(state);

  return {
    ...state,
    solicitacoes: state.solicitacoes.map((s) =>
      s.id === solicitacaoId
        ? {
            ...s,
            estadoSolicitacao: novoEstado,
            revogadaEm: novoEstado === 'revogada' ? nowIso : s.revogadaEm,
            historicoRevisao: [
              ...s.historicoRevisao,
              {
                em: nowIso,
                acao:
                  novoEstado === 'dados_confirmados'
                    ? 'Dados cadastrais revisados e confirmados (pagamento permanece independente)'
                    : novoEstado === 'devolvida_ajuste'
                      ? 'Solicitação devolvida para ajuste cadastral'
                      : 'Link e token revogados pelo profissional',
                responsavel,
                nota,
              },
            ],
          }
        : s
    ),
  };
}

