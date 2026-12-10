import React, { useState } from 'react';
import {
  ArrowRight,
  CalendarRange,
  Check,
  FileSpreadsheet,
  FileText,
  Landmark,
  Link2,
  Menu,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type { WorkspaceTab } from './WorkspaceShell';

interface PublicPageProps {
  onOpenWorkspace: (tab?: WorkspaceTab) => void;
  onOpenMobilePatientDemo: () => void;
}

const DOCUMENT_TAXONOMY = [
  {
    nome: 'Recibo auxiliar preparatório',
    origem: 'Gerado no Personapp',
    nota: 'Organiza e confere os dados administrativos. Nunca substitui recibo oficial do Receita Saúde ou NFS-e.',
    dot: 'bg-lavender',
  },
  {
    nome: 'Recibo oficial do Receita Saúde',
    origem: 'Ambiente oficial da Receita Federal',
    nota: 'Emitido exclusivamente no aplicativo/ambiente da RFB após pagamento confirmado.',
    dot: 'bg-ink',
  },
  {
    nome: 'NFS-e (Nota Fiscal de Serviços Eletrônica)',
    origem: 'Padrão Nacional / Município',
    nota: 'Documento fiscal oficial aplicável conforme enquadramento do prestador emissor.',
    dot: 'bg-ink',
  },
  {
    nome: 'DANFSe',
    origem: 'Documento auxiliar da NFS-e',
    nota: 'Representação gráfica da NFS-e (roadmap compatível com componentes abertos da RFB).',
    dot: 'bg-sky',
  },
  {
    nome: 'Comprovante financeiro',
    origem: 'Banco, Pix ou adquirente',
    nota: 'Evidência de pagamento ou liquidação anexada como referência de conciliação.',
    dot: 'bg-lime',
  },
  {
    nome: 'Relatório / pacote contábil',
    origem: 'Exportação configurável versionada',
    nota: 'Leva taxas, adquirente, parcelamento, estornos e centros de custo para o escritório.',
    dot: 'bg-peach',
  },
  {
    nome: 'Arquivo de escrituração fiscal',
    origem: 'Trilha fiscal separada (DEMO_NAO_IMPORTAR)',
    nota: 'Apenas colunas fiscais estritas (CPFs, ocupação, data e valor bruto), sem ruído operacional.',
    dot: 'bg-sun',
  },
];

export function PublicPage({
  onOpenWorkspace,
  onOpenMobilePatientDemo,
}: PublicPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Top Bar — strictly 3 zones */}
      <header className="sticky top-0 z-30 border-b border-hairline bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand */}
          <a
            href="#topo"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-sm font-bold text-lime">
              P
            </span>
            <span className="font-display text-base font-bold tracking-tight text-ink">
              Personapp{' '}
              <span className="font-medium text-muted">Recibos de Saúde</span>
            </span>
          </a>

          {/* Zone 2: Nav links */}
          <nav
            aria-label="Navegação principal"
            className="hidden items-center gap-7 md:flex"
          >
            <a
              href="#como-funciona"
              className="whitespace-nowrap text-sm font-medium text-muted transition-colors hover:text-ink"
            >
              Como funciona
            </a>
            <a
              href="#quatro-entradas"
              className="whitespace-nowrap text-sm font-medium text-muted transition-colors hover:text-ink"
            >
              Quatro entradas
            </a>
            <a
              href="#contabilidade"
              className="whitespace-nowrap text-sm font-medium text-muted transition-colors hover:text-ink"
            >
              Contabilidade
            </a>
            <a
              href="#privacidade"
              className="whitespace-nowrap text-sm font-medium text-muted transition-colors hover:text-ink"
            >
              Privacidade
            </a>
          </nav>

          {/* Zone 3: Primary CTA */}
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenWorkspace('overview')}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-ink/90 cursor-pointer"
            >
              Abrir painel demo
              <ArrowRight className="h-4 w-4 text-lime" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Abrir menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-surface text-ink md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="border-t border-hairline bg-surface px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-3">
              {[
                { href: '#como-funciona', label: 'Como funciona' },
                { href: '#quatro-entradas', label: 'Quatro entradas' },
                { href: '#contabilidade', label: 'Contabilidade' },
                { href: '#privacidade', label: 'Privacidade' },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5 text-sm font-medium text-ink"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>
        )}
      </header>

      {/* Hero */}
      <section id="topo" className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 lg:px-8 lg:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Ecossistema Personapp · Demonstração interativa com dados fictícios
            </p>
            <h1
              className="mt-4 font-display font-bold tracking-tight text-ink"
              style={{
                fontSize: 'clamp(2.2rem, 4.2vw, 3.6rem)',
                lineHeight: 1.08,
              }}
            >
              Recibos, recebimentos e contabilidade em ordem — sem retrabalho no fim do ano.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
              Organize pacientes, pagadores, sessões, parcelas e meios de pagamento em um só lugar.
              Prepare recibos auxiliares revisáveis e entregue à contabilidade dados estruturados,
              separando o que é fiscal do que é gerencial.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onOpenWorkspace('overview')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-lime px-6 py-3.5 text-sm font-bold text-ink transition-colors hover:bg-lime-hover cursor-pointer"
              >
                Abrir painel demo
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenMobilePatientDemo}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-hairline bg-surface px-5 py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas cursor-pointer"
              >
                <Smartphone className="h-4 w-4 text-muted" />
                Testar link do paciente no celular
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-muted">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-lime" />
                Multiespecialidade configurável (Demo: Psicologia · CRP)
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-lavender" />
                Salvo localmente no navegador · Restaure em 1 clique
              </span>
            </div>
          </div>

          {/* Live Architectural Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-hairline bg-surface p-6">
              <div className="flex items-center justify-between border-b border-hairline pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Cadeia rastreável · Dezembro 2026
                  </p>
                  <p className="mt-0.5 font-display text-base font-bold text-ink">
                    Um registro, zero digitação repetida
                  </p>
                </div>
                <span className="font-mono text-xs font-medium text-muted tabular-nums">
                  AUX-2026-0032
                </span>
              </div>

              <div className="mt-5 space-y-4">
                {/* Step A */}
                <div className="flex items-start gap-3.5">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-lavender" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-ink">
                        Beneficiário e pagador distintos
                      </p>
                      <span className="text-xs text-muted">Pessoa única</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      Paciente: Marina Oliveira · Pagador: Roberto Oliveira (pai)
                    </p>
                  </div>
                </div>

                {/* Step B */}
                <div className="flex items-start gap-3.5">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-sky" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-ink">
                        Plano de 4 sessões · Parcela 1/2
                      </p>
                      <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                        R$ 400,00
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      Pix confirmado por evidência · Liquidado em 03/12/2026
                    </p>
                  </div>
                </div>

                {/* Step C */}
                <div className="flex items-start gap-3.5">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-lime" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-ink">
                        Recibo auxiliar preparatório
                      </p>
                      <span className="text-xs font-medium text-ink">Revisado</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      Separa emissor PF e profissional executante · Não substitui RFB
                    </p>
                  </div>
                </div>

                {/* Step D */}
                <div className="flex items-start gap-3.5">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-peach" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-ink">
                        Duas saídas independentes
                      </p>
                      <span className="text-xs text-muted">Fiscal ≠ Contábil</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      Prévia fiscal estrita + pacote contábil versionado com taxas e conciliação.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-hairline pt-4">
                <span className="text-xs text-muted">
                  13 cenários reais já carregados no painel
                </span>
                <button
                  type="button"
                  onClick={() => onOpenWorkspace('guided')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink hover:underline cursor-pointer"
                >
                  Testar recibo guiado
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section: Como funciona */}
      <section id="como-funciona" className="border-t border-hairline bg-surface py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Arquitetura honesta para a rotina de saúde
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Cada fato no seu lugar, sem misturar agenda, caixa e obrigação fiscal.
            </h2>
          </div>

          <div className="mt-10 grid gap-8 md:grid-cols-3">
            <div className="border-t-2 border-lavender pt-5">
              <h3 className="font-display text-lg font-bold text-ink">
                1. Cadastro único de pessoas
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">
                Quem recebe o atendimento e quem paga podem ser a mesma pessoa ou pessoas distintas.
                O cadastro nunca duplica a mesma pessoa nem mescla homônimos apenas pelo nome.
              </p>
            </div>
            <div className="border-t-2 border-sky pt-5">
              <h3 className="font-display text-lg font-bold text-ink">
                2. Sessão ≠ pagamento ≠ liquidação
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">
                Marcar uma sessão como realizada nunca confirma recebimento. Pagamento parcial,
                pagamento dividido (Pix + cartão), recebível futuro, taxa da maquininha e estorno
                são acompanhados sem apagar o histórico.
              </p>
            </div>
            <div className="border-t-2 border-peach pt-5">
              <h3 className="font-display text-lg font-bold text-ink">
                3. Três fechamentos independentes
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">
                Fechamento financeiro, regularização fiscal e prestação de contas contábil evoluem
                em trilhas separadas. Um recebível futuro de cartão nunca acusa atraso indevido.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section: Quatro formas de começar */}
      <section id="quatro-entradas" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              Quatro formas de começar
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Entre pelo fluxo que faz sentido hoje — todos alimentam a mesma base.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenWorkspace('overview')}
            className="inline-flex items-center gap-1.5 self-start whitespace-nowrap text-sm font-semibold text-ink hover:underline sm:self-auto cursor-pointer"
          >
            Ver painel completo
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-12">
          {/* Card 1 — Hero feature: Recibo Guiado */}
          <div className="flex flex-col justify-between rounded-3xl border border-hairline bg-surface p-7 md:col-span-7">
            <div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-lime-soft text-ink">
                  <Sparkles className="h-5 w-5" />
                </span>
                <span className="text-xs font-semibold text-muted">
                  Fluxo guiado completo · ≤ 5 decisões
                </span>
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-ink">
                1. Recibo avulso guiado
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">
                Assistente adaptativo em 4 etapas que reaproveita cadastros recorrentes, oculta
                campos de cartão quando o pagamento é Pix ou dinheiro, bloqueia preparo sem
                pagamento confirmado e gera recibo auxiliar pronto para revisão e impressão.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-hairline pt-4">
              <span className="text-xs text-muted">
                Saída revisável e imprimível em PDF
              </span>
              <button
                type="button"
                onClick={() => onOpenWorkspace('guided')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink/90 cursor-pointer"
              >
                Iniciar recibo guiado
                <ArrowRight className="h-3.5 w-3.5 text-lime" />
              </button>
            </div>
          </div>

          {/* Card 2 — Planos e sessões */}
          <div className="flex flex-col justify-between rounded-3xl border border-hairline bg-surface p-7 md:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-lavender-soft text-ink">
                  <CalendarRange className="h-5 w-5" />
                </span>
                <span className="text-xs font-medium text-muted">Prévia interativa</span>
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-ink">
                2. Planos, pacotes e sessões
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">
                Controle pacotes mensais, sessões realizadas, parcelas pagas parcialmente ou
                divididas entre Pix e cartão — com conservação exata de saldo.
              </p>
            </div>
            <div className="mt-6 border-t border-hairline pt-4">
              <button
                type="button"
                onClick={() => onOpenWorkspace('plans')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink hover:underline cursor-pointer"
              >
                Explorar planos e parcelas
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Card 3 — Importação de planilhas */}
          <div className="flex flex-col justify-between rounded-3xl border border-hairline bg-surface p-7 md:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-soft text-ink">
                  <FileSpreadsheet className="h-5 w-5" />
                </span>
                <span className="text-xs font-medium text-muted">Prévia interativa</span>
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-ink">
                3. Importação de planilhas
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">
                Traga seu histórico em CSV/XLSX com mapeamento de colunas, detecção de duplicidades,
                proteção contra homônimos, correção em lote e importação parcial sem gerar recibos
                automáticos.
              </p>
            </div>
            <div className="mt-6 border-t border-hairline pt-4">
              <button
                type="button"
                onClick={() => onOpenWorkspace('import')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink hover:underline cursor-pointer"
              >
                Simular importação de planilha
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Card 4 — Solicitação por link */}
          <div className="flex flex-col justify-between rounded-3xl border border-hairline bg-surface p-7 md:col-span-7">
            <div>
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-peach-soft text-ink">
                  <Link2 className="h-5 w-5" />
                </span>
                <span className="text-xs font-medium text-muted">
                  Caixa de revisão + simulador mobile
                </span>
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-ink">
                4. Solicitação de dados por link individual
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">
                Substitua o vai-e-vem no WhatsApp por um link com token opaco (sem dados pessoais na
                URL). O paciente informa dados administrativos no celular sem criar conta; tudo chega
                na Caixa de Revisão sem confirmar pagamento nem emitir recibo sozinho.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
              <button
                type="button"
                onClick={() => onOpenWorkspace('links')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink hover:underline cursor-pointer"
              >
                Abrir caixa de solicitações
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onOpenMobilePatientDemo}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-hairline/40 cursor-pointer"
              >
                <Smartphone className="h-3.5 w-3.5" />
                Ver tela do paciente
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section: Contabilidade & Receita Federal */}
      <section id="contabilidade" className="border-t border-hairline bg-surface py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                Ponte transparente com Fisco e Contabilidade
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                O que vai para a Receita não se mistura com o pacote do contador.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-muted">
                A exportação fiscal demonstrativa contém exclusivamente colunas fiscais (CPFs do
                emissor, pagador e beneficiário, código de ocupação, data do pagamento e valor
                bruto), rotulada como <span className="font-mono text-xs text-ink">DEMO_NAO_IMPORTAR</span>.
                Já o pacote contábil é configurável e versionado, levando adquirentes, bandeiras,
                taxas, antecipações, estornos e centros de custo.
              </p>

              <div className="mt-6 rounded-2xl border border-hairline bg-canvas p-5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
                  <Landmark className="h-4 w-4 text-ink" />
                  Horizonte regulatório brasileiro (roadmap)
                </div>
                <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" />
                    <span>
                      Separação entre <strong className="text-ink">Profissional Executante</strong> e{' '}
                      <strong className="text-ink">Prestador Emissor</strong> (PF com ou sem CNPJ cadastral, e arquitetura preparada para clínicas PJ).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" />
                    <span>
                      Preparo conceitual para DMED, NFS-e / DANFSe (incluindo componentes abertos da RFB), CNPJ alfanumérico e transição para IBS/CBS.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onOpenWorkspace('accounting')}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink/90 cursor-pointer"
                >
                  <FileText className="h-4 w-4 text-lime" />
                  Abrir Central Fiscal e Contábil
                </button>
              </div>
            </div>

            {/* 7-document honesty taxonomy */}
            <div className="lg:col-span-7">
              <div className="rounded-3xl border border-hairline bg-canvas p-6 sm:p-7">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Taxonomia honesta dos 7 tipos de documento
                </p>
                <p className="mt-1 font-display text-lg font-bold text-ink">
                  Cada documento tem nome, origem e limite claros
                </p>
                <div className="mt-5 divide-y divide-hairline">
                  {DOCUMENT_TAXONOMY.map((item) => (
                    <div
                      key={item.nome}
                      className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${item.dot}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <span className="text-sm font-semibold text-ink">
                            {item.nome}
                          </span>
                          <span className="text-xs text-muted">{item.origem}</span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted">
                          {item.nota}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section: Privacidade & Limites */}
      <section id="privacidade" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-hairline bg-surface p-7 sm:p-10">
          <div className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            <ShieldCheck className="h-4 w-4 text-ink" />
            Privacidade, LGPD e transparência desta demonstração
          </div>
          <div className="mt-6 grid gap-8 md:grid-cols-3">
            <div>
              <h3 className="font-display text-base font-bold text-ink">
                Zero dado clínico ou prontuário
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                O Personapp Recibos de Saúde guarda apenas dados estritamente administrativos,
                cadastrais e financeiros. Nenhum diagnóstico, CID ou evolução clínica entra no
                sistema.
              </p>
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-ink">
                Nunca pede número completo de cartão ou CVV
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Para conciliação de cartões, registramos apenas adquirente, bandeira, parcelamento e
                identificador de transação — sem dados sensíveis de pagamento.
              </p>
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-ink">
                Escopo honesto da demonstração
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Todos os perfis, CPFs e valores exibidos são 100% fictícios e salvos apenas no
                armazenamento local deste navegador. Não há transmissão à Receita Federal nem
                integração ativa com ERP contábil nesta entrega.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-hairline bg-surface py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <p className="font-display text-sm font-bold text-ink">
              Personapp Recibos de Saúde
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Demonstração interativa de produto · Dados sintéticos locais · Sem emissão fiscal oficial
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenMobilePatientDemo}
              className="text-xs font-semibold text-muted hover:text-ink cursor-pointer"
            >
              Simular link do paciente
            </button>
            <span className="text-hairline">·</span>
            <button
              type="button"
              onClick={() => onOpenWorkspace('overview')}
              className="inline-flex items-center gap-1.5 rounded-full bg-lime px-4 py-2 text-xs font-bold text-ink hover:bg-lime-hover cursor-pointer"
            >
              Entrar no painel demo
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
