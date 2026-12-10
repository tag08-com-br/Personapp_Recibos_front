import React, { useState } from 'react';
import { Building2, Check, Info, UserRound, X } from 'lucide-react';
import { useDemo } from '../domain/store';

interface ProfileModalProps {
  onClose: () => void;
}

const SPECIALTY_PRESETS = [
  {
    label: 'Psicologia (CRP)',
    tipoProfissional: 'Psicóloga',
    conselho: 'CRP',
    numeroRegistro: '00/000000-DEMO',
    ufRegistro: 'SP',
    especialidade: 'Psicologia Clínica',
    codigoOcupacaoConfiguravel: '2515-10 (configurável)',
  },
  {
    label: 'Fisioterapia (CREFITO)',
    tipoProfissional: 'Fisioterapeuta',
    conselho: 'CREFITO',
    numeroRegistro: '000000-F-DEMO',
    ufRegistro: 'SP',
    especialidade: 'Fisioterapia Ortopédica',
    codigoOcupacaoConfiguravel: '2236-05 (configurável)',
  },
  {
    label: 'Medicina (CRM)',
    tipoProfissional: 'Médica',
    conselho: 'CRM',
    numeroRegistro: '000000-DEMO',
    ufRegistro: 'SP',
    especialidade: 'Clínica Médica',
    codigoOcupacaoConfiguravel: '2251-25 (configurável)',
  },
  {
    label: 'Odontologia (CRO)',
    tipoProfissional: 'Cirurgiã-Dentista',
    conselho: 'CRO',
    numeroRegistro: '000000-DEMO',
    ufRegistro: 'SP',
    especialidade: 'Odontologia Clínica',
    codigoOcupacaoConfiguravel: '2232-08 (configurável)',
  },
  {
    label: 'Fonoaudiologia (CRFa)',
    tipoProfissional: 'Fonoaudióloga',
    conselho: 'CRFa',
    numeroRegistro: '2-00000-DEMO',
    ufRegistro: 'SP',
    especialidade: 'Fonoaudiologia Clínica',
    codigoOcupacaoConfiguravel: '2238-10 (configurável)',
  },
];

