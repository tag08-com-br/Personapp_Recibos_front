import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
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
  type LoadStorageResult,
  type StorageLike,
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

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'neutral' | 'success' | 'warning';
}

export interface DemoStoreActions {
  resetDemo: () => void;
  updatePerfilDemo: (patch: UpdatePerfilDemoPatch) => void;
  criarReciboGuiado: (input: CriarReciboGuiadoInput) => DomainResult<Documento>;
  registrarPagamentoEmParcela: (
    input: RegistrarPagamentoEmParcelaInput
  ) => DomainResult<Pagamento>;
  registrarEventoConfirmacao: (input: {
    pagamentoId: string;
    novoEstado: EstadoConfirmacaoPagamento;
    dataEfetivaConfirmacao: string;
    origemConfirmacao: string;
    evidenciaRef?: string;
    justificativaRetificacao?: string;
  }) => void;
  atualizarEstadoSessao: (sessaoId: string, novoEstado: EstadoSessao) => void;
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
  marcarDocumentoRevisado: (docId: string) => void;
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
  corrigirLinhaImportacao: (
    loteId: string,
    linhaId: string,
    patch: { pagadorCpf?: string; meioPagamento?: MeioPagamento; valorBruto?: number }
  ) => void;
  corrigirMeioEmLoteImportacao: (loteId: string, meio: MeioPagamento) => void;
  importarLinhasValidas: (loteId: string) => {
    importadas: number;
    ignoradas: number;
    bloqueadaReimportacao?: boolean;
  };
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
  avancarEstadoLoteContabil: (
    loteId: string,
    novoEstado: EstadoExportacaoContabil
  ) => void;
}

interface DemoContextValue extends DemoStoreActions {
  state: DemoState;
  storageStatus: StorageLoadStatus;
  periodoSelecionado: string;
  setPeriodoSelecionado: (p: string) => void;
  toast: ToastMessage | null;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
}

export interface DemoStoreControllerOptions {
  storage?: StorageLike | null;
  onStateChange?: (nextState: DemoState) => void;
  onStorageStatusChange?: (status: StorageLoadStatus) => void;
  onResetPeriodo?: (periodo: string) => void;
  onNotify?: (text: string, tone?: ToastMessage['tone']) => void;
}

export interface DemoStoreController {
  initialLoad: LoadStorageResult;
  getState: () => DemoState;
  getStorageStatus: () => StorageLoadStatus;
  canPersist: () => boolean;
  actions: DemoStoreActions;
}

const revalidateLinha = (
  linha: DemoState['importacaoLotes'][number]['linhas'][number]
) => {
  if (linha.statusLinha === 'duplicada' || linha.statusLinha === 'importada') {
    return linha;
  }
  const erros: string[] = [];
  if (!linha.beneficiarioCpf.trim()) erros.push('CPF do beneficiário ausente.');
  if (!linha.pagadorCpf.trim()) erros.push('CPF do pagador ausente.');
  if (linha.valorBruto === null || linha.valorBruto <= 0)
    erros.push('Valor inválido (deve ser maior que zero).');
  if (!linha.meioPagamento) erros.push('Meio de pagamento não informado.');
  return {
    ...linha,
    erros,
    statusLinha: erros.length === 0 ? ('valida' as const) : ('erro' as const),
  };
};

/**
 * Controlador centralizado de transições síncronas e imutáveis do estado demonstrativo
 * (REC-F1-COR-01.1 — Correção C).
 *
 * Mantém referência canônica sempre atualizada (`currentState`) para que operações
 * consecutivas dentro do mesmo ciclo de renderização do React jamais leiam estado
 * obsoleto de closures, preservando:
 * - Imutabilidade de cada snapshot.
 * - Retornos síncronos `DomainResult`.
 * - Sincronização imediata com React (`onStateChange`) e `localStorage`.
 * - Proteção contra sobrescrita de armazenamento corrompido/desconhecido.
 */
