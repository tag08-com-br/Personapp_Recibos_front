import React, { createContext, useContext, useEffect, useState } from 'react';
import { createInitialDemoState, DEMO_STORAGE_KEY } from './seed';
import { getConfirmacaoPagamento, getParcelaSaldo } from './engines';
import type {
  ColunasContabeisConfig,
  DadosDeclaradosPaciente,
  DemoState,
  Documento,
  EstadoConfirmacaoPagamento,
  EstadoExportacaoContabil,
  EstadoSessao,
  MeioPagamento,
  NaturezaEventoFinanceiro,
  PerfilContabilVersionado,
  Pessoa,
} from './types';

export interface GuidedReceiptPrefill {
  beneficiarioPessoaId?: string;
  pagadorPessoaId?: string;
  parcelaId?: string;
  planoId?: string;
  servicoId?: string;
  descricaoServico?: string;
  valorBruto?: number;
  dataPrestacao?: string;
  origemSolicitacaoId?: string;
}

interface ToastMessage {
  id: string;
  text: string;
  tone: 'neutral' | 'success' | 'warning';
}

interface DemoContextValue {
  state: DemoState;
  periodoSelecionado: string;
  setPeriodoSelecionado: (p: string) => void;
  toast: ToastMessage | null;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  resetDemo: () => void;

  // Profile (multi-specialty demo switcher)
  updatePerfilDemo: (patch: {
    nome?: string;
    tipoProfissional?: string;
    conselho?: string;
    numeroRegistro?: string;
    ufRegistro?: string;
    especialidade?: string;
    codigoOcupacaoConfiguravel?: string;
    cnpjCadastral?: string;
    elegivelReceitaSaude?: boolean;
  }) => void;

  // Guided receipt & payments
  criarReciboGuiado: (input: {
    beneficiarioExistenteId?: string;
    novoBeneficiario?: { nome: string; cpf: string; email?: string; telefone?: string };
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
  }) => Documento;

  // Confirmar pagamento / alocar em parcela (Cenários 1, 3, 4)
  registrarPagamentoEmParcela: (input: {
    parcelaId: string;
    pagadorPessoaId: string;
    valorBruto: number;
    dataEfetiva: string;
    meioPagamento: MeioPagamento;
    nivelConfirmacao: Exclude<EstadoConfirmacaoPagamento, 'nao_confirmado'>;
    evidenciaRef?: string;
    adquirenteId?: string;
    bandeira?: string;
  }) => void;

  // Evoluir ou revogar confirmação via EventoConfirmacaoPagamento (bi-temporal)
  registrarEventoConfirmacao: (input: {
    pagamentoId: string;
    novoEstado: EstadoConfirmacaoPagamento;
    dataEfetivaConfirmacao: string;
    origemConfirmacao: string;
    evidenciaRef?: string;
    justificativaRetificacao?: string;
  }) => void;

  // Sessões (Cenário 6 — nunca altera pagamento ou documento!)
  atualizarEstadoSessao: (sessaoId: string, novoEstado: EstadoSessao) => void;

  // Financeiro (Cenários 8 e 9 — eventos decompostos, divergência, estorno, chargeback, recuperação)
  registrarEventoFinanceiro: (input: {
    pagamentoId: string;
    liquidacaoId?: string;
    natureza: NaturezaEventoFinanceiro;
    direcao: 'debito' | 'credito';
    valor: number;
    dataEfetiva: string;
    referencia: string;
    origem: string;
    evidencia?: string;
  }) => void;
  conciliarLiquidacaoComJustificativa: (
    liquidacaoId: string,
    justificativa: string,
    valorAjuste?: number
  ) => void;

  // Documentos
  marcarDocumentoRevisado: (docId: string) => void;

  // Solicitações por link (EXP-01)
  criarSolicitacaoLink: (beneficiarioPessoaId?: string) => string;
  submeterDeclaracaoPaciente: (
    tokenSeguro: string,
    dados: DadosDeclaradosPaciente
  ) => void;
  atualizarEstadoSolicitacao: (
    solicitacaoId: string,
    novoEstado: 'dados_confirmados' | 'devolvida_ajuste' | 'revogada',
    nota?: string
  ) => void;

  // Importação (Cenários 12 e 13)
  corrigirLinhaImportacao: (
    loteId: string,
    linhaId: string,
    patch: { pagadorCpf?: string; meioPagamento?: MeioPagamento; valorBruto?: number }
  ) => void;
  corrigirMeioEmLoteImportacao: (loteId: string, meio: MeioPagamento) => void;
  importarLinhasValidas: (loteId: string) => { importadas: number; ignoradas: number; bloqueadaReimportacao?: boolean };

  // Exportações & Perfis Versionados (Cenário 11)
  registrarExportacaoFiscalDemo: (periodo: string, arquivoNome: string) => void;
  criarNovaVersaoPerfilContabil: (
    perfilBaseId: string,
    patch: {
      planoContasReceita?: string;
      centroCusto?: string;
      colunas?: ColunasContabeisConfig;
    }
  ) => PerfilContabilVersionado;
  gerarLoteContabil: (periodo: string, perfilId: string, arquivoNome: string) => void;
  avancarEstadoLoteContabil: (loteId: string, novoEstado: EstadoExportacaoContabil) => void;
}

