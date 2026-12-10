import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CreditCard,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useDemo, type GuidedReceiptPrefill } from '../domain/store';
import {
  findPessoaByNormalizedCpf,
  isSameNormalizedCpf,
  validateCpf,
} from '../domain/cpf';
import {
  formatBRL,
  formatDateBR,
  getConfirmacaoLabel,
  getMeioLabel,
  getParcelaSaldo,
  normalizePositiveMonetaryValue,
} from '../domain/engines';
import {
  getDefaultAdquirente,
  validateParcelaForBeneficiario,
} from '../domain/integrity';
import type {
  Documento,
  EstadoConfirmacaoPagamento,
  MeioPagamento,
} from '../domain/types';
import { AuxiliaryReceiptPreview } from './AuxiliaryReceiptPreview';
import type { WorkspaceTab } from './WorkspaceShell';

interface GuidedReceiptViewProps {
  prefill?: GuidedReceiptPrefill | null;
  onClearPrefill?: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
}

const STEPS = [
  { num: 1, title: 'Beneficiário e pagador' },
  { num: 2, title: 'Serviço e vínculo' },
  { num: 3, title: 'Pagamento' },
  { num: 4, title: 'Revisão final' },
];

export function GuidedReceiptView({
  prefill,
  onClearPrefill,
  onNavigate,
}: GuidedReceiptViewProps) {
  const { state, criarReciboGuiado } = useDemo();

  const pacientesCadastrados = useMemo(
    () => state.pessoas.filter((p) => p.id !== state.executante.pessoaId),
    [state.pessoas, state.executante.pessoaId]
  );

  const [step, setStep] = useState(1);

  // Step 1
  const [modoBeneficiario, setModoBeneficiario] = useState<'existente' | 'novo'>(
    'existente'
  );
  const [beneficiarioId, setBeneficiarioId] = useState<string>(
    prefill?.beneficiarioPessoaId ?? 'pes_lucas'
  );
  const [novoBenNome, setNovoBenNome] = useState('');
  const [novoBenCpf, setNovoBenCpf] = useState('');
  const [novoBenEmail, setNovoBenEmail] = useState('');

  const [pagadorIgual, setPagadorIgual] = useState<boolean>(
    prefill?.pagadorPessoaId
      ? prefill.pagadorPessoaId === prefill.beneficiarioPessoaId
      : true
  );
  const [modoPagador, setModoPagador] = useState<'existente' | 'novo'>('existente');
  const [pagadorId, setPagadorId] = useState<string>(
    prefill?.pagadorPessoaId ?? 'pes_roberto'
  );
  const [novoPagNome, setNovoPagNome] = useState('');
  const [novoPagCpf, setNovoPagCpf] = useState('');

  // Step 2
  const initialParcelaValid =
    prefill?.parcelaId &&
    prefill?.beneficiarioPessoaId &&
    validateParcelaForBeneficiario(
      state,
      prefill.parcelaId,
      prefill.beneficiarioPessoaId
    ).ok;

  const [parcelaSelecionadaId, setParcelaSelecionadaId] = useState<string>(
    initialParcelaValid && prefill?.parcelaId ? prefill.parcelaId : ''
  );
  const [planoSelecionadoId, setPlanoSelecionadoId] = useState<string | undefined>(
    initialParcelaValid ? prefill?.planoId : undefined
  );
  const [descricaoServico, setDescricaoServico] = useState<string>(
    prefill?.descricaoServico ??
      state.servicos[0]?.descricaoAdministrativa ??
      'Sessão de psicoterapia individual'
  );
  const [dataPrestacao, setDataPrestacao] = useState<string>(
    prefill?.dataPrestacao ?? state.conta.dataReferencia
  );
  const [duracaoMinutos, setDuracaoMinutos] = useState<string>('50');

  // Step 3
  const [pagamentoJaConfirmado, setPagamentoJaConfirmado] = useState<boolean>(true);
  const [dataPagamento, setDataPagamento] = useState<string>(
    state.conta.dataReferencia
  );
  const [valorBrutoStr, setValorBrutoStr] = useState<string>(
    prefill?.valorBruto ? String(prefill.valorBruto) : '260'
  );
  const [meioPagamento, setMeioPagamento] = useState<MeioPagamento>('pix');
  const [nivelConfirmacao, setNivelConfirmacao] = useState<
    Exclude<EstadoConfirmacaoPagamento, 'nao_confirmado'>
  >('confirmado_por_evidencia');
  const [evidenciaRef, setEvidenciaRef] = useState<string>('');
  const [adquirenteId, setAdquirenteId] = useState<string>(
    getDefaultAdquirente(state.adquirentes)?.id ?? ''
  );
  const [bandeira, setBandeira] = useState<string>('Visa');
  const [parcelasCartao, setParcelasCartao] = useState<number>(1);
  const [antecipado, setAntecipado] = useState<boolean>(false);

  // Result & feedback
  const [documentoCriado, setDocumentoCriado] = useState<Documento | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!state.adquirentes.some((a) => a.id === adquirenteId)) {
      setAdquirenteId(getDefaultAdquirente(state.adquirentes)?.id ?? '');
    }
  }, [state.adquirentes, adquirenteId]);

  useEffect(() => {
    if (!prefill) return;
    const targetBenId = prefill.beneficiarioPessoaId ?? beneficiarioId;
    if (prefill.beneficiarioPessoaId) {
      setModoBeneficiario('existente');
      setBeneficiarioId(prefill.beneficiarioPessoaId);
    }
    if (prefill.pagadorPessoaId) {
      const same = prefill.pagadorPessoaId === targetBenId;
      setPagadorIgual(same);
      if (!same) {
        setModoPagador('existente');
        setPagadorId(prefill.pagadorPessoaId);
      }
    }
    if (prefill.parcelaId) {
      const check = validateParcelaForBeneficiario(
        state,
        prefill.parcelaId,
        targetBenId
      );
      if (check.ok) {
        setParcelaSelecionadaId(prefill.parcelaId);
        setPlanoSelecionadoId(check.cobranca.planoId ?? prefill.planoId);
      } else {
        setParcelaSelecionadaId('');
        setPlanoSelecionadoId(undefined);
      }
    } else {
      setParcelaSelecionadaId('');
      setPlanoSelecionadoId(undefined);
    }
    if (prefill.descricaoServico) setDescricaoServico(prefill.descricaoServico);
    if (prefill.valorBruto) setValorBrutoStr(String(prefill.valorBruto));
    if (prefill.dataPrestacao) setDataPrestacao(prefill.dataPrestacao);
    setSubmitError(null);
    setDocumentoCriado(null);
    setStep(1);
  }, [prefill]);

  // Open installments for the selected beneficiary
  const parcelasAbertasBeneficiario = useMemo(() => {
    if (modoBeneficiario !== 'existente') return [];
    const cobIds = new Set(
      state.cobrancas
        .filter((c) => c.beneficiarioPessoaId === beneficiarioId)
        .map((c) => c.id)
    );
    return state.parcelas
      .filter((par) => cobIds.has(par.cobrancaId))
      .map((par) => {
        const cob = state.cobrancas.find((c) => c.id === par.cobrancaId)!;
        const saldo = getParcelaSaldo(state, par);
        return { parcela: par, cobranca: cob, saldo };
      })
      .filter((item) => !item.saldo.quitada);
  }, [modoBeneficiario, beneficiarioId, state]);

  // Garante descarte automático de parcela incompatível em qualquer transição de beneficiário/etapa (AUD-A02)
  useEffect(() => {
    if (!parcelaSelecionadaId) return;
    const stillValid =
      modoBeneficiario === 'existente' &&
      parcelasAbertasBeneficiario.some(
        (item) => item.parcela.id === parcelaSelecionadaId
      );
    if (!stillValid) {
      setParcelaSelecionadaId('');
      setPlanoSelecionadoId(undefined);
    }
  }, [modoBeneficiario, parcelasAbertasBeneficiario, parcelaSelecionadaId]);

  const parcelaSelecionadaInfo = useMemo(
    () =>
      parcelasAbertasBeneficiario.find(
        (item) => item.parcela.id === parcelaSelecionadaId
      ) ?? null,
    [parcelasAbertasBeneficiario, parcelaSelecionadaId]
  );

  const handleChangeMeio = (novoMeio: MeioPagamento) => {
    setMeioPagamento(novoMeio);
    if (novoMeio === 'dinheiro') {
      setNivelConfirmacao('declarado_profissional');
    } else if (novoMeio === 'cartao_credito' || novoMeio === 'cartao_debito') {
      setNivelConfirmacao('transacao_capturada');
      if (novoMeio === 'cartao_debito') {
        setParcelasCartao(1);
        setAntecipado(false);
      }
    } else {
      setNivelConfirmacao('confirmado_por_evidencia');
    }
  };

  const valorBrutoNum = Number(valorBrutoStr.replace(',', '.')) || 0;
  const isCartao =
    meioPagamento === 'cartao_credito' || meioPagamento === 'cartao_debito';
  const adquirenteAtual = state.adquirentes.find((a) => a.id === adquirenteId);

  const taxaEstimadaInfo = useMemo(() => {
    if (!isCartao || !adquirenteAtual) return null;
    const pct =
      meioPagamento === 'cartao_debito'
        ? adquirenteAtual.taxaDebitoPct
        : parcelasCartao > 1
          ? adquirenteAtual.taxaCreditoParceladoPct
          : adquirenteAtual.taxaCreditoAvistaPct;
    const valorTaxa = Number(((valorBrutoNum * pct) / 100).toFixed(2));
    const valorAntec = antecipado
      ? Number(
          ((valorBrutoNum * adquirenteAtual.taxaAntecipacaoMensalPct) / 100).toFixed(
            2
          )
        )
      : 0;
    const liquidoEstimado = Number(
      Math.max(0, valorBrutoNum - valorTaxa - valorAntec).toFixed(2)
    );
    return { pct, valorTaxa, valorAntec, liquidoEstimado };
  }, [isCartao, adquirenteAtual, meioPagamento, parcelasCartao, valorBrutoNum, antecipado]);

  // Validação de CPF e detecção de duplicidade (AUD-A03)
  const novoBenDuplicado = useMemo(
    () =>
      modoBeneficiario === 'novo'
        ? findPessoaByNormalizedCpf(state.pessoas, state.conta.id, novoBenCpf)
        : undefined,
    [modoBeneficiario, state.pessoas, state.conta.id, novoBenCpf]
  );

  const novoBenCpfCheck = useMemo(
    () =>
      modoBeneficiario === 'novo' && novoBenCpf.trim().length > 0
        ? validateCpf(novoBenCpf, { allowKnownDemoSynthetic: false })
        : null,
    [modoBeneficiario, novoBenCpf]
  );

  const novoPagDuplicado = useMemo(
    () =>
      !pagadorIgual && modoPagador === 'novo'
        ? findPessoaByNormalizedCpf(state.pessoas, state.conta.id, novoPagCpf)
        : undefined,
    [pagadorIgual, modoPagador, state.pessoas, state.conta.id, novoPagCpf]
  );

  const novoPagCpfCheck = useMemo(
    () =>
      !pagadorIgual && modoPagador === 'novo' && novoPagCpf.trim().length > 0
        ? validateCpf(novoPagCpf, { allowKnownDemoSynthetic: false })
        : null,
    [pagadorIgual, modoPagador, novoPagCpf]
  );

  const novoPagIgualNovoBen =
    !pagadorIgual &&
    modoBeneficiario === 'novo' &&
    modoPagador === 'novo' &&
    isSameNormalizedCpf(novoBenCpf, novoPagCpf);

  const step1Valid =
    (modoBeneficiario === 'existente'
      ? Boolean(beneficiarioId)
      : novoBenNome.trim().length >= 3 &&
        !novoBenDuplicado &&
        Boolean(novoBenCpfCheck?.valid)) &&
    (pagadorIgual ||
      (modoPagador === 'existente'
        ? Boolean(pagadorId)
        : novoPagNome.trim().length >= 3 &&
          !novoPagDuplicado &&
          !novoPagIgualNovoBen &&
          Boolean(novoPagCpfCheck?.valid)));

  const step2Valid = descricaoServico.trim().length >= 3 && Boolean(dataPrestacao);

  const bloqueioNaoPago =
    !pagamentoJaConfirmado && state.emissor.elegivelReceitaSaude;

  const valorMoneyCheck = normalizePositiveMonetaryValue(valorBrutoNum);
  const valorExcedeParcela = Boolean(
    parcelaSelecionadaInfo &&
      valorMoneyCheck.ok &&
      valorMoneyCheck.cents > parcelaSelecionadaInfo.saldo.saldoRestanteCents
  );

  const step3Valid =
    pagamentoJaConfirmado &&
    valorMoneyCheck.ok &&
    Boolean(dataPagamento) &&
    !valorExcedeParcela &&
    (!isCartao || Boolean(adquirenteAtual));

  const selectedBeneficiarioObj =
    modoBeneficiario === 'existente'
      ? state.pessoas.find((p) => p.id === beneficiarioId)
      : { nome: novoBenNome || 'Nova pessoa', cpf: novoBenCpf || '—' };

  const selectedPagadorObj = pagadorIgual
    ? selectedBeneficiarioObj
    : modoPagador === 'existente'
      ? state.pessoas.find((p) => p.id === pagadorId)
      : { nome: novoPagNome || 'Novo pagador', cpf: novoPagCpf || '—' };

  const handleConfirmarPreparo = () => {
    const result = criarReciboGuiado({
      beneficiarioExistenteId:
        modoBeneficiario === 'existente' ? beneficiarioId : undefined,
      novoBeneficiario:
        modoBeneficiario === 'novo'
          ? { nome: novoBenNome, cpf: novoBenCpf, email: novoBenEmail }
          : undefined,
      pagadorIgualBeneficiario: pagadorIgual,
      pagadorExistenteId:
        !pagadorIgual && modoPagador === 'existente' ? pagadorId : undefined,
      novoPagador:
        !pagadorIgual && modoPagador === 'novo'
          ? { nome: novoPagNome, cpf: novoPagCpf }
          : undefined,
      parcelaExistenteId:
        modoBeneficiario === 'existente' && parcelaSelecionadaInfo
          ? parcelaSelecionadaInfo.parcela.id
          : undefined,
      planoId:
        modoBeneficiario === 'existente' && parcelaSelecionadaInfo
          ? parcelaSelecionadaInfo.cobranca.planoId ?? planoSelecionadoId
          : undefined,
      descricaoServico: descricaoServico.trim(),
      dataPrestacao,
      duracaoMinutos: duracaoMinutos ? Number(duracaoMinutos) : undefined,
      dataPagamento,
      valorBruto: valorBrutoNum,
      meioPagamento,
      nivelConfirmacao,
      evidenciaRef: evidenciaRef.trim() || undefined,
      adquirenteId: isCartao ? adquirenteAtual?.id : undefined,
      bandeira: isCartao ? bandeira : undefined,
      parcelasCartao: meioPagamento === 'cartao_credito' ? parcelasCartao : undefined,
      antecipado: meioPagamento === 'cartao_credito' ? antecipado : undefined,
    });

    if (!result.ok) {
      setSubmitError(result.message);
      return;
    }

    setSubmitError(null);
    setDocumentoCriado(result.data);
    onClearPrefill?.();
  };

  const resetWizard = () => {
    setDocumentoCriado(null);
    setSubmitError(null);
    setStep(1);
    setParcelaSelecionadaId('');
    setPlanoSelecionadoId(undefined);
    setEvidenciaRef('');
    setPagamentoJaConfirmado(true);
    onClearPrefill?.();
  };

  // Render live receipt after creation (Cenário 10)
  if (documentoCriado) {
    const liveDoc =
      state.documentos.find((d) => d.id === documentoCriado.id) ?? documentoCriado;
    return (
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Recibo guiado concluído
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-ink">
              Recibo auxiliar pronto para conferência
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={resetWizard}
              className="rounded-full border border-hairline bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-canvas cursor-pointer"
            >
              Preparar outro recibo
            </button>
            <button
              type="button"
              onClick={() => onNavigate('overview')}
              className="rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
            >
              Ver na Visão Geral
            </button>
          </div>
        </div>

        <AuxiliaryReceiptPreview documento={liveDoc} embedded />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Fluxo guiado completo · Adaptativo
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Preparar recibo auxiliar
          </h1>
        </div>
        <p className="text-xs text-muted">
          Paciente recorrente em Pix leva até 5 decisões · Cadastro único sem duplicação
        </p>
      </div>

      {/* Stepper */}
      <div className="flex flex-wrap items-center gap-2">
        {STEPS.map((s) => {
          const active = step === s.num;
          const completed = step > s.num;
          const canJump = s.num < step;
          return (
            <button
              key={s.num}
              type="button"
              disabled={!canJump}
              onClick={() => canJump && setStep(s.num)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-ink text-white'
                  : completed
                    ? 'border border-hairline bg-surface text-ink hover:bg-canvas cursor-pointer'
                    : 'border border-hairline bg-canvas text-muted'
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                  active
                    ? 'bg-lime text-ink'
                    : completed
                      ? 'bg-lime-soft text-ink'
                      : 'bg-hairline text-muted'
                }`}
              >
                {completed ? <Check className="h-3 w-3" /> : s.num}
              </span>
              <span className="whitespace-nowrap">{s.title}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Form Panel */}
        <div className="rounded-3xl border border-hairline bg-surface p-6 sm:p-7 lg:col-span-8">
          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">
                  1. Quem recebeu o atendimento?
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Pessoas já cadastradas são reaproveitadas sem criar duplicidades.
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setModoBeneficiario('existente');
                      setSubmitError(null);
                    }}
                    className={`rounded-full px-4 py-2 text-xs font-semibold cursor-pointer ${
                      modoBeneficiario === 'existente'
                        ? 'bg-ink text-white'
                        : 'border border-hairline bg-canvas text-ink'
                    }`}
                  >
                    Paciente já cadastrado
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModoBeneficiario('novo');
                      setParcelaSelecionadaId('');
                      setPlanoSelecionadoId(undefined);
                      setSubmitError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold cursor-pointer ${
                      modoBeneficiario === 'novo'
                        ? 'bg-ink text-white'
                        : 'border border-hairline bg-canvas text-ink'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Cadastrar nova pessoa (PF)
                  </button>
                </div>

                {modoBeneficiario === 'existente' ? (
                  <div className="mt-4">
                    <label className="block">
                      <span className="text-xs font-medium text-muted">
                        Selecione o beneficiário
                      </span>
                      <select
                        value={beneficiarioId}
                        onChange={(e) => {
                          setBeneficiarioId(e.target.value);
                          setParcelaSelecionadaId('');
                          setPlanoSelecionadoId(undefined);
                          setSubmitError(null);
                        }}
                        className="mt-1.5 w-full rounded-2xl border border-hairline bg-canvas px-4 py-3 text-sm font-medium text-ink"
                      >
                        {pacientesCadastrados.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nome} — CPF {p.cpf}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <label className="block sm:col-span-2">
                        <span className="text-xs font-medium text-muted">
                          Nome completo (beneficiário)
                        </span>
                        <input
                          type="text"
                          placeholder="Ex.: Sofia Almeida"
                          value={novoBenNome}
                          onChange={(e) => setNovoBenNome(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 text-sm text-ink"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-muted">CPF</span>
                        <input
                          type="text"
                          placeholder="000.000.000-00"
                          value={novoBenCpf}
                          onChange={(e) => setNovoBenCpf(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 font-mono text-sm text-ink"
                        />
                      </label>
                      <label className="block">
                        <span className="text-xs font-medium text-muted">
                          E-mail (opcional)
                        </span>
                        <input
                          type="email"
                          placeholder="nome@exemplo.demo"
                          value={novoBenEmail}
                          onChange={(e) => setNovoBenEmail(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 text-sm text-ink"
                        />
                      </label>
                    </div>

                    {novoBenDuplicado && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-pink bg-pink-soft px-3.5 py-2.5 text-xs text-ink">
                        <span>
                          Este CPF já está cadastrado para{' '}
                          <strong>{novoBenDuplicado.nome}</strong>. Reutilize o cadastro para
                          evitar duplicidade.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setModoBeneficiario('existente');
                            setBeneficiarioId(novoBenDuplicado.id);
                            setParcelaSelecionadaId('');
                            setPlanoSelecionadoId(undefined);
                            setNovoBenNome('');
                            setNovoBenCpf('');
                          }}
                          className="rounded-full bg-ink px-3 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Reutilizar cadastro existente
                        </button>
                      </div>
                    )}

                    {!novoBenDuplicado &&
                      novoBenCpfCheck &&
                      !novoBenCpfCheck.valid && (
                        <p className="text-xs font-medium text-ink">
                          {novoBenCpfCheck.error}
                        </p>
                      )}
                  </div>
                )}
              </div>

              {/* Binary question: Pagador */}
              <div className="border-t border-hairline pt-6">
                <p className="font-display text-base font-bold text-ink">
                  O próprio paciente realizou o pagamento?
                </p>
                <p className="mt-1 text-xs text-muted">
                  Se o pagador for um responsável financeiro ou familiar, informe separadamente sem
                  duplicar cadastros.
                </p>

                <div className="mt-3.5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPagadorIgual(true)}
                    className={`rounded-full px-5 py-2.5 text-xs font-semibold cursor-pointer ${
                      pagadorIgual
                        ? 'bg-lime text-ink'
                        : 'border border-hairline bg-canvas text-ink'
                    }`}
                  >
                    Sim, o próprio paciente pagou
                  </button>
                  <button
                    type="button"
                    onClick={() => setPagadorIgual(false)}
                    className={`rounded-full px-5 py-2.5 text-xs font-semibold cursor-pointer ${
                      !pagadorIgual
                        ? 'bg-ink text-white'
                        : 'border border-hairline bg-canvas text-ink'
                    }`}
                  >
                    Não, outra pessoa pagou
                  </button>
                </div>

                {!pagadorIgual && (
                  <div className="mt-5 rounded-2xl border border-hairline bg-canvas p-4 space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setModoPagador('existente')}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          modoPagador === 'existente'
                            ? 'bg-ink text-white'
                            : 'border border-hairline bg-surface text-ink'
                        }`}
                      >
                        Selecionar pagador cadastrado
                      </button>
                      <button
                        type="button"
                        onClick={() => setModoPagador('novo')}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          modoPagador === 'novo'
                            ? 'bg-ink text-white'
                            : 'border border-hairline bg-surface text-ink'
                        }`}
                      >
                        Cadastrar novo pagador (PF)
                      </button>
                    </div>

                    {modoPagador === 'existente' ? (
                      <select
                        value={pagadorId}
                        onChange={(e) => setPagadorId(e.target.value)}
                        className="w-full rounded-xl border border-hairline bg-surface px-3.5 py-2.5 text-sm text-ink"
                      >
                        {pacientesCadastrados.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nome} — CPF {p.cpf}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <input
                            type="text"
                            placeholder="Nome do pagador"
                            value={novoPagNome}
                            onChange={(e) => setNovoPagNome(e.target.value)}
                            className="rounded-xl border border-hairline bg-surface px-3.5 py-2.5 text-sm text-ink"
                          />
                          <input
                            type="text"
                            placeholder="CPF do pagador"
                            value={novoPagCpf}
                            onChange={(e) => setNovoPagCpf(e.target.value)}
                            className="rounded-xl border border-hairline bg-surface px-3.5 py-2.5 font-mono text-sm text-ink"
                          />
                        </div>

                        {novoPagDuplicado && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-pink bg-pink-soft px-3.5 py-2.5 text-xs text-ink">
                            <span>
                              Este CPF já está cadastrado para{' '}
                              <strong>{novoPagDuplicado.nome}</strong>. Reutilize o cadastro para
                              evitar duplicidade.
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setModoPagador('existente');
                                setPagadorId(novoPagDuplicado.id);
                                setNovoPagNome('');
                                setNovoPagCpf('');
                              }}
                              className="rounded-full bg-ink px-3 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              Reutilizar pagador existente
                            </button>
                          </div>
                        )}

                        {novoPagIgualNovoBen && (
                          <p className="text-xs font-medium text-ink">
                            O CPF informado para o pagador é igual ao do novo beneficiário. Se for a
                            mesma pessoa, selecione &ldquo;Sim, o próprio paciente pagou&rdquo;.
                          </p>
                        )}

                        {!novoPagDuplicado &&
                          !novoPagIgualNovoBen &&
                          novoPagCpfCheck &&
                          !novoPagCpfCheck.valid && (
                            <p className="text-xs font-medium text-ink">
                              {novoPagCpfCheck.error}
                            </p>
                          )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">
                  2. Serviço prestado e vínculo com cobrança
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Use apenas descrição administrativa — nunca registre diagnóstico, CID ou dados
                  clínicos no recibo.
                </p>
              </div>

              {/* Open installments if any */}
              {parcelasAbertasBeneficiario.length > 0 && (
                <div className="rounded-2xl border border-hairline bg-lavender-soft p-4">
                  <p className="text-xs font-bold text-ink">
                    Parcelas em aberto encontradas para este beneficiário
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Você pode vincular este pagamento a uma parcela existente (conservando o saldo)
                    ou registrar um atendimento avulso.
                  </p>
                  <div className="mt-3 space-y-2">
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-hairline bg-surface px-3.5 py-2.5 text-xs">
                      <input
                        type="radio"
                        name="parcelaLink"
                        checked={parcelaSelecionadaId === ''}
                        onChange={() => {
                          setParcelaSelecionadaId('');
                          setPlanoSelecionadoId(undefined);
                        }}
                        className="accent-ink"
                      />
                      <span className="font-semibold text-ink">
                        Atendimento avulso (nova cobrança)
                      </span>
                    </label>
                    {parcelasAbertasBeneficiario.map(({ parcela, cobranca, saldo }) => (
                      <label
                        key={parcela.id}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-hairline bg-surface px-3.5 py-2.5 text-xs"
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="parcelaLink"
                            checked={parcelaSelecionadaId === parcela.id}
                            onChange={() => {
                              setParcelaSelecionadaId(parcela.id);
                              setPlanoSelecionadoId(cobranca.planoId);
                              setDescricaoServico(cobranca.descricao);
                              setValorBrutoStr(String(saldo.saldoRestante));
                            }}
                            className="accent-ink"
                          />
                          <span>
                            <strong className="text-ink">{cobranca.descricao}</strong>
                            <span className="block text-muted">
                              Parcela {parcela.numero}/{parcela.totalParcelas} · Vencimento{' '}
                              {formatDateBR(parcela.vencimento)}
                            </span>
                          </span>
                        </span>
                        <span className="font-mono font-bold text-ink tabular-nums">
                          Saldo {formatBRL(saldo.saldoRestante)}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick service suggestions */}
              <div>
                <p className="text-xs font-medium text-muted">Sugestões administrativas:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {state.servicos.map((srv) => (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => {
                        setDescricaoServico(srv.descricaoAdministrativa);
                        if (!parcelaSelecionadaId) {
                          setValorBrutoStr(String(srv.valorPadrao));
                        }
                        if (srv.duracaoMinutos) {
                          setDuracaoMinutos(String(srv.duracaoMinutos));
                        }
                      }}
                      className="rounded-full border border-hairline bg-canvas px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-hairline/50 cursor-pointer"
                    >
                      {srv.titulo} ({formatBRL(srv.valorPadrao)})
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="text-xs font-medium text-muted">
                    Descrição administrativa do serviço
                  </span>
                  <input
                    type="text"
                    value={descricaoServico}
                    onChange={(e) => setDescricaoServico(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-muted">
                    Data da prestação do serviço
                  </span>
                  <input
                    type="date"
                    value={dataPrestacao}
                    onChange={(e) => setDataPrestacao(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-hairline bg-canvas px-4 py-2.5 font-mono text-sm text-ink"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-muted">
                    Duração em minutos (opcional · uso contábil)
                  </span>
                  <input
                    type="number"
                    min="10"
                    max="240"
                    value={duracaoMinutos}
                    onChange={(e) => setDuracaoMinutos(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-hairline bg-canvas px-4 py-2.5 font-mono text-sm text-ink"
                  />
                </label>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">
                  3. Dados do pagamento e nível de confirmação
                </h2>
                <p className="mt-1 text-xs text-muted">
                  A data do pagamento e o valor bruto são distintos da data de prestação do serviço.
                </p>
              </div>

              {/* Payment confirmation gate (Cenário 5) */}
              <div className="rounded-2xl border border-hairline bg-canvas p-4">
                <p className="text-xs font-bold text-ink">
                  O pagamento já foi efetivamente recebido?
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPagamentoJaConfirmado(true)}
                    className={`rounded-full px-4 py-2 text-xs font-semibold cursor-pointer ${
                      pagamentoJaConfirmado
                        ? 'bg-lime text-ink'
                        : 'border border-hairline bg-surface text-ink'
                    }`}
                  >
                    Sim, pagamento recebido
                  </button>
                  <button
                    type="button"
                    onClick={() => setPagamentoJaConfirmado(false)}
                    className={`rounded-full px-4 py-2 text-xs font-semibold cursor-pointer ${
                      !pagamentoJaConfirmado
                        ? 'bg-ink text-white'
                        : 'border border-hairline bg-surface text-ink'
                    }`}
                  >
                    Ainda não foi pago (testar bloqueio)
                  </button>
                </div>

                {!pagamentoJaConfirmado && (
                  <div className="mt-4 flex items-start gap-3 rounded-2xl border border-pink bg-pink-soft p-4 text-xs text-ink">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-ink" />
                    <div>
                      <p className="font-bold">
                        {state.emissor.elegivelReceitaSaude
                          ? 'Preparo de recibo bloqueado enquanto não houver pagamento confirmado'
                          : 'Pagamento pendente de confirmação'}
                      </p>
                      <p className="mt-1 leading-relaxed text-muted">
                        Para profissionais pessoa física sob a regra do Receita Saúde / Carnê-Leão,
                        o recibo refere-se ao efetivo recebimento (regime de caixa). Sessões
                        realizadas ou parcelas vencidas sem pagamento não geram recibo.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {pagamentoJaConfirmado && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-medium text-muted">
                        Data do pagamento (regime de caixa)
                      </span>
                      <input
                        type="date"
                        value={dataPagamento}
                        onChange={(e) => setDataPagamento(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-hairline bg-canvas px-4 py-2.5 font-mono text-sm text-ink"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-muted">
                        Valor bruto recebido (R$)
                        {parcelaSelecionadaInfo
                          ? ` · Saldo da parcela: ${formatBRL(parcelaSelecionadaInfo.saldo.saldoRestante)}`
                          : ''}
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={
                          parcelaSelecionadaInfo
                            ? parcelaSelecionadaInfo.saldo.saldoRestante
                            : undefined
                        }
                        value={valorBrutoStr}
                        onChange={(e) => {
                          setValorBrutoStr(e.target.value);
                          setSubmitError(null);
                        }}
                        className="mt-1.5 w-full rounded-xl border border-hairline bg-canvas px-4 py-2.5 font-mono text-sm font-bold text-ink tabular-nums"
                      />
                      {valorExcedeParcela && parcelaSelecionadaInfo && (
                        <span className="mt-1.5 block text-xs font-medium text-ink">
                          O valor informado excede o saldo restante da parcela (
                          {formatBRL(parcelaSelecionadaInfo.saldo.saldoRestante)}).
                        </span>
                      )}
                    </label>
                  </div>

                  {/* Payment method */}
                  <div>
                    <p className="text-xs font-medium text-muted">Meio de pagamento</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(
                        [
                          'pix',
                          'cartao_credito',
                          'cartao_debito',
                          'transferencia',
                          'dinheiro',
                        ] as MeioPagamento[]
                      ).map((meio) => (
                        <button
                          key={meio}
                          type="button"
                          onClick={() => handleChangeMeio(meio)}
                          className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                            meioPagamento === meio
                              ? 'bg-ink text-white'
                              : 'border border-hairline bg-canvas text-ink hover:bg-hairline/40'
                          }`}
                        >
                          {getMeioLabel(meio)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Adaptive Card Block — ONLY shown for credit/debit */}
                  {isCartao && (
                    <div className="rounded-2xl border border-hairline bg-sky-soft p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-ink">
                          <CreditCard className="h-4 w-4" />
                          Detalhes de cartão (para conciliação contábil)
                        </div>
                        <span className="text-[11px] font-medium text-muted">
                          Nunca solicitamos número do cartão nem CVV
                        </span>
                      </div>

                      <div className="grid gap-3.5 sm:grid-cols-3">
                        <label className="block">
                          <span className="text-xs font-medium text-muted">
                            Adquirente / tabela
                          </span>
                          <select
                            value={adquirenteId}
                            onChange={(e) => setAdquirenteId(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-hairline bg-surface px-3 py-2 text-xs font-medium text-ink"
                          >
                            {state.adquirentes.length === 0 ? (
                              <option value="">Nenhuma adquirente configurada</option>
                            ) : (
                              state.adquirentes.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.nome}
                                </option>
                              ))
                            )}
                          </select>
                        </label>

                        <label className="block">
                          <span className="text-xs font-medium text-muted">Bandeira</span>
                          <select
                            value={bandeira}
                            onChange={(e) => setBandeira(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-hairline bg-surface px-3 py-2 text-xs font-medium text-ink"
                          >
                            <option value="Visa">Visa</option>
                            <option value="Mastercard">Mastercard</option>
                            <option value="Elo">Elo</option>
                            <option value="Amex">Amex</option>
                          </select>
                        </label>

                        {meioPagamento === 'cartao_credito' && (
                          <label className="block">
                            <span className="text-xs font-medium text-muted">
                              Parcelas no cartão
                            </span>
                            <select
                              value={parcelasCartao}
                              onChange={(e) => setParcelasCartao(Number(e.target.value))}
                              className="mt-1 w-full rounded-xl border border-hairline bg-surface px-3 py-2 font-mono text-xs font-medium text-ink"
                            >
                              {[1, 2, 3, 4, 6].map((n) => (
                                <option key={n} value={n}>
                                  {n}x
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>

                      {meioPagamento === 'cartao_credito' && (
                        <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-ink">
                          <input
                            type="checkbox"
                            checked={antecipado}
                            onChange={(e) => setAntecipado(e.target.checked)}
                            className="h-4 w-4 accent-ink"
                          />
                          Solicitar estimativa de antecipação de recebíveis (tabela da adquirente)
                        </label>
                      )}

                      {taxaEstimadaInfo && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-xs">
                          <span className="text-muted">
                            Estimativa via tabela {adquirenteAtual?.nome} ({taxaEstimadaInfo.pct}%
                            {antecipado ? ` + ${adquirenteAtual?.taxaAntecipacaoMensalPct}% antec.` : ''}
                            ):{' '}
                            <strong className="font-mono text-ink tabular-nums">
                              −{formatBRL(taxaEstimadaInfo.valorTaxa + taxaEstimadaInfo.valorAntec)}
                            </strong>
                          </span>
                          <span className="font-mono font-bold text-ink tabular-nums">
                            Líquido previsto: {formatBRL(taxaEstimadaInfo.liquidoEstimado)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Confirmation strength + reference */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-medium text-muted">
                        Grau de comprovação do pagamento
                      </span>
                      <select
                        value={nivelConfirmacao}
                        onChange={(e) =>
                          setNivelConfirmacao(
                            e.target.value as Exclude<
                              EstadoConfirmacaoPagamento,
                              'nao_confirmado'
                            >
                          )
                        }
                        className="mt-1.5 w-full rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 text-xs font-medium text-ink"
                      >
                        <option value="declarado_profissional">
                          Declarado pelo profissional (ex.: dinheiro em espécie)
                        </option>
                        <option value="confirmado_por_evidencia">
                          Confirmado por evidência (ex.: comprovante Pix/TED)
                        </option>
                        <option value="transacao_capturada">
                          Capturado eletronicamente (ex.: NSU maquininha)
                        </option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-muted">
                        Referência / ID / NSU (opcional)
                      </span>
                      <input
                        type="text"
                        placeholder={
                          meioPagamento === 'dinheiro'
                            ? 'Ex.: Recebido no consultório'
                            : 'Ex.: E2E-PIX-2026... ou NSU-8842'
                        }
                        value={evidenciaRef}
                        onChange={(e) => setEvidenciaRef(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 font-mono text-xs text-ink"
                      />
                    </label>
                  </div>
                </>
              )}
            </div>
          )}

          {/* STEP 4 */}
          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">
                  4. Conferência final antes de preparar o recibo auxiliar
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Verifique se beneficiário, pagador, datas e valor bruto estão corretos.
                </p>
              </div>

              <div className="divide-y divide-hairline rounded-2xl border border-hairline bg-canvas p-5 text-sm">
                <div className="flex flex-wrap justify-between gap-2 pb-3.5">
                  <span className="text-xs text-muted">Beneficiário</span>
                  <span className="font-semibold text-ink">
                    {selectedBeneficiarioObj?.nome} ·{' '}
                    <span className="font-mono text-xs text-muted">
                      {selectedBeneficiarioObj?.cpf}
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 py-3.5">
                  <span className="text-xs text-muted">Pagador</span>
                  <span className="font-semibold text-ink">
                    {selectedPagadorObj?.nome}{' '}
                    {pagadorIgual && (
                      <span className="text-xs font-normal text-muted">(o próprio)</span>
                    )}{' '}
                    ·{' '}
                    <span className="font-mono text-xs text-muted">
                      {selectedPagadorObj?.cpf}
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 py-3.5">
                  <span className="text-xs text-muted">Serviço administrativo</span>
                  <span className="font-semibold text-ink">{descricaoServico}</span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 py-3.5">
                  <span className="text-xs text-muted">Prestação · Pagamento</span>
                  <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                    {formatDateBR(dataPrestacao)} · {formatDateBR(dataPagamento)}
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 py-3.5">
                  <span className="text-xs text-muted">Meio e comprovação</span>
                  <span className="font-semibold text-ink">
                    {getMeioLabel(meioPagamento)} ·{' '}
                    <span className="text-xs font-normal text-muted">
                      {getConfirmacaoLabel(nivelConfirmacao)}
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-2 pt-3.5">
                  <span className="text-xs font-semibold text-ink">Valor bruto recebido</span>
                  <span className="font-mono text-xl font-bold text-ink tabular-nums">
                    {formatBRL(valorBrutoNum)}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-2xl bg-peach-soft px-4 py-3 text-xs text-ink">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Este fluxo gera um <strong>recibo auxiliar preparatório</strong> vinculado ao
                  pagamento e já atualiza os indicadores financeiros, a prévia fiscal e o pacote
                  contábil. Não realiza emissão oficial na Receita Federal.
                </span>
              </div>

              {submitError && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-pink bg-pink-soft px-4 py-3 text-xs text-ink">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}
            </div>
          )}

          {/* Wizard Footer Actions */}
          <div className="mt-8 flex items-center justify-between gap-3 border-t border-hairline pt-5">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-4 py-2.5 text-xs font-semibold text-ink hover:bg-canvas cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar
              </button>
            ) : (
              <span className="text-xs text-muted">Etapa {step} de 4</span>
            )}

            {step < 4 ? (
              <button
                type="button"
                disabled={
                  (step === 1 && !step1Valid) ||
                  (step === 2 && !step2Valid) ||
                  (step === 3 && (!step3Valid || bloqueioNaoPago))
                }
                onClick={() => setStep((s) => s + 1)}
                className="inline-flex items-center gap-1.5 rounded-full bg-ink px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Continuar
                <ArrowRight className="h-3.5 w-3.5 text-lime" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConfirmarPreparo}
                className="inline-flex items-center gap-2 rounded-full bg-lime px-6 py-2.5 text-xs font-bold text-ink transition-colors hover:bg-lime-hover cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                Preparar recibo auxiliar
              </button>
            )}
          </div>
        </div>

        {/* Right Live Summary Sidebar */}
        <aside className="rounded-3xl border border-hairline bg-surface p-6 lg:col-span-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Resumo vivo do registro
          </p>
          <p className="mt-1 font-display text-base font-bold text-ink">
            {selectedBeneficiarioObj?.nome || 'Selecione o beneficiário'}
          </p>

          <dl className="mt-5 space-y-3.5 text-xs">
            <div className="flex justify-between gap-2 border-b border-hairline pb-3">
              <dt className="text-muted">Pagador</dt>
              <dd className="text-right font-semibold text-ink">
                {pagadorIgual
                  ? 'Próprio beneficiário'
                  : selectedPagadorObj?.nome || '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-hairline pb-3">
              <dt className="text-muted">Emissor (PF)</dt>
              <dd className="text-right font-semibold text-ink">
                {state.executante.conselho} {state.executante.numeroRegistro}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-hairline pb-3">
              <dt className="text-muted">Prestação</dt>
              <dd className="font-mono text-right text-ink tabular-nums">
                {formatDateBR(dataPrestacao)}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-hairline pb-3">
              <dt className="text-muted">Pagamento</dt>
              <dd className="font-mono text-right text-ink tabular-nums">
                {pagamentoJaConfirmado ? formatDateBR(dataPagamento) : 'Não pago'}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-hairline pb-3">
              <dt className="text-muted">Meio</dt>
              <dd className="text-right font-semibold text-ink">
                {getMeioLabel(meioPagamento)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2 pt-1">
              <dt className="font-semibold text-ink">Valor bruto</dt>
              <dd className="font-mono text-lg font-bold text-ink tabular-nums">
                {formatBRL(valorBrutoNum)}
              </dd>
            </div>
          </dl>

          <div className="mt-6 rounded-2xl bg-canvas p-4 text-[11px] leading-relaxed text-muted">
            <strong className="text-ink">Regra de liquidação:</strong>{' '}
            {meioPagamento === 'dinheiro'
              ? 'Dinheiro em espécie não exige liquidação bancária (estado não aplicável).'
              : meioPagamento === 'pix' || meioPagamento === 'transferencia'
                ? 'Pix e transferência entram como liquidação confirmada na mesma data.'
                : 'Cartão entra como recebível futuro programado até a liquidação pela adquirente.'}
          </div>
        </aside>
      </div>
    </div>
  );
}
