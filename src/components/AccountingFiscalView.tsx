import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  GitBranch,
  Info,
  Landmark,
  Layers,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import { useDemo } from '../domain/store';
import {
  buildContabilDemoCSV,
  buildFiscalDemoCSV,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  getLiquidacaoAnalise,
  getMeioLabel,
  triggerCSVDownload,
  validarPagamentosFiscais,
} from '../domain/engines';
import type {
  ColunasContabeisConfig,
  EstadoExportacaoContabil,
  NaturezaEventoFinanceiro,
} from '../domain/types';

type HubTab = 'fiscal' | 'contabil' | 'conciliacao';

const COLUNAS_LABELS: { key: keyof ColunasContabeisConfig; label: string }[] = [
  { key: 'beneficiario', label: 'Beneficiário + CPF' },
  { key: 'pagador', label: 'Pagador + CPF' },
  { key: 'prestadorExecutante', label: 'Executante + Natureza PF' },
  { key: 'servicoESessoes', label: 'Serviço administrativo' },
  { key: 'datasPrestacaoEPagamento', label: 'Datas de pagamento' },
  { key: 'meioEAdquirente', label: 'Meio, confirmação e adquirente' },
  { key: 'bandeiraEParcelamento', label: 'Bandeira e parcelas cartão' },
  { key: 'taxasEAntecipacoes', label: 'Taxas e antecipações' },
  { key: 'liquidoPrevistoELiquidado', label: 'Bruto, líquido previsto e liquidado' },
  { key: 'estornosEChargebacks', label: 'Estornos e chargebacks' },
  { key: 'referenciaDocumento', label: 'Referência do documento auxiliar' },
];

const DELIVERY_STEPS: { id: EstadoExportacaoContabil; label: string }[] = [
  { id: 'arquivo_gerado', label: 'Arquivo gerado' },
  { id: 'compartilhado', label: 'Compartilhado' },
  { id: 'recebido_escritorio', label: 'Recebido escritório' },
  { id: 'importado_erp', label: 'Importado ERP' },
  { id: 'conciliado', label: 'Conciliado' },
];

