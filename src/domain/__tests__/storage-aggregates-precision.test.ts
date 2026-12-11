import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  fromCents,
  MAX_SAFE_CENTS,
  normalizePositiveMonetaryValue,
  toCents,
  validatePersistedMonetaryValue,
} from '../engines';
import { createInitialDemoState, DEMO_STORAGE_KEY } from '../seed';
import {
  CURRENT_STORAGE_SCHEMA_VERSION,
  DEMO_STORAGE_BACKUP_KEY,
  loadVersionedDemoState,
  validateDemoStateStructure,
  type StorageLike,
} from '../storage';
import { DemoProvider, useDemo } from '../store';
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

function cloneState(): DemoState {
  return JSON.parse(JSON.stringify(createInitialDemoState())) as DemoState;
}

function wrapV2(data: unknown): string {
  return JSON.stringify({
    schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
    savedAt: '2026-12-10T18:00:00Z',
    data,
  });
}

function assertRejectedWithoutOverwrite(candidate: unknown) {
  expect(validateDemoStateStructure(candidate)).toBe(false);
  const raw = wrapV2(candidate);
  const storage = createMemoryStorage({ [DEMO_STORAGE_KEY]: raw });
  const loaded = loadVersionedDemoState(storage);
  expect(loaded.status).toBe('corrupted');
  expect(loaded.canPersist).toBe(false);
  expect(storage.getItem(DEMO_STORAGE_KEY)).toBe(raw);
}

