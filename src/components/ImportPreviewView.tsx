import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  ShieldAlert,
  Wand2,
} from 'lucide-react';
import { useDemo } from '../domain/store';
import { formatBRL, formatDateBR, getMeioLabel } from '../domain/engines';
import type { MeioPagamento } from '../domain/types';

export function ImportPreviewView() {
  const {
    state,
    corrigirLinhaImportacao,
    corrigirMeioEmLoteImportacao,
    importarLinhasValidas,
  } = useDemo();

  const lote = state.importacaoLotes[0];
  if (!lote) return null;

  const validasCount = lote.linhas.filter((l) => l.statusLinha === 'valida').length;
  const errosCount = lote.linhas.filter((l) => l.statusLinha === 'erro').length;
  const duplicadasCount = lote.linhas.filter(
    (l) => l.statusLinha === 'duplicada'
  ).length;
  const importadasCount = lote.linhas.filter(
    (l) => l.statusLinha === 'importada'
  ).length;
  const semMeioCount = lote.linhas.filter(
    (l) => l.statusLinha === 'erro' && !l.meioPagamento
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Prévia interativa · Importação de planilhas (CSV/XLSX)
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Importar histórico com conferência segura
          </h1>
        </div>
        <p className="max-w-md text-xs text-muted">
          Linhas importadas entram como <strong>não confirmadas</strong> para revisão. A importação
          nunca confirma pagamentos nem gera recibos automaticamente.
        </p>
      </div>

      {/* File Info + Column Mapping */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-3xl border border-hairline bg-surface p-6 lg:col-span-5">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-soft text-ink">
              <FileSpreadsheet className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-mono text-sm font-bold text-ink">
                {lote.nomeArquivo}
              </p>
              <p className="text-xs text-muted">
                Formato {lote.formato} · Assinatura{' '}
                <span className="font-mono text-ink">{lote.assinaturaLote}</span>
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl bg-canvas p-3">
              <p className="text-muted">Válidas p/ importar</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-ink tabular-nums">
                {validasCount}
              </p>
            </div>
            <div className="rounded-2xl bg-canvas p-3">
              <p className="text-muted">Com pendência</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-ink tabular-nums">
                {errosCount}
              </p>
            </div>
            <div className="rounded-2xl bg-canvas p-3">
              <p className="text-muted">Duplicadas ignoradas</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-ink tabular-nums">
                {duplicadasCount}
              </p>
            </div>
            <div className="rounded-2xl bg-canvas p-3">
              <p className="text-muted">Já importadas</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-ink tabular-nums">
                {importadasCount}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-hairline bg-surface p-6 lg:col-span-7">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Mapeamento automático de colunas detectado
          </p>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {Object.entries(lote.mapeamentoColunas).map(([origem, destino]) => (
              <div
                key={origem}
                className="flex items-center justify-between gap-2 rounded-xl bg-canvas px-3.5 py-2 text-xs"
              >
                <span className="font-mono text-muted">{origem}</span>
                <span className="text-muted">→</span>
                <span className="font-semibold text-ink">{destino}</span>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
            <div className="flex flex-wrap gap-2">
              {semMeioCount > 0 && (
                <button
                  type="button"
                  onClick={() => corrigirMeioEmLoteImportacao(lote.id, 'pix')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-hairline/40 cursor-pointer"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Aplicar Pix em lote ({semMeioCount})
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => importarLinhasValidas(lote.id)}
              className="inline-flex items-center gap-2 rounded-full bg-lime px-5 py-2.5 text-xs font-bold text-ink transition-colors hover:bg-lime-hover cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {validasCount > 0
                ? `Importar parcialmente ${validasCount} linha(s) válida(s)`
                : 'Testar bloqueio de reimportação'}
            </button>
          </div>
        </div>
      </section>

      {/* Reimport protection banner */}
      {lote.tentativasReimportacao > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-peach bg-peach-soft px-4 py-3.5 text-xs text-ink">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-bold">
              Proteção contra reimportação acionada ({lote.tentativasReimportacao} tentativa)
            </p>
            <p className="mt-0.5 text-muted">
              A assinatura do lote <span className="font-mono text-ink">{lote.assinaturaLote}</span>{' '}
              e as chaves das linhas já incorporadas impediram a duplicação silenciosa na base.
            </p>
          </div>
        </div>
      )}

      {/* Interactive Rows Table */}
      <section className="rounded-3xl border border-hairline bg-surface p-5 sm:p-6">
        <div className="border-b border-hairline pb-4">
          <h2 className="font-display text-base font-bold text-ink">
            Conferência e correção inline das linhas ({lote.linhas.length})
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Corrija CPF ausente, valor negativo ou meio de pagamento diretamente abaixo. Homônimos
            com CPFs distintos nunca são mesclados automaticamente.
          </p>
        </div>

        <div className="mt-4 space-y-3">
          {lote.linhas.map((lin) => {
            const dotColor =
              lin.statusLinha === 'importada'
                ? 'bg-lime'
                : lin.statusLinha === 'valida'
                  ? 'bg-sky'
                  : lin.statusLinha === 'duplicada'
                    ? 'bg-lavender'
                    : 'bg-pink';

            return (
              <div
                key={lin.id}
                className="rounded-2xl border border-hairline bg-canvas p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span
                      className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`}
                    />
                    <div>
                      <p className="text-sm font-bold text-ink">
                        Linha {lin.linhaNumero} · {lin.beneficiarioNome}{' '}
                        <span className="font-mono text-xs font-normal text-muted">
                          (CPF {lin.beneficiarioCpf})
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        Pagador: <strong className="text-ink">{lin.pagadorNome}</strong> ·
                        Atendimento {formatDateBR(lin.dataAtendimento)} · Pagamento{' '}
                        {formatDateBR(lin.dataPagamento)} · {lin.servicoDescricao}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="font-mono text-sm font-bold text-ink tabular-nums">
                      {lin.valorBruto !== null ? formatBRL(lin.valorBruto) : '—'}
                    </p>
                    <p className="text-[11px] font-semibold text-muted">
                      {lin.statusLinha === 'valida'
                        ? 'Válida p/ importar'
                        : lin.statusLinha === 'importada'
                          ? 'Importada (não confirmada)'
                          : lin.statusLinha === 'duplicada'
                            ? 'Duplicada (ignorada)'
                            : 'Com pendência'}
                    </p>
                  </div>
                </div>

                {/* Homonym Warning (Cenário 13) */}
                {lin.avisoMesmoNome && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl bg-sun-soft px-3.5 py-2.5 text-xs text-ink">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{lin.avisoMesmoNome}</span>
                  </div>
                )}

                {/* Errors + Inline Correction Controls */}
                {lin.statusLinha === 'erro' && (
                  <div className="mt-3 space-y-3 rounded-xl border border-hairline bg-surface p-3.5">
                    <ul className="space-y-1 text-xs text-ink">
                      {lin.erros.map((err) => (
                        <li key={err} className="flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-pink" />
                          {err}
                        </li>
                      ))}
                    </ul>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className="block text-xs">
                        <span className="text-muted">CPF do pagador</span>
                        <input
                          type="text"
                          placeholder="000.000.000-00"
                          value={lin.pagadorCpf}
                          onChange={(e) =>
                            corrigirLinhaImportacao(lote.id, lin.id, {
                              pagadorCpf: e.target.value,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-hairline bg-canvas px-3 py-1.5 font-mono text-xs text-ink"
                        />
                      </label>

                      <label className="block text-xs">
                        <span className="text-muted">Valor bruto (R$)</span>
                        <input
                          type="number"
                          step="0.01"
                          value={lin.valorBruto ?? ''}
                          onChange={(e) =>
                            corrigirLinhaImportacao(lote.id, lin.id, {
                              valorBruto: Number(e.target.value),
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-hairline bg-canvas px-3 py-1.5 font-mono text-xs text-ink"
                        />
                      </label>

                      <label className="block text-xs">
                        <span className="text-muted">Meio de pagamento</span>
                        <select
                          value={lin.meioPagamento}
                          onChange={(e) =>
                            corrigirLinhaImportacao(lote.id, lin.id, {
                              meioPagamento: e.target.value as MeioPagamento,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-hairline bg-canvas px-3 py-1.5 text-xs text-ink"
                        >
                          <option value="">Selecionar...</option>
                          <option value="pix">Pix</option>
                          <option value="cartao_credito">Cartão de crédito</option>
                          <option value="cartao_debito">Cartão de débito</option>
                          <option value="transferencia">Transferência</option>
                          <option value="dinheiro">Dinheiro</option>
                        </select>
                      </label>
                    </div>
                  </div>
                )}

                {lin.statusLinha === 'duplicada' && (
                  <p className="mt-2 text-xs text-muted">
                    Registro já existente na base (chave{' '}
                    <span className="font-mono text-ink">{lin.chaveDuplicidade}</span>) — ignorado
                    automaticamente para evitar duplicidade.
                  </p>
                )}

                {lin.statusLinha === 'importada' && (
                  <p className="mt-2 text-xs text-muted">
                    Incorporado na Visão Geral como <strong>não confirmado</strong> ({getMeioLabel(lin.meioPagamento)}) com rastreabilidade ao lote <span className="font-mono text-ink">{lote.id}</span>.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
