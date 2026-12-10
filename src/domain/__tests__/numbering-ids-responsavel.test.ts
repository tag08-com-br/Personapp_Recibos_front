import { describe, expect, it } from 'vitest';
import {
  createIdGenerator,
  formatAuxiliaryNumber,
  generateNextAuxiliaryNumber,
  generatePatientLinkToken,
} from '../ids';
import {
  executeAtualizarEstadoSolicitacao,
  executeCriarReciboGuiado,
  executeCriarSolicitacaoLink,
  executeRegistrarEventoConfirmacao,
  executeRegistrarPagamentoEmParcela,
  executeUpdatePerfilDemo,
  getResponsavelProfissionalNome,
} from '../integrity';
import { createInitialDemoState } from '../seed';
import type { Documento } from '../types';

function makeDoc(contaId: string, numeroAuxiliar: string, id: string): Documento {
  return {
    id,
    contaId,
    numeroAuxiliar,
    tipo: 'recibo_auxiliar',
    estadoDocumento: 'auxiliar_preparado',
    prestadorEmissorId: 'emissor_clara_pf',
    profissionalExecutanteId: 'exec_clara',
    vinculoAtuacaoId: 'vinc_clara_2026',
    beneficiarioPessoaId: 'pes_lucas',
    pagadorPessoaId: 'pes_lucas',
    pagamentoId: 'pag_lucas_1',
    sessaoIds: [],
    descricaoServico: 'Atendimento',
    dataPrestacao: '2026-12-10',
    dataPagamento: '2026-12-10',
    valorBruto: 240,
    meioPagamento: 'pix',
    criadoEm: '2026-12-10T10:00:00Z',
  };
}

describe('AUD-B03 — Numeração consistente de recibos auxiliares (AUX-YYYY-NNNN)', () => {
  it('gera numeração inicial, respeita lacunas e ultrapassa 99 e 9999 sem truncamento', () => {
    const contaId = 'conta_demo_01';

    // Inicial (sem documentos no ano)
    const inicial = generateNextAuxiliaryNumber({
      documentos: [],
      contaId,
      year: 2027,
    });
    expect(inicial.numeroAuxiliar).toBe('AUX-2027-0001');

    // Com lacunas (0001 e 0010 -> próximo é 0011)
    const comLacunas = generateNextAuxiliaryNumber({
      documentos: [
        makeDoc(contaId, 'AUX-2026-0001', 'd1'),
        makeDoc(contaId, 'AUX-2026-0010', 'd2'),
      ],
      contaId,
      year: 2026,
    });
    expect(comLacunas.numeroAuxiliar).toBe('AUX-2026-0011');

    // Acima de 99 (0099 -> 0100, corrigindo o antigo AUX-2026-00100)
    const acimaDe99 = generateNextAuxiliaryNumber({
      documentos: [makeDoc(contaId, 'AUX-2026-0099', 'd99')],
      contaId,
      year: 2026,
    });
    expect(acimaDe99.numeroAuxiliar).toBe('AUX-2026-0100');

    // Acima de 9999 (9999 -> 10000 sem truncar)
    const acimaDe9999 = generateNextAuxiliaryNumber({
      documentos: [makeDoc(contaId, 'AUX-2026-9999', 'd9999')],
      contaId,
      year: 2026,
    });
    expect(acimaDe9999.numeroAuxiliar).toBe('AUX-2026-10000');
    expect(formatAuxiliaryNumber(2026, 12345)).toBe('AUX-2026-12345');
  });

  it('mantém unicidade em criações consecutivas e nunca reutiliza número após remoção simulada', () => {
    let state = createInitialDemoState();
    // Seed possui 0039, 0041, 0042 -> próximo deve ser AUX-2026-0043
    const r1 = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_lucas',
      pagadorIgualBeneficiario: true,
      descricaoServico: 'Sessão 1',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 240,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.data.numeroAuxiliar).toBe('AUX-2026-0043');

    // Simular remoção do documento recém-emitido da lista de documentos
    state = {
      ...r1.nextState,
      documentos: r1.nextState.documentos.filter((d) => d.id !== r1.data.id),
    };

    // Mesmo após a remoção, o próximo número deve ser AUX-2026-0044 (nunca reutilizar 0043)
    const r2 = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_lucas',
      pagadorIgualBeneficiario: true,
      descricaoServico: 'Sessão 2',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 240,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.data.numeroAuxiliar).toBe('AUX-2026-0044');
  });
});