describe('REC-F1-COR-01.2 (Correção A) — Integridade agregada das alocações no armazenamento', () => {
  it('1. aceita pagamento distribuído em duas alocações ativas cuja soma equivale ao valor bruto para o mesmo beneficiário', () => {
    const state = cloneState();
    // Cria uma cobrança de Marina com 2 parcelas abertas e um único pagamento de R$ 300,00 dividido em 120,45 + 179,55
    state.cobrancas.push({
      id: 'cob_marina_split',
      contaId: state.conta.id,
      prestadorEmissorId: state.emissor.id,
      beneficiarioPessoaId: 'pes_marina',
      pagadorPrevistoPessoaId: 'pes_roberto',
      descricao: 'Sessões complementares Marina',
      valorContratado: 300,
      criadaEm: '2026-12-10',
    });
    state.parcelas.push(
      {
        id: 'par_marina_split_1',
        cobrancaId: 'cob_marina_split',
        numero: 1,
        totalParcelas: 2,
        vencimento: '2026-12-10',
        valorPrevisto: 120.45,
      },
      {
        id: 'par_marina_split_2',
        cobrancaId: 'cob_marina_split',
        numero: 2,
        totalParcelas: 2,
        vencimento: '2026-12-20',
        valorPrevisto: 179.55,
      }
    );
    state.pagamentos.push({
      id: 'pag_marina_split',
      contaId: state.conta.id,
      pagadorPessoaId: 'pes_roberto',
      dataEfetiva: '2026-12-10',
      valorBruto: 300,
      meioPagamento: 'pix',
    });
    state.eventosConfirmacao.push({
      id: 'evc_marina_split',
      pagamentoId: 'pag_marina_split',
      sequenciaEvento: 1,
      estadoAnterior: 'nao_confirmado',
      novoEstado: 'confirmado_por_evidencia',
      dataEfetivaConfirmacao: '2026-12-10',
      registradoEm: '2026-12-10T10:00:00-03:00',
      usuarioResponsavel: 'Dra. Clara Nogueira',
      origemConfirmacao: 'Extrato Pix',
    });
    state.alocacoes.push(
      {
        id: 'alo_marina_split_1',
        pagamentoId: 'pag_marina_split',
        parcelaId: 'par_marina_split_1',
        valorAlocado: 120.45,
        dataAlocacao: '2026-12-10',
        estadoAlocacao: 'ativa',
      },
      {
        id: 'alo_marina_split_2',
        pagamentoId: 'pag_marina_split',
        parcelaId: 'par_marina_split_2',
        valorAlocado: 179.55,
        dataAlocacao: '2026-12-10',
        estadoAlocacao: 'ativa',
      }
    );

    expect(validateDemoStateStructure(state)).toBe(true);
  });

  it('2. rejeita pagamento cujas alocações ativas ultrapassam o valor bruto (inclusive por 1 centavo)', () => {
    const state = cloneState();
    // pag_marina_1 tem valorBruto = 400 e já possui alo_marina_1 = 400 em par_marina_1.
    // Adicionar 0.01 na par_marina_2 (mesmo beneficiário, saldo aberto 400) viola o limite do pagamento (400.01 > 400.00).
    state.alocacoes.push({
      id: 'alo_marina_excesso_pag',
      pagamentoId: 'pag_marina_1',
      parcelaId: 'par_marina_2',
      valorAlocado: 0.01,
      dataAlocacao: '2026-12-10',
      estadoAlocacao: 'ativa',
    });

    assertRejectedWithoutOverwrite(state);
  });

  it('3. aceita parcela com múltiplas alocações confirmadas exatamente iguais ao valor previsto', () => {
    const state = cloneState();
    // par_beatriz_1: valorPrevisto = 440, já possui alo_beatriz_p1 = 220 (confirmado).
    // Adiciona pagamento confirmado de exatos R$ 220,00 -> soma confirmada = 440,00 === 440,00.
    state.pagamentos.push({
      id: 'pag_beatriz_p2_exato',
      contaId: state.conta.id,
      pagadorPessoaId: 'pes_beatriz',
      dataEfetiva: '2026-12-10',
      valorBruto: 220,
      meioPagamento: 'pix',
    });
    state.eventosConfirmacao.push({
      id: 'evc_beatriz_p2_exato',
      pagamentoId: 'pag_beatriz_p2_exato',
      sequenciaEvento: 1,
      estadoAnterior: 'nao_confirmado',
      novoEstado: 'confirmado_por_evidencia',
      dataEfetivaConfirmacao: '2026-12-10',
      registradoEm: '2026-12-10T11:00:00-03:00',
      usuarioResponsavel: 'Dra. Clara Nogueira',
      origemConfirmacao: 'Extrato Pix',
    });
    state.alocacoes.push({
      id: 'alo_beatriz_p2_exato',
      pagamentoId: 'pag_beatriz_p2_exato',
      parcelaId: 'par_beatriz_1',
      valorAlocado: 220,
      dataAlocacao: '2026-12-10',
      estadoAlocacao: 'ativa',
    });

    expect(validateDemoStateStructure(state)).toBe(true);
  });

  it('4. rejeita parcela cujas alocações ativas confirmadas ultrapassam o valor previsto (inclusive por 1 centavo)', () => {
    const state = cloneState();
    // par_beatriz_1: valorPrevisto = 440, já alocado confirmado = 220.
    // Novo pagamento confirmado de 220.01 -> total confirmado 440.01 > 440.00.
    state.pagamentos.push({
      id: 'pag_beatriz_excesso',
      contaId: state.conta.id,
      pagadorPessoaId: 'pes_beatriz',
      dataEfetiva: '2026-12-10',
      valorBruto: 220.01,
      meioPagamento: 'pix',
    });
    state.eventosConfirmacao.push({
      id: 'evc_beatriz_excesso',
      pagamentoId: 'pag_beatriz_excesso',
      sequenciaEvento: 1,
      estadoAnterior: 'nao_confirmado',
      novoEstado: 'confirmado_por_evidencia',
      dataEfetivaConfirmacao: '2026-12-10',
      registradoEm: '2026-12-10T11:05:00-03:00',
      usuarioResponsavel: 'Dra. Clara Nogueira',
      origemConfirmacao: 'Extrato Pix',
    });
    state.alocacoes.push({
      id: 'alo_beatriz_excesso',
      pagamentoId: 'pag_beatriz_excesso',
      parcelaId: 'par_beatriz_1',
      valorAlocado: 220.01,
      dataAlocacao: '2026-12-10',
      estadoAlocacao: 'ativa',
    });

    assertRejectedWithoutOverwrite(state);
  });

  it('5. exclui alocações canceladas dos totais ativos por pagamento, por parcela e da restrição de beneficiário', () => {
    const state = cloneState();
    // pag_marina_1 (400) já tem alo_marina_1 ativa de 400 em par_marina_1 (Marina).
    // Uma alocação CANCELADA de R$ 400 (mesmo apontando para outra parcela/outro beneficiário)
    // não deve somar nos totais ativos nem violar o limite do pagamento/parcela/beneficiário.
    state.alocacoes.push({
      id: 'alo_marina_cancelada_hist',
      pagamentoId: 'pag_marina_1',
      parcelaId: 'par_lucas_1', // parcela já quitada e de outro beneficiário, mas alocação está cancelada
      valorAlocado: 400,
      dataAlocacao: '2026-11-11',
      estadoAlocacao: 'cancelada',
    });

    expect(validateDemoStateStructure(state)).toBe(true);
  });

  it('6. exclui pagamentos não confirmados (sem evento ou revertidos pela máquina temporal) do saldo confirmado da parcela', () => {
    const state = cloneState();
    // par_lucas_1 já está quitada (240 / 240 confirmados).
    // Um pagamento importado/pendente ('nao_confirmado') alocado à par_lucas_1 não consome saldo confirmado.
    state.pagamentos.push(
      {
        id: 'pag_lucas_nao_conf_1',
        contaId: state.conta.id,
        pagadorPessoaId: 'pes_lucas',
        dataEfetiva: '2026-12-10',
        valorBruto: 240,
        meioPagamento: 'pix',
      },
      {
        id: 'pag_lucas_revertido_nao_conf',
        contaId: state.conta.id,
        pagadorPessoaId: 'pes_lucas',
        dataEfetiva: '2026-12-10',
        valorBruto: 100,
        meioPagamento: 'pix',
      }
    );
    // Segundo pagamento foi confirmado e depois retificado para nao_confirmado na linha temporal
    state.eventosConfirmacao.push(
      {
        id: 'evc_lucas_rev_1',
        pagamentoId: 'pag_lucas_revertido_nao_conf',
        sequenciaEvento: 1,
        estadoAnterior: 'nao_confirmado',
        novoEstado: 'confirmado_por_evidencia',
        dataEfetivaConfirmacao: '2026-12-09',
        registradoEm: '2026-12-09T10:00:00-03:00',
        usuarioResponsavel: 'Dra. Clara Nogueira',
        origemConfirmacao: 'Registro inicial',
      },
      {
        id: 'evc_lucas_rev_2',
        pagamentoId: 'pag_lucas_revertido_nao_conf',
        sequenciaEvento: 2,
        estadoAnterior: 'confirmado_por_evidencia',
        novoEstado: 'nao_confirmado',
        dataEfetivaConfirmacao: '2026-12-10',
        registradoEm: '2026-12-10T10:00:00-03:00',
        usuarioResponsavel: 'Dra. Clara Nogueira',
        origemConfirmacao: 'Retificação — comprovante não localizado',
        justificativaRetificacao: 'Estorno de confirmação prévia',
      }
    );
    state.alocacoes.push(
      {
        id: 'alo_lucas_nao_conf_1',
        pagamentoId: 'pag_lucas_nao_conf_1',
        parcelaId: 'par_lucas_1',
        valorAlocado: 240,
        dataAlocacao: '2026-12-10',
        estadoAlocacao: 'ativa',
      },
      {
        id: 'alo_lucas_rev_nao_conf',
        pagamentoId: 'pag_lucas_revertido_nao_conf',
        parcelaId: 'par_lucas_1',
        valorAlocado: 100,
        dataAlocacao: '2026-12-10',
        estadoAlocacao: 'ativa',
      }
    );

    expect(validateDemoStateStructure(state)).toBe(true);
  });

  it('7. rejeita pagamento com alocações ativas direcionadas a parcelas de beneficiários diferentes', () => {
    const state = cloneState();
    // Um único pagamento de R$ 200,00 dividido em R$ 100 para Marina (par_marina_2) e R$ 100 para Beatriz (par_beatriz_1)
    // Embora respeite soma do pagamento (200 <= 200) e saldos das parcelas, viola beneficiário único!
    state.pagamentos.push({
      id: 'pag_misto_bens',
      contaId: state.conta.id,
      pagadorPessoaId: 'pes_roberto',
      dataEfetiva: '2026-12-10',
      valorBruto: 200,
      meioPagamento: 'pix',
    });
    state.eventosConfirmacao.push({
      id: 'evc_misto_bens',
      pagamentoId: 'pag_misto_bens',
      sequenciaEvento: 1,
      estadoAnterior: 'nao_confirmado',
      novoEstado: 'confirmado_por_evidencia',
      dataEfetivaConfirmacao: '2026-12-10',
      registradoEm: '2026-12-10T12:00:00-03:00',
      usuarioResponsavel: 'Dra. Clara Nogueira',
      origemConfirmacao: 'Pix',
    });
    state.alocacoes.push(
      {
        id: 'alo_misto_marina',
        pagamentoId: 'pag_misto_bens',
        parcelaId: 'par_marina_2',
        valorAlocado: 100,
        dataAlocacao: '2026-12-10',
        estadoAlocacao: 'ativa',
      },
      {
        id: 'alo_misto_beatriz',
        pagamentoId: 'pag_misto_bens',
        parcelaId: 'par_beatriz_1',
        valorAlocado: 100,
        dataAlocacao: '2026-12-10',
        estadoAlocacao: 'ativa',
      }
    );

    assertRejectedWithoutOverwrite(state);
  });
});