const DemoContext = createContext<DemoContextValue | null>(null);

function loadPersistedState(): DemoState {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed && parsed.conta && Array.isArray(parsed.pessoas)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to clean synthetic state
  }
  return createInitialDemoState();
}

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<DemoState>(() => loadPersistedState());
  const [periodoSelecionado, setPeriodoSelecionado] = useState<string>('2026-12');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in sandbox
    }
  }, [state]);

  const notify = (text: string, tone: ToastMessage['tone'] = 'neutral') => {
    const id = `t_${Date.now()}`;
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4200);
  };

  const resetDemo = () => {
    const fresh = createInitialDemoState();
    setState(fresh);
    setPeriodoSelecionado('2026-12');
    notify('Dados sintéticos da demonstração restaurados ao estado inicial.', 'neutral');
  };

  const updatePerfilDemo: DemoContextValue['updatePerfilDemo'] = (patch) => {
    setState((prev) => ({
      ...prev,
      pessoas: prev.pessoas.map((p) =>
        p.id === prev.executante.pessoaId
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
        ...prev.executante,
        tipoProfissional: patch.tipoProfissional ?? prev.executante.tipoProfissional,
        conselho: patch.conselho ?? prev.executante.conselho,
        numeroRegistro: patch.numeroRegistro ?? prev.executante.numeroRegistro,
        ufRegistro: patch.ufRegistro ?? prev.executante.ufRegistro,
        especialidade: patch.especialidade ?? prev.executante.especialidade,
        codigoOcupacaoConfiguravel:
          patch.codigoOcupacaoConfiguravel ??
          prev.executante.codigoOcupacaoConfiguravel,
      },
      emissor: {
        ...prev.emissor,
        elegivelReceitaSaude:
          patch.elegivelReceitaSaude !== undefined
            ? patch.elegivelReceitaSaude
            : prev.emissor.elegivelReceitaSaude,
      },
    }));
    notify('Perfil demonstrativo atualizado (natureza jurídica PF preservada).', 'success');
  };

  const criarReciboGuiado: DemoContextValue['criarReciboGuiado'] = (input) => {
    const nowIso = new Date().toISOString();
    const uid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    let nextPessoas = [...state.pessoas];
    let beneficiarioId = input.beneficiarioExistenteId;
    if (!beneficiarioId && input.novoBeneficiario) {
      const nova: Pessoa = {
        id: `pes_${uid}_ben`,
        contaId: state.conta.id,
        nome: input.novoBeneficiario.nome.trim(),
        cpf: input.novoBeneficiario.cpf.trim(),
        email: input.novoBeneficiario.email?.trim() || undefined,
        telefone: input.novoBeneficiario.telefone?.trim() || undefined,
        confirmadoEm: input.dataPagamento,
      };
      nextPessoas.push(nova);
      beneficiarioId = nova.id;
    }

    let pagadorId = input.pagadorIgualBeneficiario
      ? beneficiarioId!
      : input.pagadorExistenteId;
    if (!input.pagadorIgualBeneficiario && !pagadorId && input.novoPagador) {
      const novoPag: Pessoa = {
        id: `pes_${uid}_pag`,
        contaId: state.conta.id,
        nome: input.novoPagador.nome.trim(),
        cpf: input.novoPagador.cpf.trim(),
        confirmadoEm: input.dataPagamento,
      };
      nextPessoas.push(novoPag);
      pagadorId = novoPag.id;
    }

    let nextCobrancas = [...state.cobrancas];
    let nextParcelas = [...state.parcelas];
    let parcelaId = input.parcelaExistenteId;

    if (!parcelaId) {
      const cobId = `cob_${uid}`;
      parcelaId = `par_${uid}`;
      nextCobrancas.push({
        id: cobId,
        contaId: state.conta.id,
        planoId: input.planoId,
        prestadorEmissorId: state.emissor.id,
        beneficiarioPessoaId: beneficiarioId!,
        pagadorPrevistoPessoaId: pagadorId!,
        descricao: input.descricaoServico,
        valorContratado: input.valorBruto,
        criadaEm: input.dataPrestacao,
      });
      nextParcelas.push({
        id: parcelaId,
        cobrancaId: cobId,
        numero: 1,
        totalParcelas: 1,
        vencimento: input.dataPagamento,
        valorPrevisto: input.valorBruto,
      });
    }

    const pagamentoId = `pag_${uid}`;
    const novoPagamento = {
      id: pagamentoId,
      contaId: state.conta.id,
      pagadorPessoaId: pagadorId!,
      dataEfetiva: input.dataPagamento,
      valorBruto: input.valorBruto,
      meioPagamento: input.meioPagamento,
      adquirenteId: input.adquirenteId,
      bandeira: input.bandeira,
      parcelasCartao: input.parcelasCartao,
      identificadorTransacao: input.evidenciaRef || undefined,
    };

    const novoEvConf = {
      id: `evc_${uid}`,
      pagamentoId,
      sequenciaEvento: 1,
      estadoAnterior: 'nao_confirmado' as const,
      novoEstado: input.nivelConfirmacao,
      dataEfetivaConfirmacao: input.dataPagamento,
      registradoEm: nowIso,
      usuarioResponsavel:
        state.pessoas.find((p) => p.id === state.executante.pessoaId)?.nome ??
        'Profissional',
      origemConfirmacao:
        input.meioPagamento === 'dinheiro'
          ? 'Declaração do profissional no fluxo guiado'
          : input.meioPagamento === 'cartao_credito' ||
              input.meioPagamento === 'cartao_debito'
            ? 'Captura eletrônica informada no fluxo guiado'
            : 'Evidência informada no fluxo guiado',
      evidenciaRef: input.evidenciaRef || undefined,
    };

    const novaAlocacao = {
      id: `alo_${uid}`,
      pagamentoId,
      parcelaId,
      valorAlocado: input.valorBruto,
      dataAlocacao: input.dataPagamento,
      estadoAlocacao: 'ativa' as const,
    };

    const adq = state.adquirentes.find((a) => a.id === input.adquirenteId);
    const nextEventosFin = [...state.eventosFinanceiros];
    const liqId = `liq_${uid}`;
    let novaLiq;

    if (input.meioPagamento === 'dinheiro') {
      novaLiq = {
        id: liqId,
        pagamentoId,
        dataPrevista: input.dataPagamento,
        valorPrevisto: input.valorBruto,
        estadoLiquidacao: 'nao_aplicavel' as const,
        estadoConciliacao: 'nao_exigivel' as const,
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
        valorPrevisto: input.valorBruto,
        valorEfetivamenteLiquidado: input.valorBruto,
        estadoLiquidacao: 'liquidado_confirmado' as const,
        estadoConciliacao: 'conciliado' as const,
        evidenciaRef: input.evidenciaRef || undefined,
      };
    } else {
      const pctTaxa = adq
        ? input.meioPagamento === 'cartao_debito'
          ? adq.taxaDebitoPct
          : (input.parcelasCartao ?? 1) > 1
            ? adq.taxaCreditoParceladoPct
            : adq.taxaCreditoAvistaPct
        : 3.49;
      const valorTaxa = Number(((input.valorBruto * pctTaxa) / 100).toFixed(2));
      const valorAntec =
        input.antecipado && adq
          ? Number(
              ((input.valorBruto * adq.taxaAntecipacaoMensalPct) / 100).toFixed(2)
            )
          : 0;
      const liquidoPrevisto = Number(
        (input.valorBruto - valorTaxa - valorAntec).toFixed(2)
      );

      const baseDate = new Date(`${input.dataPagamento}T12:00:00`);
      const dias =
        input.antecipado
          ? 2
          : input.meioPagamento === 'cartao_debito'
            ? adq?.prazoDebitoDias ?? 1
            : adq?.prazoCreditoDias ?? 30;
      baseDate.setDate(baseDate.getDate() + dias);
      const dataPrevista = baseDate.toISOString().slice(0, 10);

      nextEventosFin.push({
        id: `evf_${uid}_tx`,
        pagamentoId,
        liquidacaoId: liqId,
        natureza: 'taxa_adquirencia',
        direcao: 'debito',
        valor: valorTaxa,
        dataEfetiva: dataPrevista,
        estado: 'estimado',
        referencia: `${adq?.nome ?? 'Adquirente'} (${pctTaxa.toFixed(2)}% estimado)`,
        origem: 'Tabela comercial configurada',
        conciliado: false,
      });

      if (valorAntec > 0) {
        nextEventosFin.push({
          id: `evf_${uid}_ant`,
          pagamentoId,
          liquidacaoId: liqId,
          natureza: 'custo_antecipacao',
          direcao: 'debito',
          valor: valorAntec,
          dataEfetiva: dataPrevista,
          estado: 'estimado',
          referencia: `Antecipação estimada (${adq?.taxaAntecipacaoMensalPct}%)`,
          origem: 'Tabela comercial configurada',
          conciliado: false,
        });
      }

      novaLiq = {
        id: liqId,
        pagamentoId,
        dataPrevista,
        valorPrevisto: liquidoPrevisto,
        estadoLiquidacao: 'liquidacao_futura_programada' as const,
        estadoConciliacao: 'pendente' as const,
      };
    }

    const nextSeq = state.documentos.length + 40;
    const novoDocumento: Documento = {
      id: `doc_${uid}`,
      contaId: state.conta.id,
      numeroAuxiliar: `AUX-2026-00${nextSeq}`,
      tipo: 'recibo_auxiliar',
      estadoDocumento: 'auxiliar_preparado',
      prestadorEmissorId: state.emissor.id,
      profissionalExecutanteId: state.executante.id,
      vinculoAtuacaoId: state.vinculoAtuacao.id,
      beneficiarioPessoaId: beneficiarioId!,
      pagadorPessoaId: pagadorId!,
      pagamentoId,
      planoId: input.planoId,
      sessaoIds: [],
      descricaoServico: input.descricaoServico,
      dataPrestacao: input.dataPrestacao,
      dataPagamento: input.dataPagamento,
      valorBruto: input.valorBruto,
      meioPagamento: input.meioPagamento,
      criadoEm: nowIso,
    };

    setState((prev) => ({
      ...prev,
      pessoas: nextPessoas,
      cobrancas: nextCobrancas,
      parcelas: nextParcelas,
      pagamentos: [novoPagamento, ...prev.pagamentos],
      eventosConfirmacao: [...prev.eventosConfirmacao, novoEvConf],
      alocacoes: [...prev.alocacoes, novaAlocacao],
      liquidacoes: [...prev.liquidacoes, novaLiq],
      eventosFinanceiros: nextEventosFin,
      documentos: [novoDocumento, ...prev.documentos],
    }));

    notify(
      `Recibo auxiliar ${novoDocumento.numeroAuxiliar} preparado e vinculado ao pagamento.`,
      'success'
    );
    return novoDocumento;
  };

  const registrarPagamentoEmParcela: DemoContextValue['registrarPagamentoEmParcela'] =
    (input) => {
      const parcela = state.parcelas.find((p) => p.id === input.parcelaId);
      if (!parcela) return;
      const saldoInfo = getParcelaSaldo(state, parcela);
      if (input.valorBruto <= 0 || input.valorBruto > saldoInfo.saldoRestante + 0.001) {
        notify(
          `Valor deve ser maior que R$ 0,00 e não exceder o saldo restante da parcela (R$ ${saldoInfo.saldoRestante.toFixed(2)}).`,
          'warning'
        );
        return;
      }

      const uid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const nowIso = new Date().toISOString();
      const pagamentoId = `pag_${uid}`;

      const novoPag = {
        id: pagamentoId,
        contaId: state.conta.id,
        pagadorPessoaId: input.pagadorPessoaId,
        dataEfetiva: input.dataEfetiva,
        valorBruto: input.valorBruto,
        meioPagamento: input.meioPagamento,
        adquirenteId: input.adquirenteId,
        bandeira: input.bandeira,
        identificadorTransacao: input.evidenciaRef || undefined,
      };

      const novoEvConf = {
        id: `evc_${uid}`,
        pagamentoId,
        sequenciaEvento: 1,
        estadoAnterior: 'nao_confirmado' as const,
        novoEstado: input.nivelConfirmacao,
        dataEfetivaConfirmacao: input.dataEfetiva,
        registradoEm: nowIso,
        usuarioResponsavel: 'Dra. Clara Nogueira',
        origemConfirmacao:
          input.meioPagamento === 'dinheiro'
            ? 'Declaração registrada na parcela'
            : 'Confirmação registrada na parcela',
        evidenciaRef: input.evidenciaRef || undefined,
      };

      const novaAloc = {
        id: `alo_${uid}`,
        pagamentoId,
        parcelaId: input.parcelaId,
        valorAlocado: input.valorBruto,
        dataAlocacao: input.dataEfetiva,
        estadoAlocacao: 'ativa' as const,
      };

      const liqId = `liq_${uid}`;
      const novaLiq =
        input.meioPagamento === 'dinheiro'
          ? {
              id: liqId,
              pagamentoId,
              dataPrevista: input.dataEfetiva,
              valorPrevisto: input.valorBruto,
              estadoLiquidacao: 'nao_aplicavel' as const,
              estadoConciliacao: 'nao_exigivel' as const,
            }
          : input.meioPagamento === 'cartao_credito'
            ? {
                id: liqId,
                pagamentoId,
                dataPrevista: '2027-01-10',
                valorPrevisto: Number((input.valorBruto * 0.9651).toFixed(2)),
                estadoLiquidacao: 'liquidacao_futura_programada' as const,
                estadoConciliacao: 'pendente' as const,
              }
            : {
                id: liqId,
                pagamentoId,
                dataPrevista: input.dataEfetiva,
                dataEfetiva: input.dataEfetiva,
                valorPrevisto: input.valorBruto,
                valorEfetivamenteLiquidado: input.valorBruto,
                estadoLiquidacao: 'liquidado_confirmado' as const,
                estadoConciliacao: 'conciliado' as const,
                evidenciaRef: input.evidenciaRef || undefined,
              };

      setState((prev) => ({
        ...prev,
        pagamentos: [novoPag, ...prev.pagamentos],
        eventosConfirmacao: [...prev.eventosConfirmacao, novoEvConf],
        alocacoes: [...prev.alocacoes, novaAloc],
        liquidacoes: [...prev.liquidacoes, novaLiq],
      }));
      notify('Pagamento alocado à parcela com conservação de saldo.', 'success');
    };

  const registrarEventoConfirmacao: DemoContextValue['registrarEventoConfirmacao'] = (
    input
  ) => {
    const atual = getConfirmacaoPagamento(state, input.pagamentoId);
    const nextSeq = atual.historico.length + 1;
    const novo = {
      id: `evc_${Date.now().toString(36)}`,
      pagamentoId: input.pagamentoId,
      sequenciaEvento: nextSeq,
      estadoAnterior: atual.estado,
      novoEstado: input.novoEstado,
      dataEfetivaConfirmacao: input.dataEfetivaConfirmacao,
      registradoEm: new Date().toISOString(),
      usuarioResponsavel: 'Dra. Clara Nogueira',
      origemConfirmacao: input.origemConfirmacao,
      evidenciaRef: input.evidenciaRef || undefined,
      justificativaRetificacao: input.justificativaRetificacao || undefined,
    };
    setState((prev) => ({
      ...prev,
      eventosConfirmacao: [...prev.eventosConfirmacao, novo],
    }));
    notify(
      'Novo evento de confirmação registrado no histórico imutável (valor bruto e data preservados).',
      'success'
    );
  };

  const atualizarEstadoSessao: DemoContextValue['atualizarEstadoSessao'] = (
    sessaoId,
    novoEstado
  ) => {
    setState((prev) => ({
      ...prev,
      sessoes: prev.sessoes.map((s) =>
        s.id === sessaoId ? { ...s, estadoSessao: novoEstado } : s
      ),
    }));
    notify(
      'Estado da sessão atualizado. Pagamentos e documentos permanecem isolados.',
      'neutral'
    );
  };

  const registrarEventoFinanceiro: DemoContextValue['registrarEventoFinanceiro'] = (
    input
  ) => {
    const novo = {
      id: `evf_${Date.now().toString(36)}`,
      pagamentoId: input.pagamentoId,
      liquidacaoId: input.liquidacaoId,
      natureza: input.natureza,
      direcao: input.direcao,
      valor: input.valor,
      dataEfetiva: input.dataEfetiva,
      estado: 'efetivado' as const,
      referencia: input.referencia,
      origem: input.origem,
      evidencia: input.evidencia,
      conciliado: true,
    };

    setState((prev) => ({
      ...prev,
      eventosFinanceiros: [...prev.eventosFinanceiros, novo],
      documentos:
        input.natureza === 'estorno' || input.natureza === 'chargeback'
          ? prev.documentos.map((d) =>
              d.pagamentoId === input.pagamentoId
                ? {
                    ...d,
                    alertaRevisao: `${input.natureza === 'estorno' ? 'Estorno' : 'Chargeback'} de R$ ${input.valor.toFixed(2)} registrado em ${input.dataEfetiva} — revisar recibo auxiliar.`,
                  }
                : d
            )
          : prev.documentos,
    }));
    notify(
      'Evento financeiro registrado na sua data efetiva sem reescrever períodos anteriores.',
      'success'
    );
  };

  const conciliarLiquidacaoComJustificativa: DemoContextValue['conciliarLiquidacaoComJustificativa'] =
    (liquidacaoId, justificativa, valorAjuste) => {
      const liq = state.liquidacoes.find((l) => l.id === liquidacaoId);
      if (!liq) return;
      const extraEventos = [...state.eventosFinanceiros];
      if (valorAjuste && Math.abs(valorAjuste) > 0.001) {
        extraEventos.push({
          id: `evf_aj_${Date.now().toString(36)}`,
          pagamentoId: liq.pagamentoId,
          liquidacaoId: liq.id,
          natureza: 'ajuste_financeiro',
          direcao: valorAjuste > 0 ? 'debito' : 'credito',
          valor: Math.abs(valorAjuste),
          dataEfetiva: liq.dataEfetiva ?? state.conta.dataReferencia,
          estado: 'efetivado',
          referencia: justificativa,
          origem: 'Ajuste de conciliação comprovado',
          conciliado: true,
        });
      }
      setState((prev) => ({
        ...prev,
        eventosFinanceiros: extraEventos,
        liquidacoes: prev.liquidacoes.map((l) =>
          l.id === liquidacaoId
            ? {
                ...l,
                estadoLiquidacao: 'liquidado_confirmado',
                estadoConciliacao: 'ajustado_com_justificativa',
                justificativaAjuste: justificativa,
              }
            : l
        ),
      }));
      notify('Liquidação conciliada com evento e justificativa rastreáveis.', 'success');
    };

  const marcarDocumentoRevisado: DemoContextValue['marcarDocumentoRevisado'] = (
    docId
  ) => {
    setState((prev) => ({
      ...prev,
      documentos: prev.documentos.map((d) =>
        d.id === docId ? { ...d, estadoDocumento: 'auxiliar_revisado' } : d
      ),
    }));
    notify('Recibo auxiliar marcado como revisado pelo profissional.', 'success');
  };

  const criarSolicitacaoLink: DemoContextValue['criarSolicitacaoLink'] = (
    beneficiarioPessoaId
  ) => {
    const tokenSeguro = `prs_tok_${Math.random().toString(36).slice(2, 10)}_demo`;
    const nowIso = new Date().toISOString();
    const nova = {
      id: `sol_${Date.now().toString(36)}`,
      contaId: state.conta.id,
      profissionalExecutanteId: state.executante.id,
      beneficiarioPessoaId,
      tokenSeguro,
      criadaEm: nowIso,
      expiraEm: '2026-12-17T23:59:00-03:00',
      estadoSolicitacao: 'enviada' as const,
      origemInformacao: 'Link individual gerado na demonstração (mesmo navegador)',
      historicoRevisao: [
        {
          em: nowIso,
          acao: 'Solicitação criada com token opaco (sem PII na URL)',
          responsavel: 'Dra. Clara Nogueira',
        },
      ],
    };
    setState((prev) => ({
      ...prev,
      solicitacoes: [nova, ...prev.solicitacoes],
    }));
    notify('Link individual com token opaco criado.', 'success');
    return tokenSeguro;
  };

  const submeterDeclaracaoPaciente: DemoContextValue['submeterDeclaracaoPaciente'] = (
    tokenSeguro,
    dados
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      solicitacoes: prev.solicitacoes.map((s) =>
        s.tokenSeguro === tokenSeguro
          ? {
              ...s,
              estadoSolicitacao: 'recebida',
              respondidaEm: nowIso,
              dadosDeclarados: dados,
              historicoRevisao: [
                ...s.historicoRevisao,
                {
                  em: nowIso,
                  acao: 'Declaração enviada pelo paciente (e-mail validado em simulação)',
                  responsavel: dados.beneficiarioNome,
                  nota: 'Envio recebido para revisão; pagamento segue não confirmado e documento não preparado.',
                },
              ],
            }
          : s
      ),
    }));
    notify(
      'Declaração enviada para a Caixa de Revisão (não comprova pagamento nem emite documento).',
      'success'
    );
  };

  const atualizarEstadoSolicitacao: DemoContextValue['atualizarEstadoSolicitacao'] = (
    solicitacaoId,
    novoEstado,
    nota
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      solicitacoes: prev.solicitacoes.map((s) =>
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
                  responsavel: 'Dra. Clara Nogueira',
                  nota,
                },
              ],
            }
          : s
      ),
    }));
    notify('Estado da solicitação atualizado no histórico.', 'neutral');
  };

  const revalidateLinha = (
    linha: DemoState['importacaoLotes'][number]['linhas'][number]
  ) => {
    if (linha.statusLinha === 'duplicada' || linha.statusLinha === 'importada') {
      return linha;
    }
    const erros: string[] = [];
    if (!linha.beneficiarioCpf.trim()) erros.push('CPF do beneficiário ausente.');
    if (!linha.pagadorCpf.trim())
      erros.push('CPF do pagador ausente.');
    if (linha.valorBruto === null || linha.valorBruto <= 0)
      erros.push('Valor inválido (deve ser maior que zero).');
    if (!linha.meioPagamento) erros.push('Meio de pagamento não informado.');
    return {
      ...linha,
      erros,
      statusLinha: erros.length === 0 ? ('valida' as const) : ('erro' as const),
    };
  };

  const corrigirLinhaImportacao: DemoContextValue['corrigirLinhaImportacao'] = (
    loteId,
    linhaId,
    patch
  ) => {
    setState((prev) => ({
      ...prev,
      importacaoLotes: prev.importacaoLotes.map((lote) =>
        lote.id !== loteId
          ? lote
          : {
              ...lote,
              linhas: lote.linhas.map((lin) =>
                lin.id !== linhaId
                  ? lin
                  : revalidateLinha({
                      ...lin,
                      pagadorCpf:
                        patch.pagadorCpf !== undefined
                          ? patch.pagadorCpf
                          : lin.pagadorCpf,
                      meioPagamento:
                        patch.meioPagamento !== undefined
                          ? patch.meioPagamento
                          : lin.meioPagamento,
                      valorBruto:
                        patch.valorBruto !== undefined
                          ? patch.valorBruto
                          : lin.valorBruto,
                    })
              ),
            }
      ),
    }));
  };

  const corrigirMeioEmLoteImportacao: DemoContextValue['corrigirMeioEmLoteImportacao'] =
    (loteId, meio) => {
      setState((prev) => ({
        ...prev,
        importacaoLotes: prev.importacaoLotes.map((lote) =>
          lote.id !== loteId
            ? lote
            : {
                ...lote,
                linhas: lote.linhas.map((lin) =>
                  lin.statusLinha === 'erro' && !lin.meioPagamento
                    ? revalidateLinha({ ...lin, meioPagamento: meio })
                    : lin
                ),
              }
        ),
      }));
      notify(`Meio de pagamento "${meio}" aplicado em lote às linhas pendentes.`, 'success');
    };

  const importarLinhasValidas: DemoContextValue['importarLinhasValidas'] = (
    loteId
  ) => {
    const lote = state.importacaoLotes.find((l) => l.id === loteId);
    if (!lote) return { importadas: 0, ignoradas: 0 };

    const validas = lote.linhas.filter((l) => l.statusLinha === 'valida');
    if (lote.importadoEm && validas.length === 0) {
      setState((prev) => ({
        ...prev,
        importacaoLotes: prev.importacaoLotes.map((l) =>
          l.id === loteId
            ? { ...l, tentativasReimportacao: l.tentativasReimportacao + 1 }
            : l
        ),
      }));
      notify(
        'Reimportação bloqueada: todas as linhas válidas deste lote já foram incorporadas anteriormente.',
        'warning'
      );
      return { importadas: 0, ignoradas: lote.linhas.length, bloqueadaReimportacao: true };
    }

    if (validas.length === 0) {
      notify('Nenhuma linha válida pronta para importação parcial.', 'warning');
      return { importadas: 0, ignoradas: lote.linhas.length };
    }

    const nowIso = new Date().toISOString();
    const nextPessoas = [...state.pessoas];
    const nextCobrancas = [...state.cobrancas];
    const nextParcelas = [...state.parcelas];
    const nextPagamentos = [...state.pagamentos];
    const nextEvConf = [...state.eventosConfirmacao];
    const nextAloc = [...state.alocacoes];

    // Importação cria registros pendentes (nao_confirmado) — NUNCA confirma pagamento nem gera recibo!
    for (const lin of validas) {
      // Nunca mescla apenas por nome: busca por CPF exato na Conta!
      let ben = nextPessoas.find((p) => p.cpf === lin.beneficiarioCpf);
      if (!ben) {
        ben = {
          id: `pes_imp_${lin.id}_ben`,
          contaId: state.conta.id,
          nome: lin.beneficiarioNome,
          cpf: lin.beneficiarioCpf,
        };
        nextPessoas.push(ben);
      }
      let pagPessoa = nextPessoas.find((p) => p.cpf === lin.pagadorCpf);
      if (!pagPessoa) {
        pagPessoa = {
          id: `pes_imp_${lin.id}_pag`,
          contaId: state.conta.id,
          nome: lin.pagadorNome,
          cpf: lin.pagadorCpf,
        };
        nextPessoas.push(pagPessoa);
      }

      const cobId = `cob_imp_${lin.id}`;
      const parId = `par_imp_${lin.id}`;
      const pagId = `pag_imp_${lin.id}`;

      nextCobrancas.push({
        id: cobId,
        contaId: state.conta.id,
        prestadorEmissorId: state.emissor.id,
        beneficiarioPessoaId: ben.id,
        pagadorPrevistoPessoaId: pagPessoa.id,
        descricao: `${lin.servicoDescricao} (Importado — ${lote.nomeArquivo})`,
        valorContratado: lin.valorBruto!,
        criadaEm: lin.dataAtendimento,
        origemImportacaoLoteId: lote.id,
      });
      nextParcelas.push({
        id: parId,
        cobrancaId: cobId,
        numero: 1,
        totalParcelas: 1,
        vencimento: lin.dataPagamento,
        valorPrevisto: lin.valorBruto!,
      });
      nextPagamentos.push({
        id: pagId,
        contaId: state.conta.id,
        pagadorPessoaId: pagPessoa.id,
        dataEfetiva: lin.dataPagamento,
        valorBruto: lin.valorBruto!,
        meioPagamento: lin.meioPagamento as MeioPagamento,
        origemImportacaoLoteId: lote.id,
      });
      nextEvConf.push({
        id: `evc_imp_${lin.id}`,
        pagamentoId: pagId,
        sequenciaEvento: 1,
        estadoAnterior: null,
        novoEstado: 'nao_confirmado',
        dataEfetivaConfirmacao: lin.dataPagamento,
        registradoEm: nowIso,
        usuarioResponsavel: 'Importação de Planilha',
        origemConfirmacao: `Importado do lote ${lote.id} — aguardando revisão e confirmação do profissional`,
      });
      nextAloc.push({
        id: `alo_imp_${lin.id}`,
        pagamentoId: pagId,
        parcelaId: parId,
        valorAlocado: lin.valorBruto!,
        dataAlocacao: lin.dataPagamento,
        estadoAlocacao: 'ativa',
      });
    }

    const importedIds = new Set(validas.map((v) => v.id));
    setState((prev) => ({
      ...prev,
      pessoas: nextPessoas,
      cobrancas: nextCobrancas,
      parcelas: nextParcelas,
      pagamentos: nextPagamentos,
      eventosConfirmacao: nextEvConf,
      alocacoes: nextAloc,
      importacaoLotes: prev.importacaoLotes.map((l) =>
        l.id === loteId
          ? {
              ...l,
              importadoEm: nowIso,
              linhas: l.linhas.map((lin) =>
                importedIds.has(lin.id)
                  ? { ...lin, statusLinha: 'importada' }
                  : lin
              ),
            }
          : l
      ),
    }));

    notify(
      `${validas.length} linha(s) válida(s) importada(s) para revisão (nenhum pagamento confirmado ou recibo gerado automaticamente).`,
      'success'
    );
    return { importadas: validas.length, ignoradas: lote.linhas.length - validas.length };
  };

  const registrarExportacaoFiscalDemo: DemoContextValue['registrarExportacaoFiscalDemo'] =
    (periodo, arquivoNome) => {
      const loteId = `exp_fisc_${Date.now().toString(36)}`;
      const pagamentosPeriodo = state.pagamentos.filter((p) =>
        periodo === 'acumulado' ? true : p.dataEfetiva.startsWith(periodo)
      );
      setState((prev) => ({
        ...prev,
        exportacaoLotes: [
          ...prev.exportacaoLotes,
          {
            id: loteId,
            contaId: prev.conta.id,
            tipoExportacao: 'fiscal',
            periodo,
            versaoLeiaute: 'CARNE-LEAO-MODELO-DEMO-2026',
            estadoFiscalDemo: 'arquivo_demo_gerado',
            criadoEm: new Date().toISOString(),
            arquivoNome,
            itens: pagamentosPeriodo.map((p, idx) => ({
              id: `expi_f_${idx}_${loteId}`,
              loteId,
              entidadeTipo: 'pagamento',
              entidadeId: p.id,
              resultadoItem: 'incluido',
              erros: [],
            })),
          },
        ],
      }));
      notify(
        'Arquivo fiscal demonstrativo (DEMO_NAO_IMPORTAR) registrado. Não representa emissão nem importação oficial.',
        'neutral'
      );
    };

  const criarNovaVersaoPerfilContabil: DemoContextValue['criarNovaVersaoPerfilContabil'] =
    (perfilBaseId, patch) => {
      const base = state.perfisContabeis.find((p) => p.id === perfilBaseId)!;
      const mesmaChave = state.perfisContabeis.filter(
        (p) => p.chavePerfil === base.chavePerfil
      );
      const maxVersao = Math.max(...mesmaChave.map((p) => p.versao));
      const novaVersao: PerfilContabilVersionado = {
        ...base,
        id: `perf_${base.chavePerfil}_v${maxVersao + 1}_${Date.now().toString(36)}`,
        versao: maxVersao + 1,
        criadoEm: new Date().toISOString(),
        planoContasReceita: patch.planoContasReceita ?? base.planoContasReceita,
        centroCusto: patch.centroCusto ?? base.centroCusto,
        colunas: patch.colunas ?? base.colunas,
      };
      setState((prev) => ({
        ...prev,
        perfisContabeis: [...prev.perfisContabeis, novaVersao],
      }));
      notify(
        `Nova versão v${novaVersao.versao} salva para "${novaVersao.nome}". Lotes anteriores permanecem inalterados.`,
        'success'
      );
      return novaVersao;
    };

  const gerarLoteContabil: DemoContextValue['gerarLoteContabil'] = (
    periodo,
    perfilId,
    arquivoNome
  ) => {
    const perfil = state.perfisContabeis.find((p) => p.id === perfilId);
    if (!perfil) return;
    const loteId = `exp_cont_${Date.now().toString(36)}`;
    const pagamentosPeriodo = state.pagamentos.filter((p) =>
      periodo === 'acumulado' ? true : p.dataEfetiva.startsWith(periodo)
    );
    setState((prev) => ({
      ...prev,
      exportacaoLotes: [
        ...prev.exportacaoLotes,
        {
          id: loteId,
          contaId: prev.conta.id,
          tipoExportacao: 'contabil',
          periodo,
          versaoLeiaute: `CONTABIL-${perfil.chavePerfil.toUpperCase()}-V${perfil.versao}`,
          perfilContabilVersaoId: perfil.id,
          perfilContabilVersaoNumero: perfil.versao,
          perfilContabilNome: perfil.nome,
          estadoContabil: 'arquivo_gerado',
          criadoEm: new Date().toISOString(),
          arquivoNome,
          itens: pagamentosPeriodo.map((p, idx) => ({
            id: `expi_c_${idx}_${loteId}`,
            loteId,
            entidadeTipo: 'pagamento',
            entidadeId: p.id,
            resultadoItem: 'incluido',
            erros: [],
          })),
        },
      ],
    }));
    notify(
      `Pacote contábil gerado usando ${perfil.nome} v${perfil.versao}.`,
      'success'
    );
  };

  const avancarEstadoLoteContabil: DemoContextValue['avancarEstadoLoteContabil'] = (
    loteId,
    novoEstado
  ) => {
    setState((prev) => ({
      ...prev,
      exportacaoLotes: prev.exportacaoLotes.map((l) =>
        l.id === loteId ? { ...l, estadoContabil: novoEstado } : l
      ),
    }));
    notify('Estado de entrega contábil atualizado.', 'neutral');
  };

  return (
    <DemoContext.Provider
      value={{
        state,
        periodoSelecionado,
        setPeriodoSelecionado,
        toast,
        notify,
        resetDemo,
        updatePerfilDemo,
        criarReciboGuiado,
        registrarPagamentoEmParcela,
        registrarEventoConfirmacao,
        atualizarEstadoSessao,
        registrarEventoFinanceiro,
        conciliarLiquidacaoComJustificativa,
        marcarDocumentoRevisado,
        criarSolicitacaoLink,
        submeterDeclaracaoPaciente,
        atualizarEstadoSolicitacao,
        corrigirLinhaImportacao,
        corrigirMeioEmLoteImportacao,
        importarLinhasValidas,
        registrarExportacaoFiscalDemo,
        criarNovaVersaoPerfilContabil,
        gerarLoteContabil,
        avancarEstadoLoteContabil,
      }}
    >
      {children}
    </DemoContext.Provider>
  );
}

export function useDemo() {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error('useDemo must be used inside DemoProvider');
  return ctx;
}
