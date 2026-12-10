import { describe, expect, it } from 'vitest';
import {
  fromCents,
  getParcelaSaldo,
  normalizeMonetaryValue,
  normalizePositiveMonetaryValue,
  toCents,
} from '../engines';
import {
  executeCriarReciboGuiado,
  executeRegistrarPagamentoEmParcela,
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

describe('REC-F1-COR-01.1 (Correção A) — Integridade monetária em centavos inteiros', () => {
  it('aplica política única de conversão e arredondamento half-up em centavos', () => {
    expect(toCents(0.004)).toBe(0);
    expect(toCents(0.005)).toBe(1);
    expect(toCents(0.01)).toBe(1);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(220.004)).toBe(22000);
    expect(toCents(220.005)).toBe(22001);
    expect(fromCents(22001)).toBe(220.01);
    expect(normalizeMonetaryValue(100.335)).toBe(100.34);

    expect(normalizePositiveMonetaryValue(0.004).ok).toBe(false);
    expect(normalizePositiveMonetaryValue(0).ok).toBe(false);
    expect(normalizePositiveMonetaryValue(-0.01).ok).toBe(false);
    expect(normalizePositiveMonetaryValue(Number.NaN).ok).toBe(false);
    expect(normalizePositiveMonetaryValue(Number.POSITIVE_INFINITY).ok).toBe(false);
    expect(normalizePositiveMonetaryValue(Number.NEGATIVE_INFINITY).ok).toBe(false);

    const halfCent = normalizePositiveMonetaryValue(0.005);
    expect(halfCent).toEqual({ ok: true, cents: 1, value: 0.01 });

    const oneCent = normalizePositiveMonetaryValue(0.01);
    expect(oneCent).toEqual({ ok: true, cents: 1, value: 0.01 });
  });

  it('rejeita R$ 0,004, zero, negativos, NaN e Infinity em criarReciboGuiado sem mutações parciais', () => {
    const state = createInitialDemoState();
    const before = snapshotCounts(state);
    const invalidValues = [
      0.004,
      0.001,
      0,
      -0.01,
      -100,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];

    for (const valorBruto of invalidValues) {
      const res = executeCriarReciboGuiado(state, {
        beneficiarioExistenteId: 'pes_beatriz',
        pagadorIgualBeneficiario: false,
        novoPagador: { nome: 'Pagador Rejeitado', cpf: '529.982.247-25' },
        parcelaExistenteId: 'par_beatriz_1',
        descricaoServico: 'Teste valor inválido',
        dataPrestacao: '2026-12-10',
        dataPagamento: '2026-12-10',
        valorBruto,
        meioPagamento: 'pix',
        nivelConfirmacao: 'confirmado_por_evidencia',
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('VALOR_INVALIDO');
      }
    }

    expect(snapshotCounts(state)).toEqual(before);
  });

  it('rejeita R$ 0,004, zero, negativos, NaN e Infinity em registrarPagamentoEmParcela sem mutações parciais', () => {
    const state = createInitialDemoState();
    const before = snapshotCounts(state);
    const invalidValues = [
      0.004,
      0.0001,
      0,
      -0.01,
      -25,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];

    for (const valorBruto of invalidValues) {
      const res = executeRegistrarPagamentoEmParcela(state, {
        parcelaId: 'par_beatriz_1',
        pagadorPessoaId: 'pes_beatriz',
        valorBruto,
        dataEfetiva: '2026-12-10',
        meioPagamento: 'pix',
        nivelConfirmacao: 'confirmado_por_evidencia',
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('VALOR_INVALIDO');
      }
    }

    expect(snapshotCounts(state)).toEqual(before);
  });

  it('aceita R$ 0,005 (normalizado para R$ 0,01) e R$ 0,01 em ambos os fluxos persistindo centavos exatos', () => {
    const state = createInitialDemoState();

    // criarReciboGuiado com 0.005 -> normaliza half-up para 0.01
    const resRecibo = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_beatriz',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_beatriz_1', // saldo 220.00
      descricaoServico: 'Ajuste mínimo',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 0.005,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(resRecibo.ok).toBe(true);
    if (!resRecibo.ok) return;
    expect(resRecibo.data.valorBruto).toBe(0.01);
    const pag1 = resRecibo.nextState.pagamentos.find(
      (p) => p.id === resRecibo.data.pagamentoId
    )!;
    expect(pag1.valorBruto).toBe(0.01);

    const par1 = resRecibo.nextState.parcelas.find((p) => p.id === 'par_beatriz_1')!;
    const saldo1 = getParcelaSaldo(resRecibo.nextState, par1);
    expect(saldo1.saldoRestanteCents).toBe(21999);
    expect(saldo1.saldoRestante).toBe(219.99);

    // registrarPagamentoEmParcela com 0.01 exato sobre o estado atualizado
    const resParc = executeRegistrarPagamentoEmParcela(resRecibo.nextState, {
      parcelaId: 'par_beatriz_1',
      pagadorPessoaId: 'pes_beatriz',
      valorBruto: 0.01,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(resParc.ok).toBe(true);
    if (!resParc.ok) return;
    expect(resParc.data.valorBruto).toBe(0.01);

    const par2 = resParc.nextState.parcelas.find((p) => p.id === 'par_beatriz_1')!;
    const saldo2 = getParcelaSaldo(resParc.nextState, par2);
    expect(saldo2.saldoRestanteCents).toBe(21998);
    expect(saldo2.saldoRestante).toBe(219.98);
  });

  it('bloqueia superalocação de 1 centavo (220.01 e 220.005 -> 220.01) em ambos os fluxos sem mutação parcial', () => {
    const state = createInitialDemoState();
    const before = snapshotCounts(state);

    for (const excessValue of [220.01, 220.005]) {
      const r1 = executeCriarReciboGuiado(state, {
        beneficiarioExistenteId: 'pes_beatriz',
        pagadorIgualBeneficiario: false,
        novoPagador: { nome: 'Pagador Excesso', cpf: '529.982.247-25' },
        parcelaExistenteId: 'par_beatriz_1', // saldo 220.00
        descricaoServico: 'Excesso de 1 centavo',
        dataPrestacao: '2026-12-10',
        dataPagamento: '2026-12-10',
        valorBruto: excessValue,
        meioPagamento: 'pix',
        nivelConfirmacao: 'confirmado_por_evidencia',
      });
      expect(r1.ok).toBe(false);
      if (!r1.ok) expect(r1.code).toBe('SUPERALOCACAO_PARCELA');

      const r2 = executeRegistrarPagamentoEmParcela(state, {
        parcelaId: 'par_beatriz_1',
        pagadorPessoaId: 'pes_beatriz',
        valorBruto: excessValue,
        dataEfetiva: '2026-12-10',
        meioPagamento: 'pix',
        nivelConfirmacao: 'confirmado_por_evidencia',
      });
      expect(r2.ok).toBe(false);
      if (!r2.ok) expect(r2.code).toBe('SUPERALOCACAO_PARCELA');
    }

    expect(snapshotCounts(state)).toEqual(before);
  });

  it('preserva precisão em pagamentos parciais fracionários e quitação exata (100.33 + 119.67 = 220.00 e 220.004 -> 220.00)', () => {
    const state = createInitialDemoState();

    // Parcial 1: 100.33
    const p1 = executeRegistrarPagamentoEmParcela(state, {
      parcelaId: 'par_beatriz_1',
      pagadorPessoaId: 'pes_beatriz',
      valorBruto: 100.33,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(p1.ok).toBe(true);
    if (!p1.ok) return;

    const parAfterP1 = p1.nextState.parcelas.find((p) => p.id === 'par_beatriz_1')!;
    const saldoAfterP1 = getParcelaSaldo(p1.nextState, parAfterP1);
    expect(saldoAfterP1.saldoRestanteCents).toBe(11967);
    expect(saldoAfterP1.saldoRestante).toBe(119.67);
    expect(saldoAfterP1.parcial).toBe(true);
    expect(saldoAfterP1.quitada).toBe(false);

    // Tentativa de 119.68 (1 centavo acima) deve falhar
    const over = executeRegistrarPagamentoEmParcela(p1.nextState, {
      parcelaId: 'par_beatriz_1',
      pagadorPessoaId: 'pes_beatriz',
      valorBruto: 119.68,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.code).toBe('SUPERALOCACAO_PARCELA');

    // Quitação exata com 119.67
    const p2 = executeCriarReciboGuiado(p1.nextState, {
      beneficiarioExistenteId: 'pes_beatriz',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_beatriz_1',
      descricaoServico: 'Quitação complementar exata',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 119.67,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(p2.ok).toBe(true);
    if (!p2.ok) return;

    const parAfterP2 = p2.nextState.parcelas.find((p) => p.id === 'par_beatriz_1')!;
    const saldoAfterP2 = getParcelaSaldo(p2.nextState, parAfterP2);
    expect(saldoAfterP2.saldoRestanteCents).toBe(0);
    expect(saldoAfterP2.saldoRestante).toBe(0);
    expect(saldoAfterP2.quitada).toBe(true);
    expect(saldoAfterP2.parcial).toBe(false);

    // Quitação com 220.004 (normaliza para 220.00 exato) sobre estado original
    const pExactRounded = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_beatriz',
      pagadorIgualBeneficiario: true,
      parcelaExistenteId: 'par_beatriz_1',
      descricaoServico: 'Quitação com arredondamento para 220,00',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 220.004,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(pExactRounded.ok).toBe(true);
    if (!pExactRounded.ok) return;
    expect(pExactRounded.data.valorBruto).toBe(220);
    const parExact = pExactRounded.nextState.parcelas.find(
      (p) => p.id === 'par_beatriz_1'
    )!;
    expect(getParcelaSaldo(pExactRounded.nextState, parExact).quitada).toBe(true);
  });
});
