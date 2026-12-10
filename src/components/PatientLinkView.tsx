import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Link2,
  MailCheck,
  Plus,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useDemo, type GuidedReceiptPrefill } from '../domain/store';
import { formatDateTimeBR } from '../domain/engines';
import type { SolicitacaoPaciente } from '../domain/types';

interface MobilePatientSimulatorProps {
  tokenSeguro: string;
  standalone?: boolean;
  onBackToWorkspace?: () => void;
  onBackToPublic?: () => void;
}

export function MobilePatientSimulator({
  tokenSeguro,
  standalone = false,
  onBackToWorkspace,
  onBackToPublic,
}: MobilePatientSimulatorProps) {
  const { state, submeterDeclaracaoPaciente } = useDemo();
  const profPessoa = state.pessoas.find((p) => p.id === state.executante.pessoaId);
  const solicitacao = state.solicitacoes.find((s) => s.tokenSeguro === tokenSeguro);

  const [passo, setPasso] = useState<1 | 2 | 3 | 4>(1);
  const [email, setEmail] = useState('paciente.demo@exemplo.br');
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  const [codigoInput, setCodigoInput] = useState('');
  const [erroCodigo, setErroCodigo] = useState('');

  // Step 3 form
  const [benNome, setBenNome] = useState('Juliana Castro');
  const [benCpf, setBenCpf] = useState('000.909.808-11');
  const [benTel, setBenTel] = useState('(11) 99000-1122');
  const [pagadorIgual, setPagadorIgual] = useState(true);
  const [pagNome, setPagNome] = useState('');
  const [pagCpf, setPagCpf] = useState('');
  const [vinculoPag, setVinculoPag] = useState('Responsável financeiro');
  const [periodoInf, setPeriodoInf] = useState('Dezembro 2026');
  const [obsAdmin, setObsAdmin] = useState('');

  const revogada = solicitacao?.estadoSolicitacao === 'revogada';

  const handleValidarCodigo = () => {
    if (codigoInput.trim() !== '482910') {
      setErroCodigo('Para esta simulação, informe o código demonstrativo 482910.');
      return;
    }
    setErroCodigo('');
    setPasso(3);
  };

  const handleEnviarDeclaracao = (e: React.FormEvent) => {
    e.preventDefault();
    submeterDeclaracaoPaciente(tokenSeguro, {
      emailVerificadoDemo: email.trim(),
      beneficiarioNome: benNome.trim(),
      beneficiarioCpf: benCpf.trim(),
      beneficiarioTelefone: benTel.trim() || undefined,
      pagadorIgualBeneficiario: pagadorIgual,
      pagadorNome: pagadorIgual ? benNome.trim() : pagNome.trim(),
      pagadorCpf: pagadorIgual ? benCpf.trim() : pagCpf.trim(),
      vinculoPagador: pagadorIgual ? undefined : vinculoPag.trim(),
      periodoInformado: periodoInf.trim(),
      observacaoAdministrativa: obsAdmin.trim() || undefined,
    });
    setPasso(4);
  };

  const phoneCard = (
    <div className="mx-auto w-full max-w-[390px] rounded-[2rem] border border-hairline bg-surface p-5 sm:p-6">
      {/* Top mini brand */}
      <div className="flex items-center justify-between border-b border-hairline pb-3.5">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ink text-xs font-bold text-lime">
            P
          </span>
          <span className="font-display text-xs font-bold text-ink">
            Personapp · Envio de dados
          </span>
        </div>
        <span className="font-mono text-[10px] text-muted">Etapa {passo}/4</span>
      </div>

      {/* URL privacy note */}
      <div className="mt-3 rounded-xl bg-canvas px-3 py-2 font-mono text-[10px] text-muted">
        ?demo_token={tokenSeguro}
        <span className="mt-0.5 block font-sans text-[10px] text-muted">
          Token opaco — nenhum nome ou CPF trafega na URL.
        </span>
      </div>

      {revogada ? (
        <div className="mt-6 space-y-3 rounded-2xl border border-pink bg-pink-soft p-4 text-xs text-ink">
          <p className="font-bold">Este link foi revogado pelo profissional</p>
          <p className="leading-relaxed text-muted">
            O token não aceita mais envios. Solicite um novo link individual caso ainda precise
            informar dados cadastrais.
          </p>
        </div>
      ) : (
        <div className="mt-5">
          {/* Step 1: Access without account */}
          {passo === 1 && (
            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Solicitação de dados administrativos
                </p>
                <h2 className="mt-1 font-display text-lg font-bold text-ink">
                  {profPessoa?.nome ?? 'Profissional'}
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  {state.executante.conselho} {state.executante.numeroRegistro} ·{' '}
                  {state.executante.especialidade}
                </p>
              </div>

              <p className="text-xs leading-relaxed text-muted">
                Informe seus dados cadastrais (e os do pagador, se diferente) para organização de
                recibos. <strong className="text-ink">Você não precisa criar conta nem senha.</strong>
              </p>

              <div className="rounded-2xl bg-lavender-soft p-3.5 text-[11px] leading-relaxed text-ink">
                <strong>Apenas dados administrativos:</strong> não pedimos informações clínicas,
                diagnósticos nem dados de cartão.
              </div>

              <button
                type="button"
                onClick={() => setPasso(2)}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
              >
                Iniciar preenchimento sem conta
                <ArrowRight className="h-4 w-4 text-lime" />
              </button>
            </div>
          )}

          {/* Step 2: E-mail verification (simulated) */}
          {passo === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-ink">
                  Confirme acesso ao seu e-mail
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Em produção, o código por e-mail valida apenas o acesso à caixa de entrada —{' '}
                  <strong className="text-ink">
                    nunca comprova identidade civil nem titularidade de CPF
                  </strong>
                  .
                </p>
              </div>

              <label className="block text-xs">
                <span className="font-medium text-muted">Seu e-mail</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 text-sm text-ink"
                />
              </label>

              {!codigoEnviado ? (
                <button
                  type="button"
                  onClick={() => {
                    setCodigoEnviado(true);
                    setCodigoInput('482910');
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <MailCheck className="h-4 w-4 text-lime" />
                  Simular envio de código
                </button>
              ) : (
                <div className="space-y-3 rounded-2xl border border-hairline bg-canvas p-3.5">
                  <p className="text-[11px] text-muted">
                    Simulação local: nenhum e-mail real foi enviado. Use o código{' '}
                    <strong className="font-mono text-ink">482910</strong>.
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={codigoInput}
                    onChange={(e) => setCodigoInput(e.target.value)}
                    className="w-full rounded-xl border border-hairline bg-surface px-3.5 py-2 text-center font-mono text-base font-bold tracking-[0.25em] text-ink"
                  />
                  {erroCodigo && <p className="text-[11px] text-ink">{erroCodigo}</p>}
                  <button
                    type="button"
                    onClick={handleValidarCodigo}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-lime px-5 py-2.5 text-xs font-bold text-ink cursor-pointer"
                  >
                    Confirmar código e continuar
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setPasso(1)}
                className="text-xs font-medium text-muted hover:text-ink cursor-pointer"
              >
                ← Voltar
              </button>
            </div>
          )}

          {/* Step 3: Administrative Form */}
          {passo === 3 && (
            <form onSubmit={handleEnviarDeclaracao} className="space-y-3.5">
              <div>
                <h2 className="font-display text-base font-bold text-ink">
                  Dados para conferência do recibo
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  O profissional revisará estas informações antes de preparar qualquer documento.
                </p>
              </div>

              <label className="block text-xs">
                <span className="font-medium text-muted">Nome completo do paciente</span>
                <input
                  type="text"
                  required
                  value={benNome}
                  onChange={(e) => setBenNome(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-xs">
                  <span className="font-medium text-muted">CPF do paciente</span>
                  <input
                    type="text"
                    required
                    value={benCpf}
                    onChange={(e) => setBenCpf(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-medium text-muted">Telefone</span>
                  <input
                    type="text"
                    value={benTel}
                    onChange={(e) => setBenTel(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
                  />
                </label>
              </div>

              {/* Binary payer question */}
              <div className="rounded-2xl border border-hairline bg-canvas p-3">
                <p className="text-xs font-semibold text-ink">
                  O próprio paciente realizou o pagamento?
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPagadorIgual(true)}
                    className={`flex-1 rounded-full py-1.5 text-xs font-semibold cursor-pointer ${
                      pagadorIgual
                        ? 'bg-ink text-white'
                        : 'border border-hairline bg-surface text-ink'
                    }`}
                  >
                    Sim
                  </button>
                  <button
                    type="button"
                    onClick={() => setPagadorIgual(false)}
                    className={`flex-1 rounded-full py-1.5 text-xs font-semibold cursor-pointer ${
                      !pagadorIgual
                        ? 'bg-ink text-white'
                        : 'border border-hairline bg-surface text-ink'
                    }`}
                  >
                    Não (outro pagador)
                  </button>
                </div>

                {!pagadorIgual && (
                  <div className="mt-3 space-y-2.5">
                    <input
                      type="text"
                      required
                      placeholder="Nome completo do pagador"
                      value={pagNome}
                      onChange={(e) => setPagNome(e.target.value)}
                      className="w-full rounded-xl border border-hairline bg-surface px-3 py-2 text-xs text-ink"
                    />
                    <input
                      type="text"
                      required
                      placeholder="CPF do pagador"
                      value={pagCpf}
                      onChange={(e) => setPagCpf(e.target.value)}
                      className="w-full rounded-xl border border-hairline bg-surface px-3 py-2 font-mono text-xs text-ink"
                    />
                    <input
                      type="text"
                      placeholder="Vínculo (ex.: mãe, cônjuge)"
                      value={vinculoPag}
                      onChange={(e) => setVinculoPag(e.target.value)}
                      className="w-full rounded-xl border border-hairline bg-surface px-3 py-2 text-xs text-ink"
                    />
                  </div>
                )}
              </div>

              <label className="block text-xs">
                <span className="font-medium text-muted">
                  Período dos atendimentos solicitados
                </span>
                <input
                  type="text"
                  value={periodoInf}
                  onChange={(e) => setPeriodoInf(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-muted">
                  Observação administrativa (opcional — sem dados clínicos)
                </span>
                <textarea
                  rows={2}
                  value={obsAdmin}
                  onChange={(e) => setObsAdmin(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
                />
              </label>

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-lime px-5 py-3 text-xs font-bold text-ink hover:bg-lime-hover cursor-pointer"
              >
                <Check className="h-4 w-4" />
                Enviar dados para revisão
              </button>
            </form>
          )}

          {/* Step 4: Honest Confirmation */}
          {passo === 4 && (
            <div className="space-y-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lime-soft text-ink">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-ink">
                  Dados enviados para a Caixa de Revisão
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  <strong className="text-ink">Importante:</strong> este envio{' '}
                  <strong>não comprova pagamento</strong> e{' '}
                  <strong>não emite recibo automaticamente</strong>. O profissional conferirá seus
                  dados e o recebimento antes de preparar o documento.
                </p>
              </div>

              <div className="rounded-2xl border border-hairline bg-canvas p-3.5 text-[11px] leading-relaxed text-muted">
                <strong className="text-ink">Transparência da demonstração:</strong> o envio foi
                salvo no armazenamento local (<span className="font-mono">localStorage</span>) deste
                mesmo navegador para que você possa vê-lo imediatamente na Caixa de Revisão do
                painel profissional. Não há sincronização entre dispositivos diferentes nesta demo.
              </div>

              <div className="flex flex-col gap-2">
                {onBackToWorkspace && (
                  <button
                    type="button"
                    onClick={onBackToWorkspace}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    Ver na Caixa de Revisão do painel
                    <ArrowRight className="h-3.5 w-3.5 text-lime" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPasso(1);
                    setCodigoEnviado(false);
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-full border border-hairline bg-surface px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Simular novo envio
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (!standalone) return phoneCard;

  return (
    <div className="min-h-screen bg-canvas px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBackToPublic && (
              <button
                type="button"
                onClick={onBackToPublic}
                className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-hairline/30 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Página pública
              </button>
            )}
            {onBackToWorkspace && (
              <button
                type="button"
                onClick={onBackToWorkspace}
                className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
              >
                Abrir painel profissional
                <ArrowRight className="h-3.5 w-3.5 text-lime" />
              </button>
            )}
          </div>
          <span className="text-xs font-medium text-muted">
            Simulador mobile do paciente (EXP-01)
          </span>
        </div>

        {phoneCard}
      </div>
    </div>
  );
}

interface PatientLinkViewProps {
  onOpenGuidedWithPrefill: (prefill: GuidedReceiptPrefill) => void;
  onOpenStandaloneMobile: (token: string) => void;
}

export function PatientLinkView({
  onOpenGuidedWithPrefill,
  onOpenStandaloneMobile,
}: PatientLinkViewProps) {
  const {
    state,
    criarSolicitacaoLink,
    atualizarEstadoSolicitacao,
    notify,
  } = useDemo();

  const [selectedId, setSelectedId] = useState<string>(
    state.solicitacoes[0]?.id ?? ''
  );
  const [showSimulator, setShowSimulator] = useState<boolean>(false);

  const selected: SolicitacaoPaciente | undefined = useMemo(
    () =>
      state.solicitacoes.find((s) => s.id === selectedId) ??
      state.solicitacoes[0],
    [state.solicitacoes, selectedId]
  );

  const handleCreateLink = () => {
    const token = criarSolicitacaoLink();
    const newly = state.solicitacoes.find((s) => s.tokenSeguro === token);
    if (newly) setSelectedId(newly.id);
    setShowSimulator(true);
  };

  const handleCopyLink = (token: string) => {
    const fakeUrl = `${window.location.origin}/?demo_token=${token}`;
    navigator.clipboard?.writeText(fakeUrl).catch(() => {});
    notify('Link com token opaco copiado (sem PII na URL).', 'neutral');
  };

  const estadoLabel = (est: SolicitacaoPaciente['estadoSolicitacao']) => {
    switch (est) {
      case 'recebida':
        return 'Recebida para revisão';
      case 'dados_confirmados':
        return 'Dados cadastrais confirmados';
      case 'devolvida_ajuste':
        return 'Devolvida para ajuste';
      case 'revogada':
        return 'Link revogado';
      case 'enviada':
        return 'Aguardando envio do paciente';
      default:
        return est.replaceAll('_', ' ');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Prévia interativa · Caixa de Revisão + Simulador Mobile (EXP-01)
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Solicitações de dados por link individual
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowSimulator((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-canvas cursor-pointer"
          >
            <Smartphone className="h-3.5 w-3.5" />
            {showSimulator ? 'Ocultar simulador mobile' : 'Testar tela do paciente aqui'}
          </button>
          <button
            type="button"
            onClick={handleCreateLink}
            className="inline-flex items-center gap-1.5 rounded-full bg-lime px-4 py-2 text-xs font-bold text-ink hover:bg-lime-hover cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Gerar novo link com token opaco
          </button>
        </div>
      </div>

      {/* Main Split: Inbox + Detail or Mobile Simulator */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Inbox List */}
        <section className="rounded-3xl border border-hairline bg-surface p-5 lg:col-span-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Solicitações registradas ({state.solicitacoes.length})
          </p>
          <div className="mt-4 space-y-2.5">
            {state.solicitacoes.map((sol) => {
              const active = selected?.id === sol.id;
              const dot =
                sol.estadoSolicitacao === 'recebida'
                  ? 'bg-peach'
                  : sol.estadoSolicitacao === 'dados_confirmados'
                    ? 'bg-lime'
                    : sol.estadoSolicitacao === 'revogada'
                      ? 'bg-pink'
                      : 'bg-sky';
              return (
                <button
                  key={sol.id}
                  type="button"
                  onClick={() => setSelectedId(sol.id)}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-ink bg-canvas'
                      : 'border-hairline bg-surface hover:bg-canvas/60'
                  }`}
                >
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-ink">
                      {sol.dadosDeclarados?.beneficiarioNome ?? 'Aguardando preenchimento'}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
                      {sol.tokenSeguro}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {estadoLabel(sol.estadoSolicitacao)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Selected Detail & Optional Embedded Mobile Simulator */}
        <section className="rounded-3xl border border-hairline bg-surface p-6 lg:col-span-7">
          {!selected ? (
            <p className="py-12 text-center text-xs text-muted">
              Selecione uma solicitação ou gere um novo link.
            </p>
          ) : showSimulator ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-3">
                <p className="text-xs font-semibold text-ink">
                  Simulador mobile vinculado ao token{' '}
                  <span className="font-mono">{selected.tokenSeguro}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setShowSimulator(false)}
                  className="text-xs font-semibold text-muted hover:text-ink cursor-pointer"
                >
                  Voltar à revisão profissional
                </button>
              </div>
              <MobilePatientSimulator
                tokenSeguro={selected.tokenSeguro}
                onBackToWorkspace={() => setShowSimulator(false)}
              />
            </div>
          ) : (
            <div className="space-y-5">
              {/* Top Bar */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Revisão de solicitação · {estadoLabel(selected.estadoSolicitacao)}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-ink">
                    {selected.dadosDeclarados?.beneficiarioNome ??
                      'Link aguardando resposta'}
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-muted">
                    Token: {selected.tokenSeguro} · Expira em{' '}
                    {formatDateTimeBR(selected.expiraEm)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyLink(selected.tokenSeguro)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-3 py-1.5 text-xs font-semibold text-ink hover:bg-hairline/40 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copiar link
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenStandaloneMobile(selected.tokenSeguro)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-3 py-1.5 text-xs font-semibold text-ink hover:bg-hairline/40 cursor-pointer"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    Tela cheia mobile
                  </button>
                </div>
              </div>

              {/* Explicit 3-Axis Separation Banner */}
              <div className="grid gap-3 rounded-2xl border border-hairline bg-canvas p-4 text-xs sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Solicitação
                  </p>
                  <p className="mt-0.5 font-bold text-ink">
                    {estadoLabel(selected.estadoSolicitacao)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Pagamento
                  </p>
                  <p className="mt-0.5 font-bold text-ink">Não confirmado</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Documento
                  </p>
                  <p className="mt-0.5 font-bold text-ink">Não preparado</p>
                </div>
              </div>

              {/* Declared Data */}
              {selected.dadosDeclarados ? (
                <div className="space-y-3 rounded-2xl border border-hairline p-4 text-xs">
                  <p className="font-bold text-ink">
                    Dados declarados pelo paciente (origem: envio via link individual)
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <span className="text-muted">Beneficiário:</span>
                      <p className="font-semibold text-ink">
                        {selected.dadosDeclarados.beneficiarioNome} ·{' '}
                        <span className="font-mono">
                          {selected.dadosDeclarados.beneficiarioCpf}
                        </span>
                      </p>
                    </div>
                    <div>
                      <span className="text-muted">Pagador informado:</span>
                      <p className="font-semibold text-ink">
                        {selected.dadosDeclarados.pagadorNome} ·{' '}
                        <span className="font-mono">
                          {selected.dadosDeclarados.pagadorCpf}
                        </span>
                        {selected.dadosDeclarados.vinculoPagador && (
                          <span className="ml-1 font-normal text-muted">
                            ({selected.dadosDeclarados.vinculoPagador})
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted">E-mail validado (simulação):</span>
                      <p className="font-mono text-ink">
                        {selected.dadosDeclarados.emailVerificadoDemo}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted">Período informado:</span>
                      <p className="font-semibold text-ink">
                        {selected.dadosDeclarados.periodoInformado}
                      </p>
                    </div>
                  </div>
                  {selected.dadosDeclarados.observacaoAdministrativa && (
                    <p className="rounded-xl bg-canvas p-3 text-muted">
                      <strong className="text-ink">Observação:</strong>{' '}
                      {selected.dadosDeclarados.observacaoAdministrativa}
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-hairline bg-canvas p-5 text-center">
                  <p className="text-xs text-muted">
                    Este link ainda não recebeu dados. Abra o simulador mobile para preencher como
                    paciente.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowSimulator(true)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Link2 className="h-3.5 w-3.5 text-lime" />
                    Abrir simulador para este token
                  </button>
                </div>
              )}

              {/* Actions */}
              {selected.estadoSolicitacao !== 'revogada' && (
                <div className="flex flex-wrap items-center gap-2.5">
                  {selected.dadosDeclarados &&
                    selected.estadoSolicitacao !== 'dados_confirmados' && (
                      <button
                        type="button"
                        onClick={() =>
                          atualizarEstadoSolicitacao(
                            selected.id,
                            'dados_confirmados',
                            'Dados cadastrais revisados pelo profissional; pagamento segue verificado à parte.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-lime px-4 py-2 text-xs font-bold text-ink hover:bg-lime-hover cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Confirmar dados cadastrais
                      </button>
                    )}

                  {selected.dadosDeclarados && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenGuidedWithPrefill({
                          beneficiarioPessoaId: selected.beneficiarioPessoaId,
                          descricaoServico: `Atendimento — ${selected.dadosDeclarados?.periodoInformado ?? 'Dezembro 2026'}`,
                          origemSolicitacaoId: selected.id,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-lime" />
                      Confirmar pagamento e preparar recibo
                    </button>
                  )}

                  {selected.dadosDeclarados && (
                    <button
                      type="button"
                      onClick={() =>
                        atualizarEstadoSolicitacao(
                          selected.id,
                          'devolvida_ajuste',
                          'Solicitado ajuste no CPF do pagador.'
                        )
                      }
                      className="rounded-full border border-hairline bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-canvas cursor-pointer"
                    >
                      Devolver para ajuste
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      atualizarEstadoSolicitacao(
                        selected.id,
                        'revogada',
                        'Link revogado pelo profissional. Revogação impede novos acessos ao link, sem recolher arquivos eventualmente já salvos pelo usuário.'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-hairline bg-surface px-3.5 py-2 text-xs font-semibold text-muted hover:text-ink cursor-pointer"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Revogar link
                  </button>
                </div>
              )}

              {/* Honest Revocation Limit + Audit History */}
              <div className="space-y-3 border-t border-hairline pt-4">
                <div className="flex items-start gap-2 rounded-xl bg-peach-soft px-3.5 py-2.5 text-[11px] text-ink">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Revogar o link bloqueia imediatamente novos acessos futuros pelo token, mas não
                    impede cópias que já tenham sido salvas fora do sistema.
                  </span>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Histórico de revisão
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {selected.historicoRevisao.map((h, i) => (
                      <div
                        key={i}
                        className="rounded-xl bg-canvas px-3 py-2 text-[11px]"
                      >
                        <div className="flex justify-between gap-2 font-semibold text-ink">
                          <span>{h.acao}</span>
                          <span className="shrink-0 font-mono text-muted">
                            {formatDateTimeBR(h.em)}
                          </span>
                        </div>
                        {h.nota && <p className="mt-0.5 text-muted">{h.nota}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
