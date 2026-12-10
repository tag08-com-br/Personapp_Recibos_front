import React, { createContext, useContext, useEffect, useState } from 'react';
import { findPessoaByNormalizedCpf } from './cpf';
import { collectExistingEntityIds, defaultEntityIdGenerator } from './ids';
import {
  executeAtualizarEstadoSolicitacao,
  executeCriarReciboGuiado,
  executeCriarSolicitacaoLink,
  executeRegistrarEventoConfirmacao,
  executeRegistrarPagamentoEmParcela,
  executeUpdatePerfilDemo,
  type CriarReciboGuiadoInput,
  type DomainResult,
  type RegistrarPagamentoEmParcelaInput,
  type UpdatePerfilDemoPatch,
} from './integrity';
import {
  loadVersionedDemoState,
  resetVersionedDemoState,
  saveVersionedDemoState,
  type StorageLoadStatus,
} from './storage';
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
  Pagamento,
  PerfilContabilVersionado,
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
  storageStatus: StorageLoadStatus;
  periodoSelecionado: string;
  setPeriodoSelecionado: (p: string) => void;
  toast: ToastMessage | null;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  resetDemo: () => void;

  // Profile (multi-specialty demo switcher)
  updatePerfilDemo: (patch: UpdatePerfilDemoPatch) => void;

  // Guided receipt & payments
  criarReciboGuiado: (input: CriarReciboGuiadoInput) => DomainResult<Documento>;

  // Confirmar pagamento / alocar em parcela (Cenários 1, 3, 4)
  registrarPagamentoEmParcela: (
    input: RegistrarPagamentoEmParcelaInput
  ) => DomainResult<Pagamento>;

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

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [initialLoad] = useState(() => loadVersionedDemoState());
  const [state, setState] = useState<DemoState>(initialLoad.state);
  const [storageStatus, setStorageStatus] = useState<StorageLoadStatus>(
    initialLoad.status
  );
  const [canPersist, setCanPersist] = useState<boolean>(initialLoad.canPersist);
  const [periodoSelecionado, setPeriodoSelecionado] = useState<string>('2026-12');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    if (!canPersist) return;
    saveVersionedDemoState(state);
  }, [state, canPersist]);

  useEffect(() => {
    if (
      (initialLoad.status === 'corrupted' ||
        initialLoad.status === 'unknown_version') &&
      initialLoad.message
    ) {
      const id = defaultEntityIdGenerator.next('toast');
      setToast({ id, text: initialLoad.message, tone: 'warning' });
    }
  }, [initialLoad]);

  const notify = (text: string, tone: ToastMessage['tone'] = 'neutral') => {
    const id = defaultEntityIdGenerator.next('toast');
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4200);
  };

  const resetDemo = () => {
    const fresh = resetVersionedDemoState();
    setState(fresh);
    setStorageStatus('loaded');
    setCanPersist(true);
    setPeriodoSelecionado('2026-12');
    notify('Dados sintéticos da demonstração restaurados ao estado inicial.', 'neutral');
  };

  const updatePerfilDemo: DemoContextValue['updatePerfilDemo'] = (patch) => {
    setState((prev) => executeUpdatePerfilDemo(prev, patch));
    notify('Perfil demonstrativo atualizado (natureza jurídica PF preservada).', 'success');
  };

  const criarReciboGuiado: DemoContextValue['criarReciboGuiado'] = (input) => {
    const result = executeCriarReciboGuiado(state, input);
    if (!result.ok) {
      notify(result.message, 'warning');
      return result;
    }

    setState(result.nextState);
    notify(
      `Recibo auxiliar ${result.data.numeroAuxiliar} preparado e vinculado ao pagamento.`,
      'success'
    );
    return result;
  };

  const registrarPagamentoEmParcela: DemoContextValue['registrarPagamentoEmParcela'] =
    (input) => {
      const result = executeRegistrarPagamentoEmParcela(state, input);
      if (!result.ok) {
        notify(result.message, 'warning');
        return result;
      }

      setState(result.nextState);
      notify('Pagamento alocado à parcela com conservação de saldo.', 'success');
      return result;
    };

  const registrarEventoConfirmacao: DemoContextValue['registrarEventoConfirmacao'] = (
    input
  ) => {
    const { nextState } = executeRegistrarEventoConfirmacao(state, input);
    setState(nextState);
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
    const existingIds = collectExistingEntityIds(state);
    const novo = {
      id: defaultEntityIdGenerator.next('evf', existingIds),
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
      const existingIds = collectExistingEntityIds(state);
      const extraEventos = [...state.eventosFinanceiros];
      if (valorAjuste && Math.abs(valorAjuste) > 0.001) {
        extraEventos.push({
          id: defaultEntityIdGenerator.next('evf', existingIds),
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
    const { solicitacao, nextState } = executeCriarSolicitacaoLink(
      state,
      beneficiarioPessoaId
    );
    setState(nextState);
    notify('Link individual com token opaco criado.', 'success');
    return solicitacao.tokenSeguro;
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
    setState((prev) =>
      executeAtualizarEstadoSolicitacao(prev, solicitacaoId, novoEstado, nota)
    );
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

    const existingIds = collectExistingEntityIds(state);
    const nextId = (prefix: Parameters<typeof defaultEntityIdGenerator.next>[0]) => {
      const id = defaultEntityIdGenerator.next(prefix, existingIds);
      existingIds.add(id);
      return id;
    };

    // Importação cria registros pendentes (nao_confirmado) — NUNCA confirma pagamento nem gera recibo!
    for (const lin of validas) {
      // Nunca mescla apenas por nome: busca por CPF normalizado na Conta!
      let ben = findPessoaByNormalizedCpf(nextPessoas, state.conta.id, lin.beneficiarioCpf);
      if (!ben) {
        ben = {
          id: nextId('pes'),
          contaId: state.conta.id,
          nome: lin.beneficiarioNome,
          cpf: lin.beneficiarioCpf,
        };
        nextPessoas.push(ben);
      }
      let pagPessoa = findPessoaByNormalizedCpf(nextPessoas, state.conta.id, lin.pagadorCpf);
      if (!pagPessoa) {
        pagPessoa = {
          id: nextId('pes'),
          contaId: state.conta.id,
          nome: lin.pagadorNome,
          cpf: lin.pagadorCpf,
        };
        nextPessoas.push(pagPessoa);
      }

      const cobId = nextId('cob');
      const parId = nextId('par');
      const pagId = nextId('pag');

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
        id: nextId('evc'),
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
        id: nextId('alo'),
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
      const existingIds = collectExistingEntityIds(state);
      const loteId = defaultEntityIdGenerator.next('exp', existingIds);
      existingIds.add(loteId);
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
            itens: pagamentosPeriodo.map((p) => {
              const itemId = defaultEntityIdGenerator.next('expi', existingIds);
              existingIds.add(itemId);
              return {
                id: itemId,
                loteId,
                entidadeTipo: 'pagamento',
                entidadeId: p.id,
                resultadoItem: 'incluido',
                erros: [],
              };
            }),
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
      const existingIds = collectExistingEntityIds(state);
      const novaVersao: PerfilContabilVersionado = {
        ...base,
        id: defaultEntityIdGenerator.next('perf', existingIds),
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
    const existingIds = collectExistingEntityIds(state);
    const loteId = defaultEntityIdGenerator.next('exp', existingIds);
    existingIds.add(loteId);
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
          itens: pagamentosPeriodo.map((p) => {
            const itemId = defaultEntityIdGenerator.next('expi', existingIds);
            existingIds.add(itemId);
            return {
              id: itemId,
              loteId,
              entidadeTipo: 'pagamento',
              entidadeId: p.id,
              resultadoItem: 'incluido',
              erros: [],
            };
          }),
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
        storageStatus,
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
