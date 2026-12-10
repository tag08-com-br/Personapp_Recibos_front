import { describe, expect, it } from 'vitest';
import { getConfirmacaoPagamento, getParcelaSaldo } from '../engines';
import { DEMO_STORAGE_KEY } from '../seed';
import {
  CURRENT_STORAGE_SCHEMA_VERSION,
  loadVersionedDemoState,
  type StorageLike,
} from '../storage';
import { createDemoStoreController } from '../store';
import type { DemoState } from '../types';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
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
  };
}

/**
 * Simula o comportamento de batching do React (`setState` enfileirado durante
 * o mesmo ciclo de renderização): as ações consecutivas executam ANTES que
 * `flushReactRender()` atualize o snapshot renderizado na UI.
 */
function createBatchedStoreHarness(initialStorage?: Record<string, string>) {
  const storage = createMemoryStorage(initialStorage);
  const queuedReactStates: DemoState[] = [];
  const toasts: Array<{ text: string; tone?: string }> = [];

  const controller = createDemoStoreController({
    storage,
    onStateChange: (nextState) => {
      queuedReactStates.push(nextState);
    },
    onNotify: (text, tone) => {
      toasts.push({ text, tone });
    },
  });

  let renderedState: DemoState = controller.getState();

  const flushReactRender = () => {
    if (queuedReactStates.length > 0) {
      renderedState = queuedReactStates[queuedReactStates.length - 1];
      queuedReactStates.length = 0;
    }
    return renderedState;
  };

  return {
    storage,
    controller,
    actions: controller.actions,
    toasts,
    getRenderedState: () => renderedState,
    flushReactRender,
  };
}

