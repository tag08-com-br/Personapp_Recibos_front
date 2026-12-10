import React, { useState } from 'react';
import { DemoProvider, useDemo, type GuidedReceiptPrefill } from './domain/store';
import { PublicPage } from './components/PublicPage';
import { WorkspaceShell, type WorkspaceTab } from './components/WorkspaceShell';
import { OverviewView } from './components/OverviewView';
import { GuidedReceiptView } from './components/GuidedReceiptView';
import { PlansSessionsView } from './components/PlansSessionsView';
import { ImportPreviewView } from './components/ImportPreviewView';
import {
  MobilePatientSimulator,
  PatientLinkView,
} from './components/PatientLinkView';
import { AccountingFiscalView } from './components/AccountingFiscalView';

type AppMode = 'public' | 'workspace' | 'patient_mobile';

function AppContent() {
  const { state, criarSolicitacaoLink } = useDemo();

  const initialTokenFromUrl = (() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('demo_token');
    } catch {
      return null;
    }
  })();

  const [mode, setMode] = useState<AppMode>(
    initialTokenFromUrl ? 'patient_mobile' : 'public'
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [guidedPrefill, setGuidedPrefill] = useState<GuidedReceiptPrefill | null>(
    null
  );
  const [activeMobileToken, setActiveMobileToken] = useState<string>(
    initialTokenFromUrl ??
      state.solicitacoes.find((s) => s.estadoSolicitacao === 'enviada')
        ?.tokenSeguro ??
      state.solicitacoes[0]?.tokenSeguro ??
      'prs_tok_camila_8f2a9c_demo'
  );

  const openWorkspace = (tab: WorkspaceTab = 'overview') => {
    setActiveTab(tab);
    setMode('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openGuidedWithPrefill = (prefill: GuidedReceiptPrefill) => {
    setGuidedPrefill(prefill);
    setActiveTab('guided');
    setMode('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openMobileDemoFromPublic = () => {
    const existingOpen = state.solicitacoes.find(
      (s) => s.estadoSolicitacao === 'enviada'
    );
    const token = existingOpen ? existingOpen.tokenSeguro : criarSolicitacaoLink();
    setActiveMobileToken(token);
    setMode('patient_mobile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openStandaloneMobileWithToken = (token: string) => {
    setActiveMobileToken(token);
    setMode('patient_mobile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (mode === 'public') {
    return (
      <PublicPage
        onOpenWorkspace={openWorkspace}
        onOpenMobilePatientDemo={openMobileDemoFromPublic}
      />
    );
  }

  if (mode === 'patient_mobile') {
    return (
      <MobilePatientSimulator
        tokenSeguro={activeMobileToken}
        standalone
        onBackToPublic={() => setMode('public')}
        onBackToWorkspace={() => openWorkspace('links')}
      />
    );
  }

  return (
    <WorkspaceShell
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      onBackToPublic={() => {
        setMode('public');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
    >
      {activeTab === 'overview' && <OverviewView onNavigate={openWorkspace} />}
      {activeTab === 'guided' && (
        <GuidedReceiptView
          prefill={guidedPrefill}
          onClearPrefill={() => setGuidedPrefill(null)}
          onNavigate={openWorkspace}
        />
      )}
      {activeTab === 'plans' && (
        <PlansSessionsView onOpenGuidedWithPrefill={openGuidedWithPrefill} />
      )}
      {activeTab === 'import' && <ImportPreviewView />}
      {activeTab === 'links' && (
        <PatientLinkView
          onOpenGuidedWithPrefill={openGuidedWithPrefill}
          onOpenStandaloneMobile={openStandaloneMobileWithToken}
        />
      )}
      {activeTab === 'accounting' && <AccountingFiscalView />}
    </WorkspaceShell>
  );
}

export default function App() {
  return (
    <DemoProvider>
      <AppContent />
    </DemoProvider>
  );
}