export function ProfileModal({ onClose }: ProfileModalProps) {
  const { state, updatePerfilDemo } = useDemo();
  const profPessoa = state.pessoas.find((p) => p.id === state.executante.pessoaId);

  const [nome, setNome] = useState(profPessoa?.nome ?? '');
  const [tipoProfissional, setTipoProfissional] = useState(
    state.executante.tipoProfissional
  );
  const [conselho, setConselho] = useState(state.executante.conselho);
  const [numeroRegistro, setNumeroRegistro] = useState(
    state.executante.numeroRegistro
  );
  const [ufRegistro, setUfRegistro] = useState(state.executante.ufRegistro);
  const [especialidade, setEspecialidade] = useState(
    state.executante.especialidade
  );
  const [codigoOcupacao, setCodigoOcupacao] = useState(
    state.executante.codigoOcupacaoConfiguravel
  );
  const [cnpjCadastral, setCnpjCadastral] = useState(
    profPessoa?.cnpjCadastral ?? ''
  );
  const [elegivelReceitaSaude, setElegivelReceitaSaude] = useState(
    state.emissor.elegivelReceitaSaude
  );

  const applyPreset = (preset: (typeof SPECIALTY_PRESETS)[number]) => {
    setTipoProfissional(preset.tipoProfissional);
    setConselho(preset.conselho);
    setNumeroRegistro(preset.numeroRegistro);
    setUfRegistro(preset.ufRegistro);
    setEspecialidade(preset.especialidade);
    setCodigoOcupacao(preset.codigoOcupacaoConfiguravel);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updatePerfilDemo({
      nome: nome.trim() || profPessoa?.nome,
      tipoProfissional: tipoProfissional.trim(),
      conselho: conselho.trim(),
      numeroRegistro: numeroRegistro.trim(),
      ufRegistro: ufRegistro.trim().toUpperCase(),
      especialidade: especialidade.trim(),
      codigoOcupacaoConfiguravel: codigoOcupacao.trim(),
      cnpjCadastral: cnpjCadastral.trim(),
      elegivelReceitaSaude,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Perfil profissional demonstrativo"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-hairline bg-surface p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Configuração multiespecialidade (Demo)
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink">
              Profissional Executante e Prestador Emissor
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-hairline bg-canvas text-ink hover:bg-hairline/50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Presets */}
        <div className="mt-5">
          <p className="text-xs font-semibold text-muted">
            Trocar especialidade demonstrativa rapidamente:
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {SPECIALTY_PRESETS.map((preset) => {
              const active = conselho === preset.conselho;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-ink text-white'
                      : 'border border-hairline bg-canvas text-ink hover:bg-hairline/50'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-6 space-y-5">
          {/* Profissional Executante */}
          <div className="rounded-2xl border border-hairline bg-canvas p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
              <UserRound className="h-4 w-4 text-ink" />
              Profissional Executante (quem realiza o atendimento)
            </div>
            <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-muted">Nome fictício</span>
                <input
                  type="text"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-surface px-3.5 py-2 text-sm text-ink"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-muted">Conselho profissional</span>
                <input
                  type="text"
                  value={conselho}
                  onChange={(e) => setConselho(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-surface px-3.5 py-2 text-sm text-ink"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-muted">Número de registro</span>
                <input
                  type="text"
                  value={numeroRegistro}
                  onChange={(e) => setNumeroRegistro(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-surface px-3.5 py-2 font-mono text-sm text-ink"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-muted">Especialidade</span>
                <input
                  type="text"
                  value={especialidade}
                  onChange={(e) => setEspecialidade(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-surface px-3.5 py-2 text-sm text-ink"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-muted">
                  Código de ocupação (configurável)
                </span>
                <input
                  type="text"
                  value={codigoOcupacao}
                  onChange={(e) => setCodigoOcupacao(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-surface px-3.5 py-2 font-mono text-sm text-ink"
                />
              </label>
            </div>
          </div>

          {/* Prestador Emissor (PF with optional CNPJ cadastral) */}
          <div className="rounded-2xl border border-hairline bg-canvas p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
                <Building2 className="h-4 w-4 text-ink" />
                Prestador Emissor (Natureza Jurídica: PF)
              </div>
              <span className="font-mono text-xs text-muted tabular-nums">
                CPF: {profPessoa?.cpf}
              </span>
            </div>

            <div className="mt-4 space-y-3.5">
              <label className="block">
                <span className="text-xs font-medium text-muted">
                  CNPJ cadastral vinculado à PF (opcional — não transforma PF em PJ)
                </span>
                <input
                  type="text"
                  placeholder="Ex.: 00.000.000/0001-00 (ou formato alfanumérico futuro)"
                  value={cnpjCadastral}
                  onChange={(e) => setCnpjCadastral(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-surface px-3.5 py-2 font-mono text-sm text-ink"
                />
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-hairline bg-surface p-3.5">
                <input
                  type="checkbox"
                  checked={elegivelReceitaSaude}
                  onChange={(e) => setElegivelReceitaSaude(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-ink"
                />
                <span className="text-xs leading-relaxed text-ink">
                  <strong>Perfil elegível à trilha demonstrativa Receita Saúde / Carnê-Leão</strong>
                  <span className="mt-0.5 block text-muted">
                    Desmarque para simular um perfil fora dessa trilha e observar como o fechamento
                    fiscal e o fluxo guiado se adaptam sem exibir alertas indevidos.
                  </span>
                </span>
              </label>

              <div className="flex items-start gap-2.5 rounded-xl bg-lavender-soft p-3 text-xs text-ink">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
                <p className="leading-relaxed text-muted">
                  <strong className="text-ink">Arquitetura para clínicas PJ:</strong> no modelo de
                  dados, <span className="font-mono text-ink">PrestadorEmissor</span> valida
                  exclusividade (PF usa <span className="font-mono text-ink">pessoaId</span>; PJ
                  usará <span className="font-mono text-ink">entidadeJuridicaId</span>). Nesta
                  primeira demonstração, apenas a atuação autônoma PF está instanciada.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-hairline pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-hairline bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-canvas cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-full bg-ink px-5 py-2 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
            >
              <Check className="h-4 w-4 text-lime" />
              Salvar alterações do perfil demo
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