describe('REC-F1-COR-01.1 (Correção C) — Sincronização do estado React sem sobrescrita por closure obsoleta', () => {
  it('preserva dois recibos guiados consecutivos no mesmo ciclo com numeração sequencial única e persistência consistente', () => {
    const harness = createBatchedStoreHarness();
    const initialDocs = harness.controller.getState().documentos.length;
    const initialPags = harness.controller.getState().pagamentos.length;

    // Duas chamadas consecutivas ANTES de qualquer re-render do React
    const r1 = harness.actions.criarReciboGuiado({
      beneficiarioExistenteId: 'pes_lucas',
      pagadorIgualBeneficiario: true,
      descricaoServico: 'Sessão avulsa 1',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 180,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    const r2 = harness.actions.criarReciboGuiado({
      beneficiarioExistenteId: 'pes_marina',
      pagadorIgualBeneficiario: true,
      descricaoServico: 'Sessão avulsa 2',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 210,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    if (!r1.ok || !r2.ok) return;

    // IDs e numerações monotônicas devem ser distintos e sequenciais
    expect(r1.data.id).not.toBe(r2.data.id);
    expect(r1.data.numeroAuxiliar).toBe('AUX-2026-0043');
    expect(r2.data.numeroAuxiliar).toBe('AUX-2026-0044');

    // Após flush do React, ambos os documentos e pagamentos existem no estado renderizado
    const rendered = harness.flushReactRender();
    expect(rendered.documentos.length).toBe(initialDocs + 2);
    expect(rendered.pagamentos.length).toBe(initialPags + 2);
    expect(rendered.documentos.some((d) => d.id === r1.data.id)).toBe(true);
    expect(rendered.documentos.some((d) => d.id === r2.data.id)).toBe(true);

    // localStorage deve recarregar validado com ambos os registros intactos
    const reloaded = loadVersionedDemoState(harness.storage);
    expect(reloaded.status).toBe('loaded');
    expect(reloaded.schemaVersion).toBe(CURRENT_STORAGE_SCHEMA_VERSION);
    expect(reloaded.state.documentos.length).toBe(initialDocs + 2);
    expect(reloaded.state.pagamentos.length).toBe(initialPags + 2);
  });

  it('preserva dois pagamentos consecutivos em parcelas diferentes no mesmo ciclo', () => {
    const harness = createBatchedStoreHarness();

    // par_beatriz_1 (saldo R$ 220) e par_marina_2 (saldo R$ 400)
    const p1 = harness.actions.registrarPagamentoEmParcela({
      parcelaId: 'par_beatriz_1',
      pagadorPessoaId: 'pes_beatriz',
      valorBruto: 100,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    const p2 = harness.actions.registrarPagamentoEmParcela({
      parcelaId: 'par_marina_2',
      pagadorPessoaId: 'pes_roberto',
      valorBruto: 150,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(p1.ok).toBe(true);
    expect(p2.ok).toBe(true);

    const rendered = harness.flushReactRender();
    const parBeatriz = rendered.parcelas.find((p) => p.id === 'par_beatriz_1')!;
    const parMarina = rendered.parcelas.find((p) => p.id === 'par_marina_2')!;

    expect(getParcelaSaldo(rendered, parBeatriz).saldoRestante).toBe(120);
    expect(getParcelaSaldo(rendered, parMarina).saldoRestante).toBe(250);

    const reloaded = loadVersionedDemoState(harness.storage);
    expect(reloaded.status).toBe('loaded');
    expect(
      getParcelaSaldo(
        reloaded.state,
        reloaded.state.parcelas.find((p) => p.id === 'par_beatriz_1')!
      ).saldoRestante
    ).toBe(120);
    expect(
      getParcelaSaldo(
        reloaded.state,
        reloaded.state.parcelas.find((p) => p.id === 'par_marina_2')!
      ).saldoRestante
    ).toBe(250);
  });

  it('atualiza saldo imediatamente entre dois pagamentos consecutivos na MESMA parcela (quitação e bloqueio de superalocação)', () => {
    // Cenário A: quitação exata em duas chamadas no mesmo ciclo (100.33 + 119.67 = 220.00)
    const hQuit = createBatchedStoreHarness();
    const q1 = hQuit.actions.registrarPagamentoEmParcela({
      parcelaId: 'par_beatriz_1',
      pagadorPessoaId: 'pes_beatriz',
      valorBruto: 100.33,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    const q2 = hQuit.actions.registrarPagamentoEmParcela({
      parcelaId: 'par_beatriz_1',
      pagadorPessoaId: 'pes_beatriz',
      valorBruto: 119.67,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(q1.ok).toBe(true);
    expect(q2.ok).toBe(true);
    const renderedQuit = hQuit.flushReactRender();
    const saldoQuit = getParcelaSaldo(
      renderedQuit,
      renderedQuit.parcelas.find((p) => p.id === 'par_beatriz_1')!
    );
    expect(saldoQuit.saldoRestanteCents).toBe(0);
    expect(saldoQuit.quitada).toBe(true);

    // Cenário B: 150 + 100 na mesma parcela de saldo 220 -> 1a aceita (saldo 70), 2a rejeitada!
    const hOver = createBatchedStoreHarness();
    const o1 = hOver.actions.registrarPagamentoEmParcela({
      parcelaId: 'par_beatriz_1',
      pagadorPessoaId: 'pes_beatriz',
      valorBruto: 150,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    const o2 = hOver.actions.registrarPagamentoEmParcela({
      parcelaId: 'par_beatriz_1',
      pagadorPessoaId: 'pes_beatriz',
      valorBruto: 100,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(o1.ok).toBe(true);
    expect(o2.ok).toBe(false);
    if (!o2.ok) {
      expect(o2.code).toBe('SUPERALOCACAO_PARCELA');
    }

    const renderedOver = hOver.flushReactRender();
    const saldoOver = getParcelaSaldo(
      renderedOver,
      renderedOver.parcelas.find((p) => p.id === 'par_beatriz_1')!
    );
    expect(saldoOver.saldoRestante).toBe(70);
  });

  it('preserva operação válida quando seguida imediatamente por operação inválida no mesmo ciclo', () => {
    const harness = createBatchedStoreHarness();
    const initialDocs = harness.controller.getState().documentos.length;

    const okRes = harness.actions.criarReciboGuiado({
      beneficiarioExistenteId: 'pes_beatriz',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_beatriz_1',
      descricaoServico: 'Parcial válida',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 80,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    const badValueRes = harness.actions.criarReciboGuiado({
      beneficiarioExistenteId: 'pes_beatriz',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_beatriz_1',
      descricaoServico: 'Subcentavo inválido',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 0.004,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(okRes.ok).toBe(true);
    expect(badValueRes.ok).toBe(false);
    if (!badValueRes.ok) {
      expect(badValueRes.code).toBe('VALOR_INVALIDO');
    }

    const rendered = harness.flushReactRender();
    expect(rendered.documentos.length).toBe(initialDocs + 1);
    const saldo = getParcelaSaldo(
      rendered,
      rendered.parcelas.find((p) => p.id === 'par_beatriz_1')!
    );
    expect(saldo.saldoRestante).toBe(140);

    const reloaded = loadVersionedDemoState(harness.storage);
    expect(reloaded.status).toBe('loaded');
    expect(reloaded.state.documentos.length).toBe(initialDocs + 1);
  });

  it('sincroniza corretamente múltiplas ações distintas consecutivas no mesmo ciclo sem perda de estado', () => {
    const harness = createBatchedStoreHarness();
    const initialSolCount = harness.controller.getState().solicitacoes.length;
    const pagAlvo = harness.controller.getState().pagamentos[0];
    const liqDivergente = harness.controller
      .getState()
      .liquidacoes.find((l) => l.estadoConciliacao === 'divergente');

    // 4 ações diferentes executadas em sequência antes de renderizar
    harness.actions.updatePerfilDemo({ nome: 'Dra. Helena Atualizada' });
    const token = harness.actions.criarSolicitacaoLink('pes_lucas');
    harness.actions.registrarEventoConfirmacao({
      pagamentoId: pagAlvo.id,
      novoEstado: 'confirmado_por_evidencia',
      dataEfetivaConfirmacao: '2026-12-10',
      origemConfirmacao: 'Conferência bancária',
      evidenciaRef: 'E2E-TEST-01',
    });
    if (liqDivergente) {
      harness.actions.conciliarLiquidacaoComJustificativa(
        liqDivergente.id,
        'Taxa adicional comprovada',
        5
      );
    }

    const rendered = harness.flushReactRender();
    const profPessoa = rendered.pessoas.find(
      (p) => p.id === rendered.executante.pessoaId
    )!;
    expect(profPessoa.nome).toBe('Dra. Helena Atualizada');
    expect(rendered.solicitacoes.length).toBe(initialSolCount + 1);
    const novaSol = rendered.solicitacoes.find((s) => s.tokenSeguro === token)!;
    // O responsável na solicitação criada após updatePerfilDemo já reflete o novo nome!
    expect(novaSol.historicoRevisao[0].responsavel).toBe('Dra. Helena Atualizada');
    expect(getConfirmacaoPagamento(rendered, pagAlvo.id).estado).toBe(
      'confirmado_por_evidencia'
    );
    if (liqDivergente) {
      const liqAtual = rendered.liquidacoes.find((l) => l.id === liqDivergente.id)!;
      expect(liqAtual.estadoConciliacao).toBe('ajustado_com_justificativa');
    }

    const reloaded = loadVersionedDemoState(harness.storage);
    expect(reloaded.status).toBe('loaded');
    expect(
      reloaded.state.pessoas.find((p) => p.id === reloaded.state.executante.pessoaId)?.nome
    ).toBe('Dra. Helena Atualizada');
    expect(reloaded.state.solicitacoes.length).toBe(initialSolCount + 1);
  });

  it('preserva armazenamento corrompido sem sobrescrever até resetDemo explícito', () => {
    const rawCorrupted = '{corrompido-manual}';
    const harness = createBatchedStoreHarness({
      [DEMO_STORAGE_KEY]: rawCorrupted,
    });

    expect(harness.controller.getStorageStatus()).toBe('corrupted');
    expect(harness.controller.canPersist()).toBe(false);

    // Operações em memória não devem sobrescrever o dado corrompido
    harness.actions.updatePerfilDemo({ nome: 'Alteração em memória' });
    expect(harness.storage.getItem(DEMO_STORAGE_KEY)).toBe(rawCorrupted);

    // resetDemo explícito restaura estado inicial e reativa persistência
    harness.actions.resetDemo();
    expect(harness.controller.getStorageStatus()).toBe('loaded');
    expect(harness.controller.canPersist()).toBe(true);

    const reloaded = loadVersionedDemoState(harness.storage);
    expect(reloaded.status).toBe('loaded');
    expect(reloaded.state.conta.id).toBe('conta_demo_01');
  });
});
