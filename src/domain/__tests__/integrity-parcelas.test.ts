import { describe, expect, it } from 'vitest';
import { getParcelaSaldo } from '../engines';
import {
  executeCriarReciboGuiado,
  executeRegistrarPagamentoEmParcela,
  validateParcelaForBeneficiario,
} from '../integrity';
import { createInitialDemoState } from '../seed';
import type { DemoState } from '../types';

function snapshotCounts(state: DemoState) {
  return {
    pessoas: state.pessoas.length,
    cobrancas: state.cobrancas.length,
    parcelas: state.parcelas.length,
    pagamentos: state.pagamentos.length,
    eventosConfirmacao: state.eventosConfirmacao.length,
    alocacoes: state.alocacoes.length,
    liquidacoes: state.liquidacoes.length,
    eventosFinanceiros: state.eventosFinanceiros.length,
    documentos: state.documentos.length,
  };
}

describe('AUD-A01 — Integridade de alocação e saldo de parcelas', () => {
  it('permite pagamento parcial em parcela aberta e conserva saldo restante exato', () => {
    const state = createInitialDemoState();
    // Beatriz (par_beatriz_1): previsto R$ 440, alocado R$ 220, saldo R$ 220
    const res = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_beatriz',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_beatriz_1',
      descricaoServico: 'Acompanhamento quinzenal — pagamento parcial 2',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 100,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const parcela = res.nextState.parcelas.find((p) => p.id === 'par_beatriz_1')!;
    const saldo = getParcelaSaldo(res.nextState, parcela);
    expect(saldo.totalAlocadoConfirmado).toBe(320);
    expect(saldo.saldoRestante).toBe(120);
    expect(saldo.quitada).toBe(false);
    expect(saldo.parcial).toBe(true);
  });

  it('permite quitação exata da parcela zerando saldo restante', () => {
    const state = createInitialDemoState();
    const res = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_beatriz',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_beatriz_1',
      descricaoServico: 'Quitação saldo Beatriz',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 220,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const parcela = res.nextState.parcelas.find((p) => p.id === 'par_beatriz_1')!;
    const saldo = getParcelaSaldo(res.nextState, parcela);
    expect(saldo.totalAlocadoConfirmado).toBe(440);
    expect(saldo.saldoRestante).toBe(0);
    expect(saldo.quitada).toBe(true);
  });

  it('rejeita superalocação no recibo guiado sem produzir mutações parciais', () => {
    const state = createInitialDemoState();
    const before = snapshotCounts(state);

    // Mesmo informando novo pagador válido, a rejeição por superalocação deve ser 100% atômica
    const res = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_beatriz',
      pagadorIgualBeneficiario: false,
      novoPagador: { nome: 'Pagador Teste', cpf: '529.982.247-25' },
      parcelaExistenteId: 'par_beatriz_1', // saldo restante R$ 220
      descricaoServico: 'Tentativa acima do saldo',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 220.01,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe('SUPERALOCACAO_PARCELA');
    expect(snapshotCounts(state)).toEqual(before);
  });

  it('rejeita parcela inexistente, parcela já quitada, valor zero e valor negativo', () => {
    const state = createInitialDemoState();
    const before = snapshotCounts(state);

    const inexistente = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_beatriz',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_inexistente_999',
      descricaoServico: 'Teste',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 100,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(inexistente.ok).toBe(false);
    if (!inexistente.ok) expect(inexistente.code).toBe('PARCELA_INEXISTENTE');

    // par_lucas_1 já está quitada (R$ 240/240)
    const quitada = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_lucas',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_lucas_1',
      descricaoServico: 'Teste quitada',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 10,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(quitada.ok).toBe(false);
    if (!quitada.ok) expect(quitada.code).toBe('PARCELA_QUITADA');

    const valorZero = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_beatriz',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_beatriz_1',
      descricaoServico: 'Teste zero',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 0,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(valorZero.ok).toBe(false);
    if (!valorZero.ok) expect(valorZero.code).toBe('VALOR_INVALIDO');

    const valorNegativo = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_beatriz',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_beatriz_1',
      descricaoServico: 'Teste negativo',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: -50,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(valorNegativo.ok).toBe(false);
    if (!valorNegativo.ok) expect(valorNegativo.code).toBe('VALOR_INVALIDO');

    expect(snapshotCounts(state)).toEqual(before);
  });

  it('rejeita superalocação e valor inválido também em registrarPagamentoEmParcela', () => {
    const state = createInitialDemoState();
    const resOver = executeRegistrarPagamentoEmParcela(state, {
      parcelaId: 'par_beatriz_1',
      pagadorPessoaId: 'pes_beatriz',
      valorBruto: 300,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(resOver.ok).toBe(false);
    if (!resOver.ok) expect(resOver.code).toBe('SUPERALOCACAO_PARCELA');

    const resZero = executeRegistrarPagamentoEmParcela(state, {
      parcelaId: 'par_beatriz_1',
      pagadorPessoaId: 'pes_beatriz',
      valorBruto: 0,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(resZero.ok).toBe(false);
    if (!resZero.ok) expect(resZero.code).toBe('VALOR_INVALIDO');
  });
});

describe('AUD-A02 — Integridade de vínculo entre beneficiário e parcela', () => {
  it('aceita vínculo quando a parcela pertence à cobrança do beneficiário selecionado', () => {
    const state = createInitialDemoState();
    // par_marina_2 pertence a cob_marina_800 (beneficiario: pes_marina, plano: pln_marina_4x800)
    const res = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_marina',
      pagadorIgualBeneficiario: false,
      pagadorExistenteId: 'pes_roberto',
      parcelaExistenteId: 'par_marina_2',
      descricaoServico: 'Parcela 2/2 — Marina Azevedo',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 400,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.beneficiarioPessoaId).toBe('pes_marina');
    expect(res.data.pagadorPessoaId).toBe('pes_roberto');
    expect(res.data.planoId).toBe('pln_marina_4x800');
  });

  it('rejeita parcela de outro beneficiário sem criar documento ou pagamento', () => {
    const state = createInitialDemoState();
    const before = snapshotCounts(state);

    const res = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_lucas',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_marina_2',
      descricaoServico: 'Tentativa divergente',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 200,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe('BENEFICIARIO_DIVERGENTE_PARCELA');
    expect(snapshotCounts(state)).toEqual(before);
  });

  it('rejeita herança de parcela existente ao cadastrar nova pessoa sem criar Pessoa parcial', () => {
    const state = createInitialDemoState();
    const before = snapshotCounts(state);

    const res = executeCriarReciboGuiado(state, {
      novoBeneficiario: {
        nome: 'Clara Nova Pessoa',
        cpf: '529.982.247-25',
      },
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_marina_2',
      descricaoServico: 'Tentativa nova pessoa em parcela existente',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 200,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe('BENEFICIARIO_DIVERGENTE_PARCELA');
    expect(snapshotCounts(state)).toEqual(before);
  });

  it('validateParcelaForBeneficiario descarta prefill incompatível na transição de beneficiário', () => {
    const state = createInitialDemoState();

    const compat = validateParcelaForBeneficiario(state, 'par_marina_2', 'pes_marina');
    expect(compat.ok).toBe(true);

    const divergente = validateParcelaForBeneficiario(state, 'par_marina_2', 'pes_beatriz');
    expect(divergente.ok).toBe(false);
    if (!divergente.ok) expect(divergente.code).toBe('BENEFICIARIO_DIVERGENTE_PARCELA');

    const semBeneficiario = validateParcelaForBeneficiario(state, 'par_marina_2', undefined);
    expect(semBeneficiario.ok).toBe(false);
    if (!semBeneficiario.ok)
      expect(semBeneficiario.code).toBe('BENEFICIARIO_DIVERGENTE_PARCELA');
  });
});