export function AccountingFiscalView() {
  const {
    state,
    periodoSelecionado,
    setPeriodoSelecionado,
    registrarExportacaoFiscalDemo,
    criarNovaVersaoPerfilContabil,
    gerarLoteContabil,
    avancarEstadoLoteContabil,
    conciliarLiquidacaoComJustificativa,
    registrarEventoFinanceiro,
  } = useDemo();

  const [tab, setTab] = useState<HubTab>('fiscal');

  // Accounting profile state
  const [selectedPerfilId, setSelectedPerfilId] = useState<string>(
    state.perfisContabeis[0]?.id ?? ''
  );
  const perfilAtual = useMemo(
    () =>
      state.perfisContabeis.find((p) => p.id === selectedPerfilId) ??
      state.perfisContabeis[0],
    [state.perfisContabeis, selectedPerfilId]
  );

  const [editColunas, setEditColunas] = useState<ColunasContabeisConfig>(
    perfilAtual.colunas
  );
  const [editContaReceita, setEditContaReceita] = useState<string>(
    perfilAtual.planoContasReceita
  );
  const [editCentroCusto, setEditCentroCusto] = useState<string>(
    perfilAtual.centroCusto
  );

  const handleSelectPerfil = (id: string) => {
    setSelectedPerfilId(id);
    const p = state.perfisContabeis.find((x) => x.id === id);
    if (p) {
      setEditColunas(p.colunas);
      setEditContaReceita(p.planoContasReceita);
      setEditCentroCusto(p.centroCusto);
    }
  };

  // Reconciliation states (Cenários 8 e 9)
  const [justificativaDiv, setJustificativaDiv] = useState<string>(
    'Tarifa adicional de liquidação expressa confirmada no extrato da adquirente.'
  );
  const [eventoPagId, setEventoPagId] = useState<string>(
    state.pagamentos[0]?.id ?? ''
  );
  const [eventoNatureza, setEventoNatureza] = useState<NaturezaEventoFinanceiro>(
    'chargeback'
  );
  const [eventoValor, setEventoValor] = useState<string>('100');
  const [eventoData, setEventoData] = useState<string>(state.conta.dataReferencia);
  const [eventoRef, setEventoRef] = useState<string>('Contestação cartão — demonstração');

  // Fiscal preview
  const validacoesFiscais = useMemo(
    () => validarPagamentosFiscais(state, periodoSelecionado),
    [state, periodoSelecionado]
  );
  const fiscalCSV = useMemo(
    () => buildFiscalDemoCSV(state, periodoSelecionado),
    [state, periodoSelecionado]
  );

  // Live preview using the draft columns or current profile
  const perfilComRascunho = useMemo(
    () => ({
      ...perfilAtual,
      planoContasReceita: editContaReceita,
      centroCusto: editCentroCusto,
      colunas: editColunas,
    }),
    [perfilAtual, editContaReceita, editCentroCusto, editColunas]
  );

  const contabilCSV = useMemo(
    () => buildContabilDemoCSV(state, periodoSelecionado, perfilComRascunho),
    [state, periodoSelecionado, perfilComRascunho]
  );

  const lotesFiscais = state.exportacaoLotes.filter(
    (l) => l.tipoExportacao === 'fiscal'
  );
  const lotesContabeis = state.exportacaoLotes.filter(
    (l) => l.tipoExportacao === 'contabil'
  );

  const handleDownloadFiscalDemo = () => {
    const filename = `escrituracao_carne_leao_DEMO_NAO_IMPORTAR_${periodoSelecionado}.csv`;
    triggerCSVDownload(filename, fiscalCSV);
    registrarExportacaoFiscalDemo(periodoSelecionado, filename);
  };

  const handleSalvarNovaVersaoPerfil = () => {
    const novo = criarNovaVersaoPerfilContabil(perfilAtual.id, {
      planoContasReceita: editContaReceita,
      centroCusto: editCentroCusto,
      colunas: editColunas,
    });
    setSelectedPerfilId(novo.id);
  };

  const handleDownloadContabil = () => {
    const filename = `pacote_contabil_${perfilAtual.chavePerfil}_v${perfilAtual.versao}_${periodoSelecionado}.csv`;
    triggerCSVDownload(filename, contabilCSV);
    gerarLoteContabil(periodoSelecionado, perfilAtual.id, filename);
  };

  const handleRegistrarEventoFin = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(eventoValor.replace(',', '.')) || 0;
    if (!eventoPagId || val <= 0) return;
    registrarEventoFinanceiro({
      pagamentoId: eventoPagId,
      natureza: eventoNatureza,
      direcao: eventoNatureza === 'recuperacao_chargeback' ? 'credito' : 'debito',
      valor: val,
      dataEfetiva: eventoData,
      referencia: eventoRef.trim() || 'Evento financeiro registrado na demo',
      origem: 'Registro manual na Conciliação Financeira',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header + Period */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Separação rigorosa: Trilha Fiscal ≠ Trilha Contábil ≠ Conciliação
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Central Fiscal, Contábil e Conciliação
          </h1>
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-full border border-hairline bg-surface p-1">
          {[
            { id: '2026-12', label: 'Dez/2026' },
            { id: '2026-11', label: 'Nov/2026' },
            { id: 'acumulado', label: 'Nov–Dez' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriodoSelecionado(p.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                periodoSelecionado === p.id
                  ? 'bg-ink text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3 Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          {
            id: 'fiscal' as const,
            label: '1. Trilha Fiscal (Receita Federal)',
            icon: Landmark,
          },
          {
            id: 'contabil' as const,
            label: '2. Trilha Contábil Configurável',
            icon: Layers,
          },
          {
            id: 'conciliacao' as const,
            label: '3. Conciliação Financeira',
            icon: Scale,
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-ink text-white'
                  : 'border border-hairline bg-surface text-ink hover:bg-canvas'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-lime' : 'text-muted'}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: FISCAL */}
      {tab === 'fiscal' && (
        <div className="space-y-6">
          {/* Mandatory honest banner */}
          <div className="flex items-start gap-3 rounded-3xl border border-peach bg-peach-soft p-5 text-xs text-ink">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-display text-sm font-bold">
                Prévia fiscal demonstrativa (DEMO_NAO_IMPORTAR) — sem transmissão à Receita Federal
              </p>
              <p className="mt-1 leading-relaxed text-muted">
                Esta exportação contém <strong>exclusivamente colunas fiscais estritas</strong>{' '}
                (CPFs do emissor, pagador e beneficiário, código de ocupação configurável, data de
                pagamento e valor bruto). Adquirente, bandeira, taxas e duração das sessões ficam
                isolados na Trilha Contábil. Os estados nesta demonstração limitam-se a{' '}
                <span className="font-mono text-ink">previa_demonstrativa</span> e{' '}
                <span className="font-mono text-ink">arquivo_demo_gerado</span>.
              </p>
            </div>
          </div>

          {!state.emissor.elegivelReceitaSaude ? (
            <div className="rounded-3xl border border-hairline bg-surface p-6 text-sm text-muted">
              <p className="font-display text-base font-bold text-ink">
                Trilha Receita Saúde / Carnê-Leão não aplicável ao perfil atual
              </p>
              <p className="mt-1.5 text-xs leading-relaxed">
                O perfil do prestador emissor está marcado como não elegível à trilha demonstrativa
                do Receita Saúde. Você pode alterar essa configuração no botão do perfil na barra
                lateral para testar o comportamento condicional.
              </p>
            </div>
          ) : (
            <>
              {/* Pre-validation table */}
              <section className="rounded-3xl border border-hairline bg-surface p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-ink">
                      Pré-validação fiscal ({validacoesFiscais.length} lançamentos no período)
                    </h2>
                    <p className="mt-0.5 text-xs text-muted">
                      Leiaute demonstrativo:{' '}
                      <span className="font-mono text-ink">CARNE-LEAO-MODELO-DEMO-2026</span> ·
                      Ocupação:{' '}
                      <span className="font-mono text-ink">
                        {state.executante.codigoOcupacaoConfiguravel}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadFiscalDemo}
                    className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
                  >
                    <Download className="h-4 w-4 text-lime" />
                    Baixar CSV demonstrativo (DEMO_NAO_IMPORTAR)
                  </button>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-hairline text-[11px] uppercase tracking-wider text-muted">
                        <th className="py-2.5 pr-4">Data pgto</th>
                        <th className="py-2.5 pr-4">Beneficiário (CPF)</th>
                        <th className="py-2.5 pr-4">Pagador (CPF)</th>
                        <th className="py-2.5 pr-4 text-right">Valor bruto</th>
                        <th className="py-2.5">Pré-validação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {validacoesFiscais.map((v) => (
                        <tr key={v.pagamentoId}>
                          <td className="py-3 pr-4 font-mono text-ink tabular-nums">
                            {formatDateBR(v.dataPagamento)}
                          </td>
                          <td className="py-3 pr-4">
                            <span className="font-semibold text-ink">{v.beneficiarioNome}</span>
                            <span className="block font-mono text-[11px] text-muted">
                              {v.beneficiarioCpf || 'Ausente'}
                            </span>
                          </td>
                          <td className="py-3 pr-4">
                            <span className="font-semibold text-ink">{v.pagadorNome}</span>
                            <span className="block font-mono text-[11px] text-muted">
                              {v.pagadorCpf || 'Ausente'}
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-right font-mono font-semibold text-ink tabular-nums">
                            {formatBRL(v.valorBruto)}
                          </td>
                          <td className="py-3">
                            {v.valido ? (
                              <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                                <span className="h-2 w-2 rounded-full bg-lime" />
                                Elegível na prévia
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-ink">
                                <span className="h-2 w-2 rounded-full bg-pink" />
                                {v.erros.join(' ')}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Strict Fiscal CSV Preview */}
              <section className="rounded-3xl border border-hairline bg-surface p-6">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  Prévia exata do CSV fiscal (zero colunas contábeis/adquirente)
                </p>
                <pre className="mt-3 overflow-x-auto rounded-2xl border border-hairline bg-canvas p-4 font-mono text-[11px] leading-relaxed text-ink">
                  {fiscalCSV}
                </pre>

                {lotesFiscais.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-hairline pt-4 text-xs">
                    <p className="font-semibold text-ink">
                      Histórico de gerações demonstrativas ({lotesFiscais.length})
                    </p>
                    {lotesFiscais.map((l) => (
                      <div
                        key={l.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas px-3.5 py-2"
                      >
                        <span className="font-mono text-ink">{l.arquivoNome}</span>
                        <span className="text-muted">
                          {l.estadoFiscalDemo} · {formatDateTimeBR(l.criadoEm)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: ACCOUNTING */}
      {tab === 'contabil' && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left: Profile Selector & Versioned Editor */}
            <section className="rounded-3xl border border-hairline bg-surface p-6 lg:col-span-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
                <GitBranch className="h-4 w-4 text-ink" />
                Perfis contábeis versionados
              </div>
              <p className="mt-1 text-xs text-muted">
                Alterar colunas ou plano de contas cria uma nova versão (v2, v3...) sem modificar
                lotes já gerados anteriormente.
              </p>

              <div className="mt-4 space-y-2">
                {state.perfisContabeis.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPerfil(p.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left text-xs transition-colors cursor-pointer ${
                      perfilAtual.id === p.id
                        ? 'border-ink bg-canvas font-bold text-ink'
                        : 'border-hairline bg-surface text-muted hover:text-ink'
                    }`}
                  >
                    <span>{p.nome}</span>
                    <span className="font-mono text-[11px]">v{p.versao}</span>
                  </button>
                ))}
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-2xl bg-lavender-soft p-3.5 text-[11px] leading-relaxed text-ink">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{perfilAtual.avisoHomologacao}</span>
              </div>

              {/* Editable Fields -> creates new version */}
              <div className="mt-5 space-y-3 border-t border-hairline pt-4 text-xs">
                <label className="block">
                  <span className="font-medium text-muted">Conta contábil de receita</span>
                  <input
                    type="text"
                    value={editContaReceita}
                    onChange={(e) => setEditContaReceita(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-muted">Centro de custo</span>
                  <input
                    type="text"
                    value={editCentroCusto}
                    onChange={(e) => setEditCentroCusto(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
                  />
                </label>

                <div className="pt-2">
                  <p className="font-semibold text-ink">Colunas incluídas no pacote:</p>
                  <div className="mt-2 grid gap-1.5">
                    {COLUNAS_LABELS.map((col) => (
                      <label
                        key={col.key}
                        className="flex cursor-pointer items-center gap-2 text-xs text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={editColunas[col.key]}
                          onChange={(e) =>
                            setEditColunas((prev) => ({
                              ...prev,
                              [col.key]: e.target.checked,
                            }))
                          }
                          className="h-3.5 w-3.5 accent-ink"
                        />
                        {col.label}
                      </label>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSalvarNovaVersaoPerfil}
                  className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-ink bg-surface px-4 py-2.5 text-xs font-bold text-ink hover:bg-canvas cursor-pointer"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  Salvar como nova versão (v{perfilAtual.versao + 1})
                </button>
              </div>
            </section>

            {/* Right: Live Preview + Export + Delivery Lifecycle */}
            <section className="space-y-5 lg:col-span-7">
              <div className="rounded-3xl border border-hairline bg-surface p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Prévia dinâmica · {perfilAtual.nome} v{perfilAtual.versao}
                    </p>
                    <h2 className="mt-0.5 font-display text-base font-bold text-ink">
                      Pacote contábil completo (com taxas, meios e conciliação)
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadContabil}
                    className="inline-flex items-center gap-2 rounded-full bg-lime px-5 py-2.5 text-xs font-bold text-ink hover:bg-lime-hover cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    Gerar e baixar pacote CSV
                  </button>
                </div>

                <pre className="mt-4 overflow-x-auto rounded-2xl border border-hairline bg-canvas p-4 font-mono text-[11px] leading-relaxed text-ink">
                  {contabilCSV}
                </pre>
              </div>

              {/* Delivery Lifecycle (arquivo_gerado -> compartilhado -> recebido_escritorio -> importado_erp -> conciliado) */}
              <div className="rounded-3xl border border-hairline bg-surface p-6">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 text-ink" />
                  <h3 className="font-display text-base font-bold text-ink">
                    Histórico de lotes e estados de entrega ({lotesContabeis.length})
                  </h3>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Compartilhar um arquivo não comprova recebimento pelo escritório nem importação no
                  ERP contábil. Cada etapa é registrada separadamente e preserva a versão do perfil.
                </p>

                <div className="mt-4 space-y-3">
                  {lotesContabeis.map((lote) => (
                    <div
                      key={lote.id}
                      className="rounded-2xl border border-hairline bg-canvas p-4"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs font-bold text-ink">
                            {lote.arquivoNome}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {lote.perfilContabilNome} v{lote.perfilContabilVersaoNumero} · Período{' '}
                            {lote.periodo} · {lote.itens.length} itens ·{' '}
                            {formatDateTimeBR(lote.criadoEm)}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-ink">
                          {lote.estadoContabil?.replaceAll('_', ' ')}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {DELIVERY_STEPS.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => avancarEstadoLoteContabil(lote.id, st.id)}
                            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                              lote.estadoContabil === st.id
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
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: FINANCIAL RECONCILIATION (Cenários 8 & 9) */}
      {tab === 'conciliacao' && (
        <div className="space-y-6">
          {/* Decomposed liquidations table */}
          <section className="rounded-3xl border border-hairline bg-surface p-6">
            <div className="border-b border-hairline pb-4">
              <h2 className="font-display text-base font-bold text-ink">
                Liquidações financeiras e divergências de conciliação
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Diferenças não explicadas mantêm a liquidação como <strong>divergente</strong> até
                que um evento financeiro e uma justificativa rastreável sejam registrados (Cenário
                8: Fernanda Costa).
              </p>
            </div>

            <div className="mt-4 space-y-3">
              {state.liquidacoes.map((liq) => {
                const pag = state.pagamentos.find((p) => p.id === liq.pagamentoId);
                if (!pag) return null;
                const aloc = state.alocacoes.find((a) => a.pagamentoId === pag.id);
                const par = aloc
                  ? state.parcelas.find((pr) => pr.id === aloc.parcelaId)
                  : undefined;
                const cob = par
                  ? state.cobrancas.find((c) => c.id === par.cobrancaId)
                  : undefined;
                const ben = cob
                  ? state.pessoas.find((p) => p.id === cob.beneficiarioPessoaId)
                  : undefined;
                const analise = getLiquidacaoAnalise(state, liq);
                const divergente = liq.estadoConciliacao === 'divergente';

                return (
                  <div
                    key={liq.id}
                    className={`rounded-2xl border p-4 ${
                      divergente
                        ? 'border-pink bg-pink-soft/60'
                        : 'border-hairline bg-canvas'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-ink">
                          {ben?.nome ?? '—'} · {getMeioLabel(pag.meioPagamento)}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          Pagamento {formatDateBR(pag.dataEfetiva)} · Prev. liquidação{' '}
                          {formatDateBR(liq.dataPrevista)} · Estado:{' '}
                          <strong className="text-ink">
                            {liq.estadoLiquidacao.replaceAll('_', ' ')}
                          </strong>{' '}
                          · Conciliação:{' '}
                          <strong className="text-ink">
                            {liq.estadoConciliacao.replaceAll('_', ' ')}
                          </strong>
                        </p>
                      </div>

                      <div className="text-right font-mono text-xs tabular-nums">
                        <p className="text-muted">
                          Bruto {formatBRL(analise.valorBruto)} · Esperado{' '}
                          <strong className="text-ink">
                            {formatBRL(analise.valorEsperadoLiquido)}
                          </strong>
                        </p>
                        {liq.valorEfetivamenteLiquidado !== undefined && (
                          <p className="mt-0.5 font-bold text-ink">
                            Liquidado: {formatBRL(liq.valorEfetivamenteLiquidado)}
                          </p>
                        )}
                      </div>
                    </div>

                    {divergente && (
                      <div className="mt-3 space-y-2.5 rounded-xl border border-hairline bg-surface p-3.5 text-xs">
                        <div className="flex items-center gap-2 font-bold text-ink">
                          <AlertTriangle className="h-4 w-4" />
                          Divergência não explicada de{' '}
                          <span className="font-mono tabular-nums">
                            {formatBRL(analise.diferencaConciliacao)}
                          </span>
                        </div>
                        <input
                          type="text"
                          value={justificativaDiv}
                          onChange={(e) => setJustificativaDiv(e.target.value)}
                          className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            conciliarLiquidacaoComJustificativa(
                              liq.id,
                              justificativaDiv,
                              analise.diferencaConciliacao
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-lime" />
                          Registrar ajuste financeiro e conciliar
                        </button>
                      </div>
                    )}

                    {liq.justificativaAjuste && (
                      <p className="mt-2 text-xs text-muted">
                        <strong className="text-ink">Justificativa registrada:</strong>{' '}
                        {liq.justificativaAjuste}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Register Refund / Chargeback / Chargeback Recovery without retroactive rewrite (Cenário 9) */}
          <section className="rounded-3xl border border-hairline bg-surface p-6">
            <h2 className="font-display text-base font-bold text-ink">
              Registrar estorno, chargeback ou recuperação (sem reescrita retroativa)
            </h2>
            <p className="mt-1 text-xs text-muted">
              O pagamento original mantém seu valor bruto e sua data efetiva intactos. O evento
              financeiro entra na sua própria data efetiva (ex.: pagamento de Daniela em Novembro de
              R$ 800,00 com estorno em Dezembro de R$ 200,00).
            </p>

            <form
              onSubmit={handleRegistrarEventoFin}
              className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5"
            >
              <label className="block text-xs lg:col-span-2">
                <span className="text-muted">Pagamento de referência</span>
                <select
                  value={eventoPagId}
                  onChange={(e) => setEventoPagId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
                >
                  {state.pagamentos.map((p) => {
                    const pagador = state.pessoas.find((x) => x.id === p.pagadorPessoaId);
                    return (
                      <option key={p.id} value={p.id}>
                        {pagador?.nome} · {formatDateBR(p.dataEfetiva)} · {formatBRL(p.valorBruto)}
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-muted">Natureza</span>
                <select
                  value={eventoNatureza}
                  onChange={(e) =>
                    setEventoNatureza(e.target.value as NaturezaEventoFinanceiro)
                  }
                  className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
                >
                  <option value="estorno">Estorno</option>
                  <option value="chargeback">Chargeback</option>
                  <option value="recuperacao_chargeback">Recuperação de chargeback</option>
                  <option value="ajuste_financeiro">Ajuste financeiro</option>
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-muted">Valor (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  value={eventoValor}
                  onChange={(e) => setEventoValor(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
                />
              </label>

              <label className="block text-xs">
                <span className="text-muted">Data efetiva do evento</span>
                <input
                  type="date"
                  value={eventoData}
                  onChange={(e) => setEventoData(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
                />
              </label>

              <label className="block text-xs sm:col-span-2 lg:col-span-4">
                <span className="text-muted">Referência / motivo</span>
                <input
                  type="text"
                  value={eventoRef}
                  onChange={(e) => setEventoRef(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
                />
              </label>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full rounded-full bg-ink px-4 py-2.5 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
                >
                  Gravar evento
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
