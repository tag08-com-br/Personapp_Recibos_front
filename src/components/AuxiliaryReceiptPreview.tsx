import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Printer,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useDemo } from '../domain/store';
import {
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  getConfirmacaoLabel,
  getConfirmacaoPagamento,
  getMeioLabel,
} from '../domain/engines';
import type { Documento } from '../domain/types';

interface AuxiliaryReceiptPreviewProps {
  documento: Documento;
  onClose?: () => void;
  embedded?: boolean;
}

export function AuxiliaryReceiptPreview({
  documento,
  onClose,
  embedded = false,
}: AuxiliaryReceiptPreviewProps) {
  const { state, marcarDocumentoRevisado } = useDemo();

  const emissorPessoa = state.pessoas.find((p) => p.id === state.emissor.pessoaId);
  const executantePessoa = state.pessoas.find(
    (p) => p.id === state.executante.pessoaId
  );
  const beneficiario = state.pessoas.find(
    (p) => p.id === documento.beneficiarioPessoaId
  );
  const pagador = state.pessoas.find((p) => p.id === documento.pagadorPessoaId);
  const pagadorDiferente =
    documento.pagadorPessoaId !== documento.beneficiarioPessoaId;
  const conf = getConfirmacaoPagamento(state, documento.pagamentoId);

  const sheet = (
    <div className="print-only-sheet rounded-3xl border border-hairline bg-surface p-6 sm:p-8">
      {/* Mandatory non-official banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-peach bg-peach-soft px-4 py-3.5">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-ink" />
        <div className="text-xs leading-relaxed text-ink">
          <p className="font-display font-bold uppercase tracking-wide">
            Documento auxiliar preparatório — não substitui recibo oficial do Receita Saúde ou NFS-e
          </p>
          <p className="mt-0.5 text-muted">
            Uso administrativo para conferência e organização de dados. A emissão oficial de recibos
            dedutíveis por pessoa física deve ser feita no ambiente oficial da Receita Federal.
          </p>
        </div>
      </div>

      {/* Header */}
      <div className="mt-6 flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Personapp Recibos de Saúde · Prévia demonstrativa
          </p>
          <h3 className="mt-1 font-display text-xl font-bold text-ink">
            Recibo Auxiliar de Prestação de Serviço de Saúde
          </h3>
          <p className="mt-1 text-xs text-muted">
            Emitido para conferência em {formatDateTimeBR(documento.criadoEm)} · Vínculo:{' '}
            <span className="font-mono text-ink">{documento.vinculoAtuacaoId}</span>
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="font-mono text-sm font-bold text-ink tabular-nums">
            {documento.numeroAuxiliar}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-ink sm:justify-end">
            <span
              className={`h-2 w-2 rounded-full ${
                documento.estadoDocumento === 'auxiliar_revisado'
                  ? 'bg-lime'
                  : 'bg-lavender'
              }`}
            />
            {documento.estadoDocumento === 'auxiliar_revisado'
              ? 'Auxiliar revisado pelo profissional'
              : 'Auxiliar preparado (aguardando revisão)'}
          </p>
        </div>
      </div>

      {/* Revision Alert if Refund/Chargeback occurred */}
      {documento.alertaRevisao && (
        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-pink bg-pink-soft px-4 py-3 text-xs text-ink">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
          <div>
            <p className="font-semibold">Atenção: evento financeiro posterior registrado</p>
            <p className="mt-0.5 text-muted">{documento.alertaRevisao}</p>
          </div>
        </div>
      )}

      {/* Emissor & Executante (explicitly separated) */}
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <div className="rounded-2xl border border-hairline bg-canvas p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Prestador Emissor (Natureza Jurídica: {state.emissor.naturezaJuridica})
          </p>
          <p className="mt-1.5 text-sm font-bold text-ink">
            {emissorPessoa?.nome ?? '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-muted tabular-nums">
            CPF: {emissorPessoa?.cpf ?? '—'}
          </p>
          {emissorPessoa?.cnpjCadastral && (
            <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">
              CNPJ cadastral PF: {emissorPessoa.cnpjCadastral}
            </p>
          )}
          <p className="mt-1 text-xs text-muted">
            {state.emissor.municipio}/{state.emissor.uf} ·{' '}
            {state.emissor.inscricaoMunicipal ?? 'Sem inscrição municipal informada'}
          </p>
        </div>

        <div className="rounded-2xl border border-hairline bg-canvas p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Profissional Executante
          </p>
          <p className="mt-1.5 text-sm font-bold text-ink">
            {executantePessoa?.nome ?? '—'}
          </p>
          <p className="mt-1 text-xs text-muted">
            {state.executante.tipoProfissional} · {state.executante.especialidade}
          </p>
          <p className="mt-0.5 font-mono text-xs text-ink tabular-nums">
            {state.executante.conselho} {state.executante.numeroRegistro} (
            {state.executante.ufRegistro})
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Cód. ocupação (configurável):{' '}
            <span className="font-mono text-ink">
              {state.executante.codigoOcupacaoConfiguravel}
            </span>
          </p>
        </div>
      </div>

      {/* Beneficiário & Pagador */}
      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <div className="rounded-2xl border border-hairline bg-surface p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Beneficiário (quem recebeu o atendimento)
          </p>
          <p className="mt-1.5 text-sm font-bold text-ink">
            {beneficiario?.nome ?? '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-muted tabular-nums">
            CPF: {beneficiario?.cpf ?? '—'}
          </p>
        </div>

        <div className="rounded-2xl border border-hairline bg-surface p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Pagador (quem efetuou o pagamento)
          </p>
          <p className="mt-1.5 text-sm font-bold text-ink">
            {pagador?.nome ?? '—'}
            {!pagadorDiferente && (
              <span className="ml-2 text-xs font-normal text-muted">
                (próprio beneficiário)
              </span>
            )}
          </p>
          <p className="mt-1 font-mono text-xs text-muted tabular-nums">
            CPF: {pagador?.cpf ?? '—'}
          </p>
        </div>
      </div>

      {/* Service & Payment Summary */}
      <div className="mt-5 rounded-2xl border border-hairline bg-canvas p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Descrição administrativa do serviço (sem conteúdo clínico)
            </p>
            <p className="mt-1 text-sm font-semibold text-ink">
              {documento.descricaoServico}
            </p>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-muted">
              <span>
                Data da prestação:{' '}
                <strong className="text-ink">
                  {formatDateBR(documento.dataPrestacao)}
                </strong>
              </span>
              <span>
                Data do pagamento:{' '}
                <strong className="text-ink">
                  {formatDateBR(documento.dataPagamento)}
                </strong>
              </span>
              <span>
                Meio:{' '}
                <strong className="text-ink">
                  {getMeioLabel(documento.meioPagamento)}
                </strong>
              </span>
              <span>
                Confirmação:{' '}
                <strong className="text-ink">
                  {getConfirmacaoLabel(conf.estado)}
                </strong>
              </span>
            </div>
          </div>

          <div className="shrink-0 sm:text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Valor bruto recebido
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">
              {formatBRL(documento.valorBruto)}
            </p>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="no-print mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-5">
        <div className="flex flex-wrap items-center gap-2.5">
          {documento.estadoDocumento !== 'auxiliar_revisado' && (
            <button
              type="button"
              onClick={() => marcarDocumentoRevisado(documento.id)}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-lime px-4 py-2 text-xs font-bold text-ink transition-colors hover:bg-lime-hover cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              Marcar como revisado
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-ink/90 cursor-pointer"
          >
            <Printer className="h-4 w-4 text-lime" />
            Imprimir / Salvar PDF
          </button>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-canvas cursor-pointer"
          >
            Fechar prévia
          </button>
        )}
      </div>
    </div>
  );

  if (embedded) return sheet;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Prévia de recibo auxiliar"
    >
      <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="no-print absolute right-4 top-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-hairline bg-surface text-ink hover:bg-canvas cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        {sheet}
      </div>
    </div>
  );
}