describe('REC-F1-COR-01.2 (Correção B) — Precisão monetária persistida e limites seguros de inteiros', () => {
  it('8. aceita valores persistidos normalizados com até 2 casas decimais e distingue regras de zero por entidade', () => {
    expect(validatePersistedMonetaryValue(0.01)).toEqual({
      ok: true,
      cents: 1,
      value: 0.01,
    });
    expect(validatePersistedMonetaryValue(285.33)).toEqual({
      ok: true,
      cents: 28533,
      value: 285.33,
    });
    expect(validatePersistedMonetaryValue(274.4)).toEqual({
      ok: true,
      cents: 27440,
      value: 274.4,
    });
    expect(validatePersistedMonetaryValue(0, { allowZero: true })).toEqual({
      ok: true,
      cents: 0,
      value: 0,
    });
    expect(validatePersistedMonetaryValue(0, { allowZero: false })).toEqual({
      ok: false,
      reason: 'not_allowed_sign',
    });

    // Zero legítimo em serviço, liquidação e taxa/ajuste deve ser aceito no estado completo
    const stateWithLegitimateZeros = cloneState();
    stateWithLegitimateZeros.servicos[0].valorPadrao = 0;
    stateWithLegitimateZeros.liquidacoes[0].valorPrevisto = 0;
    stateWithLegitimateZeros.liquidacoes[0].valorEfetivamenteLiquidado = 0;
    stateWithLegitimateZeros.eventosFinanceiros[0].valor = 0; // taxa_adquirencia
    expect(validateDemoStateStructure(stateWithLegitimateZeros)).toBe(true);

    // Zero em estorno efetivo deve ser rejeitado
    const stateZeroEstorno = cloneState();
    const estorno = stateZeroEstorno.eventosFinanceiros.find(
      (e) => e.natureza === 'estorno'
    )!;
    estorno.valor = 0;
    assertRejectedWithoutOverwrite(stateZeroEstorno);
  });

  it('9. rejeita valor persistido de 0.005 (não normalizado) em todas as entidades monetárias sem sobrescrever o storage', () => {
    expect(validatePersistedMonetaryValue(0.005)).toEqual({
      ok: false,
      reason: 'not_normalized',
    });
    expect(validatePersistedMonetaryValue(0.005, { allowZero: true })).toEqual({
      ok: false,
      reason: 'not_normalized',
    });

    const mutations: Array<(s: DemoState) => void> = [
      (s) => {
        s.servicos[0].valorPadrao = 0.005;
      },
      (s) => {
        s.planos[0].valorContratado = 0.005;
      },
      (s) => {
        s.cobrancas[0].valorContratado = 0.005;
      },
      (s) => {
        s.parcelas[0].valorPrevisto = 0.005;
      },
      (s) => {
        s.pagamentos[0].valorBruto = 0.005;
      },
      (s) => {
        s.alocacoes[0].valorAlocado = 0.005;
      },
      (s) => {
        s.documentos[0].valorBruto = 0.005;
      },
      (s) => {
        s.liquidacoes[0].valorPrevisto = 0.005;
      },
      (s) => {
        s.liquidacoes[0].valorEfetivamenteLiquidado = 0.005;
      },
      (s) => {
        s.eventosFinanceiros[0].valor = 0.005;
      },
    ];

    for (const mutate of mutations) {
      const s = cloneState();
      mutate(s);
      assertRejectedWithoutOverwrite(s);
    }
  });

  it('10. rejeita valor persistido de 0.004 e demais frações subcentavo (ex.: 10.123)', () => {
    expect(validatePersistedMonetaryValue(0.004)).toEqual({
      ok: false,
      reason: 'not_normalized',
    });
    expect(validatePersistedMonetaryValue(0.004, { allowZero: true })).toEqual({
      ok: false,
      reason: 'not_normalized',
    });
    expect(validatePersistedMonetaryValue(10.123)).toEqual({
      ok: false,
      reason: 'not_normalized',
    });

    const s1 = cloneState();
    s1.pagamentos[0].valorBruto = 0.004;
    assertRejectedWithoutOverwrite(s1);

    const s2 = cloneState();
    s2.liquidacoes[0].valorPrevisto = 0.004;
    assertRejectedWithoutOverwrite(s2);

    const s3 = cloneState();
    s3.documentos[0].valorBruto = 240.004;
    assertRejectedWithoutOverwrite(s3);
  });

  it('11. rejeita valores monetários não finitos (NaN, Infinity, -Infinity)', () => {
    for (const bad of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      expect(Number.isNaN(toCents(bad))).toBe(true);
      expect(normalizePositiveMonetaryValue(bad).ok).toBe(false);
      expect(validatePersistedMonetaryValue(bad)).toEqual({
        ok: false,
        reason: 'not_finite',
      });

      const s = cloneState();
      s.pagamentos[0].valorBruto = bad;
      expect(validateDemoStateStructure(s)).toBe(false);
    }
  });

  it('12. impede aceitação silenciosa de valores acima da precisão segura de inteiros em centavos', () => {
    // Valores cujo total em centavos ultrapassa Number.MAX_SAFE_INTEGER (9007199254740991)
    const unsafeValues = [
      90071992547409.92,
      1e14,
      1e15,
      Number.MAX_SAFE_INTEGER,
      -1e15,
    ];

    for (const unsafe of unsafeValues) {
      expect(Number.isNaN(toCents(unsafe))).toBe(true);
      expect(validatePersistedMonetaryValue(unsafe, { allowZero: true })).toEqual({
        ok: false,
        reason: 'out_of_safe_range',
      });
      if (unsafe > 0) {
        expect(normalizePositiveMonetaryValue(unsafe).ok).toBe(false);
      }
    }

    // fromCents também rejeita inteiros fora de safe range
    expect(Number.isNaN(fromCents(MAX_SAFE_CENTS + 1))).toBe(true);

    // Valor grande porém dentro da faixa segura de centavos continua aceito (sem limite comercial arbitrário)
    expect(toCents(90071992547409)).toBe(9007199254740900);
    expect(validatePersistedMonetaryValue(90071992547409)).toEqual({
      ok: true,
      cents: 9007199254740900,
      value: 90071992547409,
    });

    // Estado persistido com valor acima da precisão segura é rejeitado sem sobrescrever storage
    const s = cloneState();
    s.planos[0].valorContratado = 1e14;
    assertRejectedWithoutOverwrite(s);
  });

  it('13 & 14. preserva dados legados legítimos na migração v1->v2 com backup e rejeita legado inválido sem sobrescrita', () => {
    // Legado v1 legítimo migra sem alteração indevida de valores e preserva backup integral
    const legacyValid = cloneState();
    legacyValid.conta.nome = 'Consultório Legado Íntegro';
    const rawValid = JSON.stringify(legacyValid);
    const storageValid = createMemoryStorage({ [DEMO_STORAGE_KEY]: rawValid });

    const migrated = loadVersionedDemoState(storageValid, {
      nowIso: '2026-12-10T19:00:00Z',
    });
    expect(migrated.status).toBe('migrated');
    expect(migrated.canPersist).toBe(true);
    expect(migrated.state.conta.nome).toBe('Consultório Legado Íntegro');
    expect(storageValid.getItem(DEMO_STORAGE_BACKUP_KEY)).toBe(rawValid);

    // Legado v1 com valor não normalizado (0.005) ou superalocação é rejeitado sem sobrescrever a chave principal
    const legacyInvalid = cloneState();
    legacyInvalid.pagamentos[0].valorBruto = 0.005;
    const rawInvalid = JSON.stringify(legacyInvalid);
    const storageInvalid = createMemoryStorage({ [DEMO_STORAGE_KEY]: rawInvalid });

    const rejected = loadVersionedDemoState(storageInvalid);
    expect(rejected.status).toBe('corrupted');
    expect(rejected.canPersist).toBe(false);
    expect(storageInvalid.getItem(DEMO_STORAGE_KEY)).toBe(rawInvalid);
    expect(storageInvalid.getItem(DEMO_STORAGE_BACKUP_KEY)).toBeNull();
  });
});