describe('RSK-03 — Gerador centralizado de identificadores resistentes a colisão', () => {
  it('gera IDs distintos mesmo em criações síncronas no mesmo milissegundo e evita colisão com IDs existentes', () => {
    const fixedClock = () => 1765396800000;
    const fixedRandom = () => 'abcd1234';
    const idGen = createIdGenerator({ now: fixedClock, randomPart: fixedRandom });

    const generated = new Set<string>();
    for (let i = 0; i < 50; i += 1) {
      const id = idGen.next('evc', generated);
      expect(id.startsWith('evc_')).toBe(true);
      expect(generated.has(id)).toBe(false);
      generated.add(id);
    }
    expect(generated.size).toBe(50);

    // Colisão simulada com ID existente -> deve saltar e preservar o existente
    const idGen2 = createIdGenerator({ now: fixedClock, randomPart: fixedRandom });
    const firstExpected = idGen2.next('pag');
    idGen2.resetSequence(0);
    const existing = new Set<string>([firstExpected]);
    const nonColliding = idGen2.next('pag', existing);
    expect(nonColliding).not.toBe(firstExpected);
    expect(nonColliding.startsWith('pag_')).toBe(true);
  });

  it('produz IDs únicos em duas criações síncronas consecutivas no fluxo de recibo e mantém token de link separado', () => {
    const fixedClock = () => 1765396800000;
    const idGen = createIdGenerator({ now: fixedClock, randomPart: () => 'fixed001' });
    const state = createInitialDemoState();

    const r1 = executeCriarReciboGuiado(
      state,
      {
        beneficiarioExistenteId: 'pes_lucas',
        pagadorIgualBeneficiario: true,
        descricaoServico: 'Sessão A',
        dataPrestacao: '2026-12-10',
        dataPagamento: '2026-12-10',
        valorBruto: 200,
        meioPagamento: 'pix',
        nivelConfirmacao: 'confirmado_por_evidencia',
      },
      { idGenerator: idGen }
    );
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;

    const r2 = executeCriarReciboGuiado(
      r1.nextState,
      {
        beneficiarioExistenteId: 'pes_lucas',
        pagadorIgualBeneficiario: true,
        descricaoServico: 'Sessão B',
        dataPrestacao: '2026-12-10',
        dataPagamento: '2026-12-10',
        valorBruto: 200,
        meioPagamento: 'pix',
        nivelConfirmacao: 'confirmado_por_evidencia',
      },
      { idGenerator: idGen }
    );
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;

    expect(r1.data.id).not.toBe(r2.data.id);
    expect(r1.data.pagamentoId).not.toBe(r2.data.pagamentoId);
    expect(r1.data.id.startsWith('doc_')).toBe(true);
    expect(r1.data.pagamentoId.startsWith('pag_')).toBe(true);

    const token1 = generatePatientLinkToken();
    const token2 = generatePatientLinkToken(new Set([token1]));
    expect(token1.startsWith('prs_tok_')).toBe(true);
    expect(token1).not.toBe(token2);
  });
});

describe('RSK-05 — Nome dinâmico do profissional responsável preservando histórico', () => {
  it('usa o nome atualizado do profissional em novos registros sem reescrever registros históricos', () => {
    const initial = createInitialDemoState();
    const historicoOriginalConfirmacao = initial.eventosConfirmacao.map((e) => ({
      id: e.id,
      usuarioResponsavel: e.usuarioResponsavel,
    }));
    const historicoOriginalSolicitacoes = initial.solicitacoes.map((s) => ({
      id: s.id,
      responsaveis: s.historicoRevisao.map((h) => h.responsavel),
    }));

    // 1. Alterar o nome do profissional no perfil
    const updated = executeUpdatePerfilDemo(initial, {
      nome: 'Dr. Henrique Salgado',
    });
    expect(getResponsavelProfissionalNome(updated)).toBe('Dr. Henrique Salgado');

    // 2. Criar pagamento via recibo guiado
    const reciboRes = executeCriarReciboGuiado(updated, {
      beneficiarioExistenteId: 'pes_lucas',
      pagadorIgualBeneficiario: true,
      descricaoServico: 'Sessão pós-troca de perfil',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 250,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(reciboRes.ok).toBe(true);
    if (!reciboRes.ok) return;
    const evRecibo = reciboRes.nextState.eventosConfirmacao.find(
      (e) => e.pagamentoId === reciboRes.data.pagamentoId
    );
    expect(evRecibo?.usuarioResponsavel).toBe('Dr. Henrique Salgado');

    // 3. Alocar pagamento direto em parcela
    const alocRes = executeRegistrarPagamentoEmParcela(reciboRes.nextState, {
      parcelaId: 'par_beatriz_1',
      pagadorPessoaId: 'pes_beatriz',
      valorBruto: 100,
      dataEfetiva: '2026-12-10',
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });
    expect(alocRes.ok).toBe(true);
    if (!alocRes.ok) return;
    const evAloc = alocRes.nextState.eventosConfirmacao.find(
      (e) => e.pagamentoId === alocRes.data.id
    );
    expect(evAloc?.usuarioResponsavel).toBe('Dr. Henrique Salgado');

    // 4. Registrar novo evento de confirmação
    const evConfRes = executeRegistrarEventoConfirmacao(alocRes.nextState, {
      pagamentoId: 'pag_gabriel_din',
      novoEstado: 'confirmado_por_evidencia',
      dataEfetivaConfirmacao: '2026-12-10',
      origemConfirmacao: 'Recibo assinado conferido',
    });
    expect(evConfRes.evento.usuarioResponsavel).toBe('Dr. Henrique Salgado');

    // 5. Criar link de solicitação e atualizar estado
    const solCreateRes = executeCriarSolicitacaoLink(
      evConfRes.nextState,
      'pes_lucas'
    );
    expect(solCreateRes.solicitacao.historicoRevisao[0].responsavel).toBe(
      'Dr. Henrique Salgado'
    );

    const finalState = executeAtualizarEstadoSolicitacao(
      solCreateRes.nextState,
      solCreateRes.solicitacao.id,
      'dados_confirmados',
      'Cadastro conferido'
    );
    const solFinal = finalState.solicitacoes.find(
      (s) => s.id === solCreateRes.solicitacao.id
    )!;
    expect(
      solFinal.historicoRevisao[solFinal.historicoRevisao.length - 1].responsavel
    ).toBe('Dr. Henrique Salgado');

    // 6. Verificar preservação integral dos registros históricos anteriores
    for (const orig of historicoOriginalConfirmacao) {
      const atual = finalState.eventosConfirmacao.find((e) => e.id === orig.id);
      expect(atual?.usuarioResponsavel).toBe(orig.usuarioResponsavel);
    }
    for (const origSol of historicoOriginalSolicitacoes) {
      const atualSol = finalState.solicitacoes.find((s) => s.id === origSol.id);
      expect(atualSol?.historicoRevisao.map((h) => h.responsavel)).toEqual(
        origSol.responsaveis
      );
    }
  });
});