export function createDemoStoreController(
  options: DemoStoreControllerOptions = {}
): DemoStoreController {
  const hasExplicitStorage = 'storage' in options;
  const resolvedStorage = hasExplicitStorage ? options.storage ?? null : undefined;
  const initialLoad = loadVersionedDemoState(resolvedStorage);

  let currentState: DemoState = initialLoad.state;
  let currentStorageStatus: StorageLoadStatus = initialLoad.status;
  let persistenceEnabled: boolean = initialLoad.canPersist;

  const notify = (text: string, tone: ToastMessage['tone'] = 'neutral') => {
    options.onNotify?.(text, tone);
  };

  const commit = <T,>(
    updater: (latest: DemoState) => {
      nextState: DemoState;
      result: T;
      changed?: boolean;
    }
  ): T => {
    const prev = currentState;
    const { nextState, result, changed } = updater(prev);
    const hasChanged = changed ?? nextState !== prev;

    if (hasChanged) {
      currentState = nextState;
      if (persistenceEnabled) {
        saveVersionedDemoState(nextState, resolvedStorage);
      }
      options.onStateChange?.(nextState);
    }

    return result;
  };

  const actions: DemoStoreActions = {
    resetDemo: () => {
      const fresh = resetVersionedDemoState(resolvedStorage);
      currentState = fresh;
      currentStorageStatus = 'loaded';
      persistenceEnabled = true;
      options.onStateChange?.(fresh);
      options.onStorageStatusChange?.('loaded');
      options.onResetPeriodo?.('2026-12');
      notify(
        'Dados sintéticos da demonstração restaurados ao estado inicial.',
        'neutral'
      );
    },

    updatePerfilDemo: (patch) => {
      commit((latest) => ({
        nextState: executeUpdatePerfilDemo(latest, patch),
        result: undefined,
      }));
      notify(
        'Perfil demonstrativo atualizado (natureza jurídica PF preservada).',
        'success'
      );
    },

    criarReciboGuiado: (input) => {
      const result = commit<DomainResult<Documento>>((latest) => {
        const exec = executeCriarReciboGuiado(latest, input);
        if (!exec.ok) {
          return { nextState: latest, result: exec, changed: false };
        }
        return { nextState: exec.nextState, result: exec, changed: true };
      });

      if (!result.ok) {
        notify(result.message, 'warning');
        return result;
      }

      notify(
        `Recibo auxiliar ${result.data.numeroAuxiliar} preparado e vinculado ao pagamento.`,
        'success'
      );
      return result;
    },

    registrarPagamentoEmParcela: (input) => {
      const result = commit<DomainResult<Pagamento>>((latest) => {
        const exec = executeRegistrarPagamentoEmParcela(latest, input);
        if (!exec.ok) {
          return { nextState: latest, result: exec, changed: false };
        }
        return { nextState: exec.nextState, result: exec, changed: true };
      });

      if (!result.ok) {
        notify(result.message, 'warning');
        return result;
      }

      notify('Pagamento alocado à parcela com conservação de saldo.', 'success');
      return result;
    },

    registrarEventoConfirmacao: (input) => {
      commit((latest) => {
        const { nextState } = executeRegistrarEventoConfirmacao(latest, input);
        return { nextState, result: undefined };
      });
      notify(
        'Novo evento de confirmação registrado no histórico imutável (valor bruto e data preservados).',
        'success'
      );
    },

    atualizarEstadoSessao: (sessaoId, novoEstado) => {
      commit((latest) => ({
        nextState: {
          ...latest,
          sessoes: latest.sessoes.map((s) =>
            s.id === sessaoId ? { ...s, estadoSessao: novoEstado } : s
          ),
        },
        result: undefined,
      }));
      notify(
        'Estado da sessão atualizado. Pagamentos e documentos permanecem isolados.',
        'neutral'
      );
    },

    registrarEventoFinanceiro: (input) => {
      commit((latest) => {
        const existingIds = collectExistingEntityIds(latest);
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

        return {
          nextState: {
            ...latest,
            eventosFinanceiros: [...latest.eventosFinanceiros, novo],
            documentos:
              input.natureza === 'estorno' || input.natureza === 'chargeback'
                ? latest.documentos.map((d) =>
                    d.pagamentoId === input.pagamentoId
                      ? {
                          ...d,
                          alertaRevisao: `${input.natureza === 'estorno' ? 'Estorno' : 'Chargeback'} de R$ ${input.valor.toFixed(2)} registrado em ${input.dataEfetiva} — revisar recibo auxiliar.`,
                        }
                      : d
                  )
                : latest.documentos,
          },
          result: undefined,
        };
      });
      notify(
        'Evento financeiro registrado na sua data efetiva sem reescrever períodos anteriores.',
        'success'
      );
    },

    conciliarLiquidacaoComJustificativa: (
      liquidacaoId,
      justificativa,
      valorAjuste
    ) => {
      const updated = commit((latest) => {
        const liq = latest.liquidacoes.find((l) => l.id === liquidacaoId);
        if (!liq) return { nextState: latest, result: false, changed: false };

        const existingIds = collectExistingEntityIds(latest);
        const extraEventos = [...latest.eventosFinanceiros];
        if (valorAjuste && Math.abs(valorAjuste) > 0.001) {
          extraEventos.push({
            id: defaultEntityIdGenerator.next('evf', existingIds),
            pagamentoId: liq.pagamentoId,
            liquidacaoId: liq.id,
            natureza: 'ajuste_financeiro',
            direcao: valorAjuste > 0 ? 'debito' : 'credito',
            valor: Math.abs(valorAjuste),
            dataEfetiva: liq.dataEfetiva ?? latest.conta.dataReferencia,
            estado: 'efetivado',
            referencia: justificativa,
            origem: 'Ajuste de conciliação comprovado',
            conciliado: true,
          });
        }

        return {
          nextState: {
            ...latest,
            eventosFinanceiros: extraEventos,
            liquidacoes: latest.liquidacoes.map((l) =>
              l.id === liquidacaoId
                ? {
                    ...l,
                    estadoLiquidacao: 'liquidado_confirmado',
                    estadoConciliacao: 'ajustado_com_justificativa',
                    justificativaAjuste: justificativa,
                  }
                : l
            ),
          },
          result: true,
        };
      });

      if (updated) {
        notify(
          'Liquidação conciliada com evento e justificativa rastreáveis.',
          'success'
        );
      }
    },

    marcarDocumentoRevisado: (docId) => {
      commit((latest) => ({
        nextState: {
          ...latest,
          documentos: latest.documentos.map((d) =>
            d.id === docId ? { ...d, estadoDocumento: 'auxiliar_revisado' } : d
          ),
        },
        result: undefined,
      }));
      notify('Recibo auxiliar marcado como revisado pelo profissional.', 'success');
    },

    criarSolicitacaoLink: (beneficiarioPessoaId) => {
      const tokenSeguro = commit((latest) => {
        const { solicitacao, nextState } = executeCriarSolicitacaoLink(
          latest,
          beneficiarioPessoaId
        );
        return { nextState, result: solicitacao.tokenSeguro };
      });
      notify('Link individual com token opaco criado.', 'success');
      return tokenSeguro;
    },

    submeterDeclaracaoPaciente: (tokenSeguro, dados) => {
      const nowIso = new Date().toISOString();
      commit((latest) => ({
        nextState: {
          ...latest,
          solicitacoes: latest.solicitacoes.map((s) =>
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
        },
        result: undefined,
      }));
      notify(
        'Declaração enviada para a Caixa de Revisão (não comprova pagamento nem emite documento).',
        'success'
      );
    },

    atualizarEstadoSolicitacao: (solicitacaoId, novoEstado, nota) => {
      commit((latest) => ({
        nextState: executeAtualizarEstadoSolicitacao(
          latest,
          solicitacaoId,
          novoEstado,
          nota
        ),
        result: undefined,
      }));
      notify('Estado da solicitação atualizado no histórico.', 'neutral');
    },

    corrigirLinhaImportacao: (loteId, linhaId, patch) => {
      commit((latest) => ({
        nextState: {
          ...latest,
          importacaoLotes: latest.importacaoLotes.map((lote) =>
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
        },
        result: undefined,
      }));
    },

    corrigirMeioEmLoteImportacao: (loteId, meio) => {
      commit((latest) => ({
        nextState: {
          ...latest,
          importacaoLotes: latest.importacaoLotes.map((lote) =>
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
        },
        result: undefined,
      }));
      notify(
        `Meio de pagamento "${meio}" aplicado em lote às linhas pendentes.`,
        'success'
      );
    },

    importarLinhasValidas: (loteId) => {
      const outcome = commit<{
        summary: {
          importadas: number;
          ignoradas: number;
          bloqueadaReimportacao?: boolean;
        };
        toastText: string | null;
        toastTone: ToastMessage['tone'];
      }>((latest) => {
        const lote = latest.importacaoLotes.find((l) => l.id === loteId);
        if (!lote) {
          return {
            nextState: latest,
            result: {
              summary: { importadas: 0, ignoradas: 0 },
              toastText: null,
              toastTone: 'neutral',
            },
            changed: false,
          };
        }

        const validas = lote.linhas.filter((l) => l.statusLinha === 'valida');
        if (lote.importadoEm && validas.length === 0) {
          return {
            nextState: {
              ...latest,
              importacaoLotes: latest.importacaoLotes.map((l) =>
                l.id === loteId
                  ? { ...l, tentativasReimportacao: l.tentativasReimportacao + 1 }
                  : l
              ),
            },
            result: {
              summary: {
                importadas: 0,
                ignoradas: lote.linhas.length,
                bloqueadaReimportacao: true,
              },
              toastText:
                'Reimportação bloqueada: todas as linhas válidas deste lote já foram incorporadas anteriormente.',
              toastTone: 'warning' as ToastMessage['tone'],
            },
          };
        }

        if (validas.length === 0) {
          return {
            nextState: latest,
            result: {
              summary: { importadas: 0, ignoradas: lote.linhas.length },
              toastText: 'Nenhuma linha válida pronta para importação parcial.',
              toastTone: 'warning' as ToastMessage['tone'],
            },
            changed: false,
          };
        }

        const nowIso = new Date().toISOString();
        const nextPessoas = [...latest.pessoas];
        const nextCobrancas = [...latest.cobrancas];
        const nextParcelas = [...latest.parcelas];
        const nextPagamentos = [...latest.pagamentos];
        const nextEvConf = [...latest.eventosConfirmacao];
        const nextAloc = [...latest.alocacoes];

        const existingIds = collectExistingEntityIds(latest);
        const nextId = (
          prefix: Parameters<typeof defaultEntityIdGenerator.next>[0]
        ) => {
          const id = defaultEntityIdGenerator.next(prefix, existingIds);
          existingIds.add(id);
          return id;
        };

        for (const lin of validas) {
          let ben = findPessoaByNormalizedCpf(
            nextPessoas,
            latest.conta.id,
            lin.beneficiarioCpf
          );
          if (!ben) {
            ben = {
              id: nextId('pes'),
              contaId: latest.conta.id,
              nome: lin.beneficiarioNome,
              cpf: lin.beneficiarioCpf,
            };
            nextPessoas.push(ben);
          }
          let pagPessoa = findPessoaByNormalizedCpf(
            nextPessoas,
            latest.conta.id,
            lin.pagadorCpf
          );
          if (!pagPessoa) {
            pagPessoa = {
              id: nextId('pes'),
              contaId: latest.conta.id,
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
            contaId: latest.conta.id,
            prestadorEmissorId: latest.emissor.id,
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
            contaId: latest.conta.id,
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
        return {
          nextState: {
            ...latest,
            pessoas: nextPessoas,
            cobrancas: nextCobrancas,
            parcelas: nextParcelas,
            pagamentos: nextPagamentos,
            eventosConfirmacao: nextEvConf,
            alocacoes: nextAloc,
            importacaoLotes: latest.importacaoLotes.map((l) =>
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
          },
          result: {
            summary: {
              importadas: validas.length,
              ignoradas: lote.linhas.length - validas.length,
            },
            toastText: `${validas.length} linha(s) válida(s) importada(s) para revisão (nenhum pagamento confirmado ou recibo gerado automaticamente).`,
            toastTone: 'success' as ToastMessage['tone'],
          },
        };
      });

      if (outcome.toastText) {
        notify(outcome.toastText, outcome.toastTone);
      }
      return outcome.summary;
    },

    registrarExportacaoFiscalDemo: (periodo, arquivoNome) => {
      commit((latest) => {
        const existingIds = collectExistingEntityIds(latest);
        const loteId = defaultEntityIdGenerator.next('exp', existingIds);
        existingIds.add(loteId);
        const pagamentosPeriodo = latest.pagamentos.filter((p) =>
          periodo === 'acumulado' ? true : p.dataEfetiva.startsWith(periodo)
        );
        return {
          nextState: {
            ...latest,
            exportacaoLotes: [
              ...latest.exportacaoLotes,
              {
                id: loteId,
                contaId: latest.conta.id,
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
          },
          result: undefined,
        };
      });
      notify(
        'Arquivo fiscal demonstrativo (DEMO_NAO_IMPORTAR) registrado. Não representa emissão nem importação oficial.',
        'neutral'
      );
    },

    criarNovaVersaoPerfilContabil: (perfilBaseId, patch) => {
      const novaVersao = commit((latest) => {
        const base = latest.perfisContabeis.find((p) => p.id === perfilBaseId)!;
        const mesmaChave = latest.perfisContabeis.filter(
          (p) => p.chavePerfil === base.chavePerfil
        );
        const maxVersao = Math.max(...mesmaChave.map((p) => p.versao));
        const existingIds = collectExistingEntityIds(latest);
        const created: PerfilContabilVersionado = {
          ...base,
          id: defaultEntityIdGenerator.next('perf', existingIds),
          versao: maxVersao + 1,
          criadoEm: new Date().toISOString(),
          planoContasReceita: patch.planoContasReceita ?? base.planoContasReceita,
          centroCusto: patch.centroCusto ?? base.centroCusto,
          colunas: patch.colunas ?? base.colunas,
        };
        return {
          nextState: {
            ...latest,
            perfisContabeis: [...latest.perfisContabeis, created],
          },
          result: created,
        };
      });
      notify(
        `Nova versão v${novaVersao.versao} salva para "${novaVersao.nome}". Lotes anteriores permanecem inalterados.`,
        'success'
      );
      return novaVersao;
    },

    gerarLoteContabil: (periodo, perfilId, arquivoNome) => {
      const perfilUsado = commit((latest) => {
        const perfil = latest.perfisContabeis.find((p) => p.id === perfilId);
        if (!perfil) {
          return { nextState: latest, result: null, changed: false };
        }
        const existingIds = collectExistingEntityIds(latest);
        const loteId = defaultEntityIdGenerator.next('exp', existingIds);
        existingIds.add(loteId);
        const pagamentosPeriodo = latest.pagamentos.filter((p) =>
          periodo === 'acumulado' ? true : p.dataEfetiva.startsWith(periodo)
        );
        return {
          nextState: {
            ...latest,
            exportacaoLotes: [
              ...latest.exportacaoLotes,
              {
                id: loteId,
                contaId: latest.conta.id,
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
          },
          result: perfil,
        };
      });

      if (perfilUsado) {
        notify(
          `Pacote contábil gerado usando ${perfilUsado.nome} v${perfilUsado.versao}.`,
          'success'
        );
      }
    },

    avancarEstadoLoteContabil: (loteId, novoEstado) => {
      commit((latest) => ({
        nextState: {
          ...latest,
          exportacaoLotes: latest.exportacaoLotes.map((l) =>
            l.id === loteId ? { ...l, estadoContabil: novoEstado } : l
          ),
        },
        result: undefined,
      }));
      notify('Estado de entrega contábil atualizado.', 'neutral');
    },
  };

  return {
    initialLoad,
    getState: () => currentState,
    getStorageStatus: () => currentStorageStatus,
    canPersist: () => persistenceEnabled,
    actions,
  };
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [periodoSelecionado, setPeriodoSelecionado] = useState<string>('2026-12');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notifyRef = useRef<(text: string, tone?: ToastMessage['tone']) => void>(
    () => undefined
  );
  notifyRef.current = (text: string, tone: ToastMessage['tone'] = 'neutral') => {
    const id = defaultEntityIdGenerator.next('toast');
    setToast({ id, text, tone });
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4200);
    }
  };

  const setStateRef = useRef<(next: DemoState) => void>(() => undefined);
  const setStorageStatusRef = useRef<(s: StorageLoadStatus) => void>(
    () => undefined
  );

  const controllerRef = useRef<DemoStoreController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createDemoStoreController({
      onStateChange: (next) => setStateRef.current(next),
      onStorageStatusChange: (status) => setStorageStatusRef.current(status),
      onResetPeriodo: (periodo) => setPeriodoSelecionado(periodo),
      onNotify: (text, tone) => notifyRef.current(text, tone),
    });
  }

  const controller = controllerRef.current;
  const [state, setState] = useState<DemoState>(() => controller.getState());
  const [storageStatus, setStorageStatus] = useState<StorageLoadStatus>(() =>
    controller.getStorageStatus()
  );

  setStateRef.current = setState;
  setStorageStatusRef.current = setStorageStatus;

  useEffect(() => {
    const { status, message } = controller.initialLoad;
    if ((status === 'corrupted' || status === 'unknown_version') && message) {
      notifyRef.current(message, 'warning');
    }
  }, [controller]);

  const notify = (text: string, tone: ToastMessage['tone'] = 'neutral') => {
    notifyRef.current(text, tone);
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
        ...controller.actions,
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
