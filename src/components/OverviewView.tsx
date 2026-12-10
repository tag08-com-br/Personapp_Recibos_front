import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  History,
  Link2,
  Search,
  Sparkles,
} from 'lucide-react';
import { useDemo } from '../domain/store';
import {
  calcularFechamentosIndependentes,
  calcularMetricasFinanceiras,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  getConfirmacaoLabel,
  getConfirmacaoPagamento,
  getLiquidacaoAnalise,
  getMeioLabel,
} from '../domain/engines';
import type {
  Documento,
  EstadoConfirmacaoPagamento,
  MeioPagamento,
} from '../domain/types';
import { AuxiliaryReceiptPreview } from './AuxiliaryReceiptPreview';
import type { WorkspaceTab } from './WorkspaceShell';

interface OverviewViewProps {
  onNavigate: (tab: WorkspaceTab) => void;
}

const PERIOD_OPTIONS = [
  { id: '2026-12', label: 'Dezembro 2026' },
  { id: '2026-11', label: 'Novembro 2026' },
  { id: 'acumulado', label: 'Acumulado Nov–Dez' },
];

export function OverviewView({ onNavigate }: OverviewViewProps) {
  const {
    state,
    periodoSelecionado,
    setPeriodoSelecionado,
    registrarEventoConfirmacao,
  } = useDemo();

  const [busca, setBusca] = useState('');
  const [filtroMeio, setFiltroMeio] = useState<MeioPagamento | 'todos'>('todos');
  const [filtroConf, setFiltroConf] = useState<EstadoConfirmacaoPagamento | 'todos'>(
    'todos'
  );
  const [selectedPagId, setSelectedPagId] = useState<string | null>(
    state.pagamentos[0]?.id ?? null
  );
  const [previewDoc, setPreviewDoc] = useState<Documento | null>(null);

  // Bi-temporal inspection & event creation in Inspector (Cenário 7)
  const [modoTemporal, setModoTemporal] = useState<
    'vigente' | 'conhecido_em' | 'efetivo_em'
  >('vigente');
  const [dataCorteTemporal, setDataCorteTemporal] = useState<string>('2026-12-09');
  const [showConfirmForm, setShowConfirmForm] = useState(false);
  const [novoEstadoConf, setNovoEstadoConf] = useState<EstadoConfirmacaoPagamento>(
    'confirmado_por_evidencia'
  );
  const [evidenciaInput, setEvidenciaInput] = useState('');
  const [justificativaInput, setJustificativaInput] = useState('');

  const metricas = useMemo(
    () => calcularMetricasFinanceiras(state, periodoSelecionado),
    [state, periodoSelecionado]
  );

  const fechamentos = useMemo(
    () => calcularFechamentosIndependentes(state, periodoSelecionado),
    [state, periodoSelecionado]
  );

  const ledgerRows = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return state.pagamentos
      .filter((p) =>
        periodoSelecionado === 'acumulado'
          ? true
          : p.dataEfetiva.startsWith(periodoSelecionado)
      )
      .map((pag) => {
        const conf = getConfirmacaoPagamento(state, pag.id);
        const aloc = state.alocacoes.find(
          (a) => a.pagamentoId === pag.id && a.estadoAlocacao === 'ativa'
        );
        const par = aloc
          ? state.parcelas.find((pr) => pr.id === aloc.parcelaId)
          : undefined;
        const cob = par
          ? state.cobrancas.find((c) => c.id === par.cobrancaId)
          : undefined;
        const ben = cob
          ? state.pessoas.find((p) => p.id === cob.beneficiarioPessoaId)
          : undefined;
        const pagador = state.pessoas.find((p) => p.id === pag.pagadorPessoaId);
        const liq = state.liquidacoes.find((l) => l.pagamentoId === pag.id);
        const doc = state.documentos.find((d) => d.pagamentoId === pag.id);
        const eventosFin = state.eventosFinanceiros.filter(
          (e) => e.pagamentoId === pag.id && e.estado !== 'cancelado'
        );
        return { pag, conf, aloc, par, cob, ben, pagador, liq, doc, eventosFin };
      })
      .filter((row) => {
        if (filtroMeio !== 'todos' && row.pag.meioPagamento !== filtroMeio) {
          return false;
        }
        if (filtroConf !== 'todos' && row.conf.estado !== filtroConf) {
          return false;
        }
        if (!q) return true;
        return (
          (row.ben?.nome.toLowerCase().includes(q) ?? false) ||
          (row.pagador?.nome.toLowerCase().includes(q) ?? false) ||
          (row.ben?.cpf.includes(q) ?? false) ||
          (row.cob?.descricao.toLowerCase().includes(q) ?? false) ||
          (row.doc?.numeroAuxiliar.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.pag.dataEfetiva.localeCompare(a.pag.dataEfetiva));
  }, [state, periodoSelecionado, busca, filtroMeio, filtroConf]);

  const selectedRow = useMemo(() => {
    if (!ledgerRows.length) return null;
    return (
      ledgerRows.find((r) => r.pag.id === selectedPagId) ?? ledgerRows[0]
    );
  }, [ledgerRows, selectedPagId]);

  const selectedConfTemporal = useMemo(() => {
    if (!selectedRow) return null;
    return getConfirmacaoPagamento(state, selectedRow.pag.id, {
      modo: modoTemporal,
      dataLimite: dataCorteTemporal,
    });
  }, [state, selectedRow, modoTemporal, dataCorteTemporal]);

  const handleSubmitConfirmacao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRow) return;
    registrarEventoConfirmacao({
      pagamentoId: selectedRow.pag.id,
      novoEstado: novoEstadoConf,
      dataEfetivaConfirmacao: state.conta.dataReferencia,
      origemConfirmacao: 'Atualização auditável pelo inspetor da Visão Geral',
      evidenciaRef: evidenciaInput.trim() || undefined,
      justificativaRetificacao: justificativaInput.trim() || undefined,
    });
    setShowConfirmForm(false);
    setEvidenciaInput('');
    setJustificativaInput('');
  };

  const dotClass = (tom: 'pink' | 'sun' | 'lime' | 'sky' | 'peach' | 'lavender') => {
    switch (tom) {
      case 'pink':
        return 'bg-pink';
      case 'sun':
        return 'bg-sun';
      case 'lime':
        return 'bg-lime';
      case 'sky':
        return 'bg-sky';
      case 'peach':
        return 'bg-peach';
      case 'lavender':
        return 'bg-lavender';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Period Switcher */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Posição vigente · Ref. {formatDateBR(state.conta.dataReferencia)}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Visão geral financeira e documental
          </h1>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-hairline bg-surface p-1">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriodoSelecionado(opt.id)}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                periodoSelecionado === opt.id
                  ? 'bg-ink text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3 Independent Closing Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('accounting')}
          className="flex flex-col justify-between rounded-3xl border border-hairline bg-surface p-5 text-left transition-colors hover:border-ink/30 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Fechamento Financeiro
            </span>
            <span
              className={`h-2.5 w-2.5 rounded-full ${dotClass(fechamentos.financeiro.tom)}`}
            />
          </div>
          <p className="mt-2 font-display text-lg font-bold text-ink">
            {fechamentos.financeiro.status}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {fechamentos.financeiro.detalhe}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('accounting')}
          className="flex flex-col justify-between rounded-3xl border border-hairline bg-surface p-5 text-left transition-colors hover:border-ink/30 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Regularização Fiscal
            </span>
            <span
              className={`h-2.5 w-2.5 rounded-full ${dotClass(fechamentos.fiscal.tom)}`}
            />
          </div>
          <p className="mt-2 font-display text-lg font-bold text-ink">
            {fechamentos.fiscal.status}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {fechamentos.fiscal.detalhe}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('accounting')}
          className="flex flex-col justify-between rounded-3xl border border-hairline bg-surface p-5 text-left transition-colors hover:border-ink/30 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted">
              Prestação de Contas Contábil
            </span>
            <span
              className={`h-2.5 w-2.5 rounded-full ${dotClass(fechamentos.contabil.tom)}`}
            />
          </div>
          <p className="mt-2 font-display text-lg font-bold text-ink">
            {fechamentos.contabil.status}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {fechamentos.contabil.detalhe}
          </p>
        </button>
      </div>

      {/* Separated Financial Metrics Panel — Zero Double Counting */}
      <section className="rounded-3xl border border-hairline bg-surface p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              Indicadores financeiros separados (sem dupla contagem)
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Faixas de comprovação mutuamente exclusivas · Estornos apurados na data efetiva do
              evento
            </p>
          </div>
          <span className="text-xs text-muted">
            Recibos auxiliares: <strong className="font-mono text-ink">{fechamentos.operacionais.recibosAuxiliaresPreparados}</strong> · Solicitações pendentes: <strong className="font-mono text-ink">{fechamentos.operacionais.solicitacoesPendentes}</strong>
          </span>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Group 1: Bruto por grau de comprovação */}
          <div className="space-y-2 border-r-0 border-hairline sm:border-r sm:pr-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Recebimentos brutos (disjuntos)
            </p>
            <div>
              <p className="text-xs text-muted">Confirmado por evidência / capturado</p>
              <p className="font-mono text-xl font-bold text-ink tabular-nums">
                {formatBRL(metricas.brutoConfirmadoOuCapturado)}
              </p>
            </div>
            <div className="flex items-baseline justify-between text-xs text-muted">
              <span>Declarado (ex.: dinheiro)</span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                {formatBRL(metricas.brutoDeclarado)}
              </span>
            </div>
          </div>

          {/* Group 2: Estornos & Líquido */}
          <div className="space-y-2 border-hairline lg:border-r lg:pr-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Estornos e líquido do período
            </p>
            <div>
              <p className="text-xs text-muted">Valor líquido após estornos</p>
              <p className="font-mono text-xl font-bold text-ink tabular-nums">
                {formatBRL(metricas.liquidoAposEstornos)}
              </p>
            </div>
            <div className="flex items-baseline justify-between text-xs text-muted">
              <span>Estornos efetivados no período</span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                {metricas.estornosEfetivados > 0
                  ? `−${formatBRL(metricas.estornosEfetivados)}`
                  : formatBRL(0)}
              </span>
            </div>
          </div>

          {/* Group 3: Chargebacks & Posição */}
          <div className="space-y-2 border-r-0 border-hairline sm:border-r sm:pr-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Reversões e posição final
            </p>
            <div>
              <p className="text-xs text-muted">Posição após reversões/recuperações</p>
              <p className="font-mono text-xl font-bold text-ink tabular-nums">
                {formatBRL(metricas.posicaoAposReversoesERecuperacoes)}
              </p>
            </div>
            <div className="flex items-baseline justify-between text-xs text-muted">
              <span>Chargebacks · Recuperações</span>
              <span className="font-mono text-ink tabular-nums">
                −{formatBRL(metricas.chargebacksEfetivados)} · +
                {formatBRL(metricas.recuperacoesChargeback)}
              </span>
            </div>
          </div>

          {/* Group 4: Liquidações & Recebíveis Futuros */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Caixa e liquidações (Ref. {formatDateBR(metricas.dataReferencia)})
            </p>
            <div>
              <p className="text-xs text-muted">Liquidações efetivadas em conta</p>
              <p className="font-mono text-xl font-bold text-ink tabular-nums">
                {formatBRL(metricas.liquidacoesEfetivadas)}
              </p>
            </div>
            <div className="space-y-0.5 text-xs text-muted">
              <div className="flex justify-between">
                <span>Recebíveis futuros (&gt; ref.)</span>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {formatBRL(metricas.recebiveisFuturos)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Vencidas · Caixa dinheiro</span>
                <span className="font-mono text-ink tabular-nums">
                  {formatBRL(metricas.liquidacoesVencidas)} ·{' '}
                  {formatBRL(metricas.caixaDiretoDeclaradoDinheiro)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Entry Shortcuts (4 forms of starting) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('guided')}
          className="flex items-center justify-between rounded-2xl bg-lime px-4 py-3.5 text-left transition-colors hover:bg-lime-hover cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-ink" />
            <span className="text-xs font-bold text-ink">Novo recibo guiado</span>
          </span>
          <ArrowRight className="h-4 w-4 text-ink" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('plans')}
          className="flex items-center justify-between rounded-2xl border border-hairline bg-surface px-4 py-3.5 text-left transition-colors hover:bg-canvas cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <CalendarRange className="h-4 w-4 text-muted" />
            <span className="text-xs font-semibold text-ink">Planos e sessões</span>
          </span>
          <ArrowRight className="h-4 w-4 text-muted" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('import')}
          className="flex items-center justify-between rounded-2xl border border-hairline bg-surface px-4 py-3.5 text-left transition-colors hover:bg-canvas cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-4 w-4 text-muted" />
            <span className="text-xs font-semibold text-ink">Importar planilha</span>
          </span>
          <ArrowRight className="h-4 w-4 text-muted" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('links')}
          className="flex items-center justify-between rounded-2xl border border-hairline bg-surface px-4 py-3.5 text-left transition-colors hover:bg-canvas cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <Link2 className="h-4 w-4 text-muted" />
            <span className="text-xs font-semibold text-ink">Solicitações por link</span>
          </span>
          <ArrowRight className="h-4 w-4 text-muted" />
        </button>
      </div>

      {/* Ledger + Traceability Inspector */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Activity Ledger */}
        <section className="rounded-3xl border border-hairline bg-surface p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-col gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-ink">
                Movimentações e recebimentos ({ledgerRows.length})
              </h2>
              <p className="text-xs text-muted">
                Clique em uma linha para inspecionar a cadeia completa e o histórico temporal
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar pessoa, CPF ou recibo..."
                className="w-full rounded-full border border-hairline bg-canvas py-1.5 pl-8 pr-3.5 text-xs text-ink sm:w-56"
              />
            </div>
          </div>

          {/* Filters */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por meio de pagamento"
              value={filtroMeio}
              onChange={(e) =>
                setFiltroMeio(e.target.value as MeioPagamento | 'todos')
              }
              className="rounded-full border border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-ink"
            >
              <option value="todos">Todos os meios</option>
              <option value="pix">Pix</option>
              <option value="cartao_credito">Cartão de crédito</option>
              <option value="cartao_debito">Cartão de débito</option>
              <option value="transferencia">Transferência</option>
              <option value="dinheiro">Dinheiro</option>
            </select>

            <select
              aria-label="Filtrar por confirmação"
              value={filtroConf}
              onChange={(e) =>
                setFiltroConf(
                  e.target.value as EstadoConfirmacaoPagamento | 'todos'
                )
              }
              className="rounded-full border border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-ink"
            >
              <option value="todos">Todas as confirmações</option>
              <option value="confirmado_por_evidencia">Confirmado por evidência</option>
              <option value="transacao_capturada">Capturado eletronicamente</option>
              <option value="declarado_profissional">Declarado pelo profissional</option>
              <option value="nao_confirmado">Não confirmado</option>
            </select>
          </div>

          {/* Rows */}
          <div className="mt-4 divide-y divide-hairline">
            {ledgerRows.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted">
                Nenhuma movimentação encontrada para os filtros selecionados.
              </p>
            ) : (
              ledgerRows.map((row) => {
                const isSelected = selectedRow?.pag.id === row.pag.id;
                const dotColor =
                  row.conf.estado === 'nao_confirmado'
                    ? 'bg-peach'
                    : row.liq?.estadoConciliacao === 'divergente'
                      ? 'bg-pink'
                      : row.liq?.estadoLiquidacao === 'liquidacao_futura_programada'
                        ? 'bg-sky'
                        : 'bg-lime';

                return (
                  <button
                    key={row.pag.id}
                    type="button"
                    onClick={() => {
                      setSelectedPagId(row.pag.id);
                      setShowConfirmForm(false);
                    }}
                    className={`flex w-full items-start justify-between gap-3 rounded-2xl px-3 py-3.5 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-canvas' : 'hover:bg-canvas/60'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {row.ben?.nome ?? 'Beneficiário não vinculado'}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted">
                          {row.pagador && row.pagador.id !== row.ben?.id
                            ? `Pagador: ${row.pagador.nome} · `
                            : ''}
                          {getMeioLabel(row.pag.meioPagamento)} ·{' '}
                          {formatDateBR(row.pag.dataEfetiva)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {getConfirmacaoLabel(row.conf.estado)}
                          {row.doc ? ` · ${row.doc.numeroAuxiliar}` : ' · Sem recibo auxiliar'}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="font-mono text-sm font-bold text-ink tabular-nums">
                        {formatBRL(row.pag.valorBruto)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {row.liq?.estadoLiquidacao === 'nao_aplicavel'
                          ? 'Caixa direto'
                          : row.liq?.estadoLiquidacao ===
                              'liquidacao_futura_programada'
                            ? `Prev. ${formatDateBR(row.liq.dataPrevista)}`
                            : row.liq?.estadoConciliacao === 'divergente'
                              ? 'Divergência'
                              : row.liq?.estadoLiquidacao === 'liquidado_confirmado'
                                ? 'Liquidado'
                                : 'Pendente'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Traceability Inspector */}
        <aside className="rounded-3xl border border-hairline bg-surface p-5 sm:p-6 lg:col-span-5">
          {!selectedRow ? (
            <p className="py-12 text-center text-xs text-muted">
              Selecione uma movimentação à esquerda para inspecionar a rastreabilidade.
            </p>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-hairline pb-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Inspetor de rastreabilidade ·{' '}
                    <span className="font-mono">{selectedRow.pag.id}</span>
                  </p>
                  <h3 className="mt-1 truncate font-display text-lg font-bold text-ink">
                    {selectedRow.ben?.nome ?? '—'}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted">
                    {selectedRow.cob?.descricao ?? 'Atendimento de saúde'}
                  </p>
                </div>
                <p className="shrink-0 font-mono text-lg font-bold text-ink tabular-nums">
                  {formatBRL(selectedRow.pag.valorBruto)}
                </p>
              </div>

              {/* Pessoas & Parcela */}
              <div className="space-y-2 rounded-2xl bg-canvas p-4 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Beneficiário</span>
                  <span className="font-semibold text-ink">
                    {selectedRow.ben?.nome} ({selectedRow.ben?.cpf})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Pagador</span>
                  <span className="font-semibold text-ink">
                    {selectedRow.pagador?.nome} ({selectedRow.pagador?.cpf})
                  </span>
                </div>
                {selectedRow.par && (
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Parcela alocada</span>
                    <span className="font-mono text-ink tabular-nums">
                      {selectedRow.par.numero}/{selectedRow.par.totalParcelas} · Alocado{' '}
                      {formatBRL(selectedRow.aloc?.valorAlocado ?? 0)}
                    </span>
                  </div>
                )}
                {selectedRow.pag.origemImportacaoLoteId && (
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Origem</span>
                    <span className="font-mono text-ink">
                      Importação {selectedRow.pag.origemImportacaoLoteId}
                    </span>
                  </div>
                )}
              </div>

              {/* Bi-temporal Confirmation History (Cenário 7) */}
              <div className="rounded-2xl border border-hairline p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                    <History className="h-3.5 w-3.5" />
                    Histórico de confirmação (bi-temporal)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowConfirmForm((v) => !v)}
                    className="text-xs font-semibold text-ink underline hover:text-muted cursor-pointer"
                  >
                    {showConfirmForm ? 'Cancelar' : 'Registrar evento'}
                  </button>
                </div>

                {/* Query Mode Toggle */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'vigente', label: 'Vigente' },
                      { id: 'conhecido_em', label: 'Conhecido em' },
                      { id: 'efetivo_em', label: 'Efetivo em' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setModoTemporal(m.id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        modoTemporal === m.id
                          ? 'bg-ink text-white'
                          : 'bg-canvas text-muted hover:text-ink'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                  {modoTemporal !== 'vigente' && (
                    <input
                      type="date"
                      value={dataCorteTemporal}
                      onChange={(e) => setDataCorteTemporal(e.target.value)}
                      className="rounded-full border border-hairline bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink"
                    />
                  )}
                </div>

                <p className="mt-2.5 text-xs text-muted">
                  Estado retornado:{' '}
                  <strong className="text-ink">
                    {selectedConfTemporal
                      ? getConfirmacaoLabel(selectedConfTemporal.estado)
                      : '—'}
                  </strong>
                </p>

                <div className="mt-3 space-y-2">
                  {selectedRow.conf.historico.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl bg-canvas px-3 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-ink">
                        <span>
                          #{ev.sequenciaEvento} · {getConfirmacaoLabel(ev.novoEstado)}
                        </span>
                        <span className="font-mono text-muted">
                          Efetiva {formatDateBR(ev.dataEfetivaConfirmacao)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-muted">
                        Registrado em {formatDateTimeBR(ev.registradoEm)} ·{' '}
                        {ev.origemConfirmacao}
                      </p>
                      {ev.evidenciaRef && (
                        <p className="mt-0.5 font-mono text-ink">
                          Ref.: {ev.evidenciaRef}
                        </p>
                      )}
                      {ev.justificativaRetificacao && (
                        <p className="mt-0.5 text-ink">
                          Justificativa: {ev.justificativaRetificacao}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {showConfirmForm && (
                  <form
                    onSubmit={handleSubmitConfirmacao}
                    className="mt-3 space-y-2.5 border-t border-hairline pt-3"
                  >
                    <select
                      value={novoEstadoConf}
                      onChange={(e) =>
                        setNovoEstadoConf(
                          e.target.value as EstadoConfirmacaoPagamento
                        )
                      }
                      className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
                    >
                      <option value="confirmado_por_evidencia">
                        Confirmado por evidência
                      </option>
                      <option value="transacao_capturada">
                        Capturado eletronicamente
                      </option>
                      <option value="declarado_profissional">
                        Declarado pelo profissional
                      </option>
                      <option value="nao_confirmado">
                        Retificar para não confirmado
                      </option>
                    </select>
                    <input
                      type="text"
                      placeholder="Evidência / NSU / ID (opcional)"
                      value={evidenciaInput}
                      onChange={(e) => setEvidenciaInput(e.target.value)}
                      className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
                    />
                    <input
                      type="text"
                      placeholder="Justificativa da evolução ou retificação"
                      value={justificativaInput}
                      onChange={(e) => setJustificativaInput(e.target.value)}
                      className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-lime" />
                      Gravar evento imutável
                    </button>
                  </form>
                )}
              </div>

              {/* Liquidation & Financial Events */}
              {selectedRow.liq && (
                <div className="rounded-2xl border border-hairline p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-bold text-ink">
                      <Clock className="h-3.5 w-3.5" />
                      Liquidação e eventos financeiros
                    </span>
                    <span className="text-muted">
                      {selectedRow.liq.estadoLiquidacao.replaceAll('_', ' ')}
                    </span>
                  </div>
                  {(() => {
                    const analise = getLiquidacaoAnalise(state, selectedRow.liq);
                    return (
                      <div className="mt-2.5 space-y-1.5 text-muted">
                        <div className="flex justify-between">
                          <span>Líquido esperado</span>
                          <span className="font-mono font-semibold text-ink tabular-nums">
                            {formatBRL(analise.valorEsperadoLiquido)}
                          </span>
                        </div>
                        {selectedRow.liq.valorEfetivamenteLiquidado !== undefined && (
                          <div className="flex justify-between">
                            <span>Efetivamente liquidado</span>
                            <span className="font-mono font-semibold text-ink tabular-nums">
                              {formatBRL(selectedRow.liq.valorEfetivamenteLiquidado)}
                            </span>
                          </div>
                        )}
                        {Math.abs(analise.diferencaConciliacao) > 0.001 && (
                          <div className="flex justify-between font-semibold text-ink">
                            <span>Divergência em aberto</span>
                            <span className="font-mono tabular-nums">
                              {formatBRL(analise.diferencaConciliacao)}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {selectedRow.eventosFin.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-hairline pt-2.5">
                      {selectedRow.eventosFin.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-baseline justify-between gap-2 text-[11px]"
                        >
                          <span className="truncate text-muted">
                            {ev.natureza.replaceAll('_', ' ')} ({formatDateBR(ev.dataEfetiva)})
                          </span>
                          <span className="shrink-0 font-mono font-semibold text-ink tabular-nums">
                            {ev.direcao === 'debito' ? '−' : '+'}
                            {formatBRL(ev.valor)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Linked Document */}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-canvas p-4">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink">
                    {selectedRow.doc
                      ? `Recibo auxiliar ${selectedRow.doc.numeroAuxiliar}`
                      : 'Nenhum recibo auxiliar preparado'}
                  </p>
                  <p className="text-[11px] text-muted">
                    {selectedRow.doc
                      ? selectedRow.doc.estadoDocumento === 'auxiliar_revisado'
                        ? 'Revisado pelo profissional'
                        : 'Preparado para conferência'
                      : 'Documento preparatório independente do pagamento'}
                  </p>
                </div>
                {selectedRow.doc && (
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(selectedRow.doc!)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-ink px-3.5 py-2 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-lime" />
                    Abrir prévia
                  </button>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {previewDoc && (
        <AuxiliaryReceiptPreview
          documento={
            state.documentos.find((d) => d.id === previewDoc.id) ?? previewDoc
          }
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
}
