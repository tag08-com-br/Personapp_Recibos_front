import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  CreditCard,
  Sparkles,
} from 'lucide-react';
import { useDemo, type GuidedReceiptPrefill } from '../domain/store';
import {
  formatBRL,
  formatDateBR,
  getMeioLabel,
  getParcelaSaldo,
} from '../domain/engines';
import type {
  EstadoConfirmacaoPagamento,
  EstadoSessao,
  MeioPagamento,
} from '../domain/types';

interface PlansSessionsViewProps {
  onOpenGuidedWithPrefill: (prefill: GuidedReceiptPrefill) => void;
}

const PLAN_ACCENT_BAR: Record<string, string> = {
  lavender: 'bg-lavender',
  peach: 'bg-peach',
  sky: 'bg-sky',
  pink: 'bg-pink',
  sun: 'bg-sun',
  lime: 'bg-lime',
};

const SESSION_STATES: { id: EstadoSessao; label: string }[] = [
  { id: 'agendada', label: 'Agendada' },
  { id: 'realizada', label: 'Realizada' },
  { id: 'reagendada', label: 'Reagendada' },
  { id: 'cancelada', label: 'Cancelada' },
];

export function PlansSessionsView({
  onOpenGuidedWithPrefill,
}: PlansSessionsViewProps) {
  const { state, atualizarEstadoSessao, registrarPagamentoEmParcela } = useDemo();

  const [payingParcelaId, setPayingParcelaId] = useState<string | null>(null);
  const [valorInput, setValorInput] = useState<string>('');
  const [meioInput, setMeioInput] = useState<MeioPagamento>('pix');
  const [dataInput, setDataInput] = useState<string>(state.conta.dataReferencia);
  const [evidenciaInput, setEvidenciaInput] = useState<string>('');

  // Charges grouped: plans first, then standalone open/partial charges (Beatriz, Helena, Rafael)
  const planosDetalhados = useMemo(() => {
    return state.planos.map((plano) => {
      const ben = state.pessoas.find((p) => p.id === plano.beneficiarioPessoaId);
      const pagador = state.pessoas.find(
        (p) => p.id === plano.pagadorHabitualPessoaId
      );
      const sessoes = state.sessoes
        .filter((s) => s.planoId === plano.id)
        .sort((a, b) => a.dataAtendimento.localeCompare(b.dataAtendimento));
      const cobrancas = state.cobrancas.filter((c) => c.planoId === plano.id);
      const cobIds = new Set(cobrancas.map((c) => c.id));
      const parcelas = state.parcelas
        .filter((par) => cobIds.has(par.cobrancaId))
        .sort((a, b) => a.numero - b.numero);
      const realizadas = sessoes.filter((s) => s.estadoSessao === 'realizada').length;
      return { plano, ben, pagador, sessoes, cobrancas, parcelas, realizadas };
    });
  }, [state]);

  const cobrancasAvulsas = useMemo(() => {
    return state.cobrancas
      .filter((c) => !c.planoId && !c.origemImportacaoLoteId)
      .map((cob) => {
        const ben = state.pessoas.find((p) => p.id === cob.beneficiarioPessoaId);
        const pagador = state.pessoas.find(
          (p) => p.id === cob.pagadorPrevistoPessoaId
        );
        const parcelas = state.parcelas.filter((p) => p.cobrancaId === cob.id);
        return { cob, ben, pagador, parcelas };
      });
  }, [state]);

  const openPaymentBox = (parcelaId: string, saldoRestante: number) => {
    setPayingParcelaId(parcelaId);
    setValorInput(String(saldoRestante));
    setMeioInput('pix');
    setDataInput(state.conta.dataReferencia);
    setEvidenciaInput('');
  };

  const handleConfirmAlocacao = (
    e: React.FormEvent,
    parcelaId: string,
    pagadorPessoaId: string
  ) => {
    e.preventDefault();
    const val = Number(valorInput.replace(',', '.')) || 0;
    const nivel: Exclude<EstadoConfirmacaoPagamento, 'nao_confirmado'> =
      meioInput === 'dinheiro'
        ? 'declarado_profissional'
        : meioInput === 'cartao_credito' || meioInput === 'cartao_debito'
          ? 'transacao_capturada'
          : 'confirmado_por_evidencia';
    const result = registrarPagamentoEmParcela({
      parcelaId,
      pagadorPessoaId,
      valorBruto: val,
      dataEfetiva: dataInput,
      meioPagamento: meioInput,
      nivelConfirmacao: nivel,
      evidenciaRef: evidenciaInput.trim() || undefined,
    });
    if (result.ok) {
      setPayingParcelaId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Prévia interativa · Sessão ≠ Cobrança ≠ Pagamento
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Planos, sessões e parcelas
          </h1>
        </div>
        <p className="max-w-md text-xs text-muted">
          Alterar o estado de uma sessão nunca cria pagamento nem emite recibo. Cada parcela
          conserva seu saldo exato mesmo com pagamentos parciais ou divididos.
        </p>
      </div>

      {/* Plans Section */}
      <div className="space-y-5">
        {planosDetalhados.map(
          ({ plano, ben, pagador, sessoes, parcelas, realizadas }) => {
            const pct =
              plano.quantidadeContratada > 0
                ? Math.min(
                    100,
                    Math.round((realizadas / plano.quantidadeContratada) * 100)
                  )
                : 0;
            const barColor = PLAN_ACCENT_BAR[plano.corAcento] ?? 'bg-lavender';

            return (
              <section
                key={plano.id}
                className="rounded-3xl border border-hairline bg-surface p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className={`h-3 w-3 rounded-full ${barColor}`} />
                      <h2 className="font-display text-lg font-bold text-ink">
                        {plano.titulo}
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Beneficiário: <strong className="text-ink">{ben?.nome}</strong> · Pagador
                      habitual: <strong className="text-ink">{pagador?.nome}</strong> ·{' '}
                      {plano.periodicidade}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="font-mono text-lg font-bold text-ink tabular-nums">
                      {formatBRL(plano.valorContratado)}
                    </p>
                    <p className="text-xs text-muted">
                      {realizadas} de {plano.quantidadeContratada} sessões realizadas ({pct}%)
                    </p>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-canvas">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="mt-6 grid gap-6 lg:grid-cols-12">
                  {/* Sessions list (Cenário 6) */}
                  <div className="lg:col-span-6">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                        <CalendarRange className="h-3.5 w-3.5" />
                        Sessões do plano (independentes do financeiro)
                      </p>
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {sessoes.map((ses, idx) => (
                        <div
                          key={ses.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-hairline bg-canvas px-4 py-3"
                        >
                          <div>
                            <p className="text-xs font-semibold text-ink">
                              Sessão {idx + 1} · {formatDateBR(ses.dataAtendimento)}
                            </p>
                            <p className="text-[11px] text-muted">
                              {ses.duracaoMinutos ?? 50} min · Estado atual:{' '}
                              <strong className="text-ink">{ses.estadoSessao}</strong>
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {SESSION_STATES.map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => atualizarEstadoSessao(ses.id, st.id)}
                                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                  ses.estadoSessao === st.id
                                    ? 'bg-ink text-white'
                                    : 'border border-hairline bg-surface text-muted hover:text-ink'
                                }`}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Installments list (Cenário 1) */}
                  <div className="lg:col-span-6">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                      <CreditCard className="h-3.5 w-3.5" />
                      Parcelas e alocações de pagamento
                    </p>
                    <div className="mt-3 space-y-3">
                      {parcelas.map((par) => {
                        const saldo = getParcelaSaldo(state, par);
                        const isPaying = payingParcelaId === par.id;
                        return (
                          <div
                            key={par.id}
                            className="rounded-2xl border border-hairline bg-canvas p-4"
                          >
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <div>
                                <p className="text-sm font-bold text-ink">
                                  Parcela {par.numero}/{par.totalParcelas}
                                </p>
                                <p className="text-xs text-muted">
                                  Vencimento {formatDateBR(par.vencimento)} · Alocado:{' '}
                                  <span className="font-mono text-ink tabular-nums">
                                    {formatBRL(saldo.totalAlocadoConfirmado)}
                                  </span>{' '}
                                  de{' '}
                                  <span className="font-mono text-ink tabular-nums">
                                    {formatBRL(par.valorPrevisto)}
                                  </span>
                                </p>
                              </div>
                              <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    saldo.quitada
                                      ? 'bg-lime'
                                      : saldo.parcial
                                        ? 'bg-sun'
                                        : 'bg-peach'
                                  }`}
                                />
                                {saldo.quitada
                                  ? 'Quitada'
                                  : saldo.parcial
                                    ? `Parcial (resta ${formatBRL(saldo.saldoRestante)})`
                                    : `Em aberto (${formatBRL(saldo.saldoRestante)})`}
                              </span>
                            </div>

                            {/* Actions */}
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {!saldo.quitada ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openPaymentBox(par.id, saldo.saldoRestante)
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
                                  >
                                    Registrar pagamento
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenGuidedWithPrefill({
                                        beneficiarioPessoaId: plano.beneficiarioPessoaId,
                                        pagadorPessoaId: plano.pagadorHabitualPessoaId,
                                        parcelaId: par.id,
                                        planoId: plano.id,
                                        descricaoServico: `${plano.titulo} — Parcela ${par.numero}/${par.totalParcelas}`,
                                        valorBruto: saldo.saldoRestante,
                                        dataPrestacao: state.conta.dataReferencia,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-hairline/40 cursor-pointer"
                                  >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Confirmar e preparar recibo
                                  </button>
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                                  <CheckCircle2 className="h-3.5 w-3.5 text-ink" />
                                  Parcela quitada · Saldo restante R$ 0,00
                                </span>
                              )}
                            </div>

                            {isPaying && (
                              <form
                                onSubmit={(e) =>
                                  handleConfirmAlocacao(
                                    e,
                                    par.id,
                                    plano.pagadorHabitualPessoaId
                                  )
                                }
                                className="mt-3 grid gap-2.5 rounded-xl border border-hairline bg-surface p-3.5 sm:grid-cols-2"
                              >
                                <label className="block text-xs">
                                  <span className="text-muted">Valor a alocar (R$)</span>
                                  <input
                                    type="number"
                                    step="0.01"
                                    max={saldo.saldoRestante}
                                    min="1"
                                    value={valorInput}
                                    onChange={(e) => setValorInput(e.target.value)}
                                    className="mt-1 w-full rounded-lg border border-hairline bg-canvas px-3 py-1.5 font-mono text-xs text-ink"
                                  />
                                </label>
                                <label className="block text-xs">
                                  <span className="text-muted">Meio</span>
                                  <select
                                    value={meioInput}
                                    onChange={(e) =>
                                      setMeioInput(e.target.value as MeioPagamento)
                                    }
                                    className="mt-1 w-full rounded-lg border border-hairline bg-canvas px-3 py-1.5 text-xs text-ink"
                                  >
                                    <option value="pix">Pix</option>
                                    <option value="cartao_credito">Cartão de crédito</option>
                                    <option value="cartao_debito">Cartão de débito</option>
                                    <option value="transferencia">Transferência</option>
                                    <option value="dinheiro">Dinheiro</option>
                                  </select>
                                </label>
                                <label className="block text-xs">
                                  <span className="text-muted">Data efetiva</span>
                                  <input
                                    type="date"
                                    value={dataInput}
                                    onChange={(e) => setDataInput(e.target.value)}
                                    className="mt-1 w-full rounded-lg border border-hairline bg-canvas px-3 py-1.5 font-mono text-xs text-ink"
                                  />
                                </label>
                                <label className="block text-xs">
                                  <span className="text-muted">Evidência / ID</span>
                                  <input
                                    type="text"
                                    placeholder="Ex.: E2E-PIX-..."
                                    value={evidenciaInput}
                                    onChange={(e) => setEvidenciaInput(e.target.value)}
                                    className="mt-1 w-full rounded-lg border border-hairline bg-canvas px-3 py-1.5 font-mono text-xs text-ink"
                                  />
                                </label>
                                <div className="flex items-center justify-end gap-2 sm:col-span-2">
                                  <button
                                    type="button"
                                    onClick={() => setPayingParcelaId(null)}
                                    className="rounded-full border border-hairline px-3 py-1.5 text-xs font-semibold text-muted cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="submit"
                                    className="rounded-full bg-lime px-4 py-1.5 text-xs font-bold text-ink cursor-pointer"
                                  >
                                    Alocar pagamento
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            );
          }
        )}
      </div>

      {/* Standalone Charges (Partial, Split, Overdue Unpaid — Cenários 3, 4, 5) */}
      <section className="rounded-3xl border border-hairline bg-surface p-6">
        <div className="border-b border-hairline pb-4">
          <h2 className="font-display text-lg font-bold text-ink">
            Cobranças avulsas, parciais, divididas e vencidas
          </h2>
          <p className="mt-1 text-xs text-muted">
            Demonstra pagamento parcial (Beatriz), pagamento dividido Pix + crédito (Helena) e
            parcela vencida sem pagamento bloqueada para recibo (Rafael).
          </p>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {cobrancasAvulsas.map(({ cob, ben, pagador, parcelas }) => {
            const par = parcelas[0];
            if (!par) return null;
            const saldo = getParcelaSaldo(state, par);
            const vencida =
              !saldo.quitada && par.vencimento < state.conta.dataReferencia;
            const isPaying = payingParcelaId === par.id;

            const pagamentosAlocados = saldo.alocacoesAtivas
              .map((a) => ({
                aloc: a,
                pag: state.pagamentos.find((p) => p.id === a.pagamentoId),
              }))
              .filter((x) => Boolean(x.pag));

            return (
              <div
                key={cob.id}
                className="flex flex-col justify-between rounded-2xl border border-hairline bg-canvas p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-ink">{ben?.nome}</p>
                      <p className="mt-0.5 text-xs text-muted">{cob.descricao}</p>
                    </div>
                    <span className="font-mono text-sm font-bold text-ink tabular-nums">
                      {formatBRL(par.valorPrevisto)}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                    <span>Vencimento: {formatDateBR(par.vencimento)}</span>
                    <span>
                      Alocado:{' '}
                      <strong className="font-mono text-ink tabular-nums">
                        {formatBRL(saldo.totalAlocadoConfirmado)}
                      </strong>
                    </span>
                    <span>
                      Saldo:{' '}
                      <strong className="font-mono text-ink tabular-nums">
                        {formatBRL(saldo.saldoRestante)}
                      </strong>
                    </span>
                  </div>

                  {pagamentosAlocados.length > 0 && (
                    <div className="mt-3 space-y-1 border-t border-hairline pt-2.5 text-[11px] text-muted">
                      {pagamentosAlocados.map(({ aloc, pag }) => (
                        <div key={aloc.id} className="flex justify-between">
                          <span>
                            {getMeioLabel(pag!.meioPagamento)} em{' '}
                            {formatDateBR(pag!.dataEfetiva)}
                          </span>
                          <span className="font-mono font-semibold text-ink tabular-nums">
                            {formatBRL(aloc.valorAlocado)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {vencida && saldo.totalAlocadoConfirmado === 0 && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl bg-pink-soft p-3 text-[11px] text-ink">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Parcela vencida sem pagamento confirmado: preparo de recibo bloqueado até
                        confirmação do recebimento.
                      </span>
                    </div>
                  )}
                </div>

                {!saldo.quitada && (
                  <div className="mt-4 border-t border-hairline pt-3">
                    {!isPaying ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openPaymentBox(par.id, saldo.saldoRestante)}
                          className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
                        >
                          Alocar pagamento ({formatBRL(saldo.saldoRestante)})
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenGuidedWithPrefill({
                              beneficiarioPessoaId: cob.beneficiarioPessoaId,
                              pagadorPessoaId: cob.pagadorPrevistoPessoaId,
                              parcelaId: par.id,
                              descricaoServico: cob.descricao,
                              valorBruto: saldo.saldoRestante,
                              dataPrestacao: cob.criadaEm,
                            })
                          }
                          className="rounded-full border border-hairline bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-hairline/40 cursor-pointer"
                        >
                          Pagar via Recibo Guiado
                        </button>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) =>
                          handleConfirmAlocacao(
                            e,
                            par.id,
                            pagador?.id ?? cob.pagadorPrevistoPessoaId
                          )
                        }
                        className="grid gap-2 sm:grid-cols-2"
                      >
                        <input
                          type="number"
                          step="0.01"
                          max={saldo.saldoRestante}
                          min="1"
                          value={valorInput}
                          onChange={(e) => setValorInput(e.target.value)}
                          className="rounded-lg border border-hairline bg-surface px-3 py-1.5 font-mono text-xs text-ink"
                        />
                        <select
                          value={meioInput}
                          onChange={(e) =>
                            setMeioInput(e.target.value as MeioPagamento)
                          }
                          className="rounded-lg border border-hairline bg-surface px-3 py-1.5 text-xs text-ink"
                        >
                          <option value="pix">Pix</option>
                          <option value="cartao_credito">Cartão de crédito</option>
                          <option value="cartao_debito">Cartão de débito</option>
                          <option value="transferencia">Transferência</option>
                          <option value="dinheiro">Dinheiro</option>
                        </select>
                        <div className="flex justify-end gap-2 sm:col-span-2">
                          <button
                            type="button"
                            onClick={() => setPayingParcelaId(null)}
                            className="rounded-full border border-hairline bg-surface px-3 py-1 text-xs font-semibold text-muted cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            className="rounded-full bg-lime px-3.5 py-1 text-xs font-bold text-ink cursor-pointer"
                          >
                            Confirmar alocação
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