describe('REC-F1-COR-01.2 (Seção 5) — Comprovação complementar de integração com DemoProvider real', () => {
  it('monta DemoProvider real, executa duas operações consecutivas via useDemo antes de nova renderização e hidrata nova montagem a partir da persistência local', () => {
    const storage = createMemoryStorage();
    const globalRef = globalThis as unknown as { window?: unknown };
    const hadWindow = 'window' in globalRef;
    const prevWindow = globalRef.window;

    globalRef.window = {
      localStorage: storage,
      setTimeout: () => 0,
    };

    try {
      let capturedCtx: ReturnType<typeof useDemo> | null = null;

      function Probe() {
        capturedCtx = useDemo();
        return React.createElement(
          'span',
          null,
          `${capturedCtx.state.documentos.length}:${capturedCtx.state.pagamentos.length}`
        );
      }

      const initialHtml = renderToStaticMarkup(
        React.createElement(DemoProvider, null, React.createElement(Probe))
      );
      expect(initialHtml).toBe('<span>3:8</span>');
      expect(capturedCtx).not.toBeNull();

      // Duas operações consecutivas executadas diretamente pelas ações do DemoProvider real
      // ANTES de qualquer nova renderização React
      const r1 = capturedCtx!.criarReciboGuiado({
        beneficiarioExistenteId: 'pes_lucas',
        pagadorIgualBeneficiario: true,
        descricaoServico: 'Integração DemoProvider 1',
        dataPrestacao: '2026-12-10',
        dataPagamento: '2026-12-10',
        valorBruto: 150,
        meioPagamento: 'pix',
        nivelConfirmacao: 'confirmado_por_evidencia',
      });

      const r2 = capturedCtx!.criarReciboGuiado({
        beneficiarioExistenteId: 'pes_marina',
        pagadorIgualBeneficiario: true,
        descricaoServico: 'Integração DemoProvider 2',
        dataPrestacao: '2026-12-10',
        dataPagamento: '2026-12-10',
        valorBruto: 175.5,
        meioPagamento: 'pix',
        nivelConfirmacao: 'confirmado_por_evidencia',
      });

      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
      if (!r1.ok || !r2.ok) return;
      expect(r1.data.numeroAuxiliar).toBe('AUX-2026-0043');
      expect(r2.data.numeroAuxiliar).toBe('AUX-2026-0044');

      // Persistência local contém ambos os registros validados em v2
      const loaded = loadVersionedDemoState(storage);
      expect(loaded.status).toBe('loaded');
      expect(loaded.state.documentos.length).toBe(5);
      expect(loaded.state.pagamentos.length).toBe(10);

      // Nova montagem do DemoProvider real hidrata exatamente o estado acumulado
      const rehydratedHtml = renderToStaticMarkup(
        React.createElement(DemoProvider, null, React.createElement(Probe))
      );
      expect(rehydratedHtml).toBe('<span>5:10</span>');
    } finally {
      if (hadWindow) {
        globalRef.window = prevWindow;
      } else {
        delete globalRef.window;
      }
    }
  });
});
