import React, { useState } from 'react';
import {
  ArrowLeft,
  CalendarRange,
  FileSpreadsheet,
  Landmark,
  LayoutDashboard,
  Link2,
  Menu,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useDemo } from '../domain/store';
import { ProfileModal } from './ProfileModal';

export type WorkspaceTab =
  | 'overview'
  | 'guided'
  | 'plans'
  | 'import'
  | 'links'
  | 'accounting';

interface WorkspaceShellProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onBackToPublic: () => void;
  children: React.ReactNode;
}

export function WorkspaceShell({
  activeTab,
  onSelectTab,
  onBackToPublic,
  children,
}: WorkspaceShellProps) {
  const { state, resetDemo, toast } = useDemo();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const profPessoa = state.pessoas.find((p) => p.id === state.executante.pessoaId);
  const pendentesLinks = state.solicitacoes.filter(
    (s) => s.estadoSolicitacao === 'recebida' || s.estadoSolicitacao === 'em_revisao'
  ).length;
  const divergencias = state.liquidacoes.filter(
    (l) => l.estadoConciliacao === 'divergente'
  ).length;

  const navItems: {
    id: WorkspaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    counter?: number;
  }[] = [
    { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
    { id: 'guided', label: 'Recibo Guiado', icon: Sparkles },
    { id: 'plans', label: 'Planos e Sessões', icon: CalendarRange },
    { id: 'import', label: 'Importar Planilha', icon: FileSpreadsheet },
    {
      id: 'links',
      label: 'Solicitações por Link',
      icon: Link2,
      counter: pendentesLinks > 0 ? pendentesLinks : undefined,
    },
    {
      id: 'accounting',
      label: 'Contabilidade e Fiscal',
      icon: Landmark,
      counter: divergencias > 0 ? divergencias : undefined,
    },
  ];

  const handleNav = (id: WorkspaceTab) => {
    onSelectTab(id);
    setSidebarOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        {/* Brand */}
        <div className="flex items-center justify-between px-2 py-2">
          <button
            type="button"
            onClick={onBackToPublic}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink text-sm font-bold text-lime">
              P
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-ink">
                Personapp
              </p>
              <p className="truncate text-[11px] font-medium text-muted">
                Recibos de Saúde
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Fechar menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-hairline text-ink lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Demo Context Notice */}
        <div className="mt-3 rounded-2xl border border-hairline bg-canvas px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Ambiente demonstrativo
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Dados sintéticos locais · Sem emissão fiscal oficial
          </p>
        </div>

        {/* Navigation */}
        <nav aria-label="Seções do painel" className="mt-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-full px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-ink text-white'
                    : 'text-muted hover:bg-canvas hover:text-ink'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-lime' : 'text-muted'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.counter !== undefined && (
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      active ? 'text-lime' : 'text-ink'
                    }`}
                  >
                    {item.counter}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Profile & Actions */}
      <div className="space-y-2.5 border-t border-hairline pt-4">
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-hairline bg-canvas p-3 text-left transition-colors hover:bg-hairline/40 cursor-pointer"
        >
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-ink">
              {profPessoa?.nome ?? 'Perfil Demo'}
            </p>
            <p className="truncate text-[11px] text-muted">
              {state.executante.conselho} {state.executante.numeroRegistro} ·{' '}
              {state.emissor.naturezaJuridica}
            </p>
          </div>
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted" />
        </button>

        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={onBackToPublic}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Página pública
          </button>
          <button
            type="button"
            onClick={resetDemo}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink cursor-pointer"
            title="Restaurar dados iniciais da demonstração"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar demo
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-hairline bg-surface lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-surface">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="lg:pl-64">
        {/* Mobile Top Bar */}
        <header className="no-print sticky top-0 z-20 flex items-center justify-between border-b border-hairline bg-surface/95 px-4 py-3 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Abrir navegação"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-hairline bg-canvas text-ink"
          >
            <Menu className="h-4 w-4" />
          </button>
          <span className="font-display text-sm font-bold text-ink">
            Personapp Recibos de Saúde
          </span>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Perfil profissional"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-hairline bg-canvas text-ink"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 max-w-md rounded-2xl border border-hairline bg-ink px-4 py-3 text-xs font-medium text-white shadow-lg"
        >
          <div className="flex items-start gap-2.5">
            <span
              className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                toast.tone === 'success'
                  ? 'bg-lime'
                  : toast.tone === 'warning'
                    ? 'bg-peach'
                    : 'bg-sky'
              }`}
            />
            <span className="leading-relaxed">{toast.text}</span>
          </div>
        </div>
      )}

      {profileOpen && <ProfileModal onClose={() => setProfileOpen(false)} />}
    </div>
  );
}
