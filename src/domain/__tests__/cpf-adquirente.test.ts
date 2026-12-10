import { describe, expect, it } from 'vitest';
import {
  findPessoaByNormalizedCpf,
  formatCpf,
  isSameNormalizedCpf,
  normalizeCpf,
  validateCpf,
} from '../cpf';
import {
  executeCriarReciboGuiado,
  getDefaultAdquirente,
  resolveAdquirente,
} from '../integrity';
import { createInitialDemoState } from '../seed';

describe('AUD-A03 — Normalização, validação rigorosa de CPF e unicidade de pessoas', () => {
  it('valida CPF oficial mascarado e não mascarado corretamente', () => {
    const masked = validateCpf('529.982.247-25');
    expect(masked.valid).toBe(true);
    expect(masked.classification).toBe('valid_official');
    expect(masked.normalized).toBe('52998224725');
    expect(masked.formatted).toBe('529.982.247-25');

    const unmasked = validateCpf('11144477735');
    expect(unmasked.valid).toBe(true);
    expect(unmasked.classification).toBe('valid_official');
    expect(unmasked.formatted).toBe('111.444.777-35');
  });

  it('rejeita formato inválido, dígitos repetidos e dígitos verificadores inválidos', () => {
    expect(validateCpf('12345').classification).toBe('invalid_format');
    expect(validateCpf('111.111.111-11').classification).toBe('invalid_format');
    expect(validateCpf('000.000.000-00').classification).toBe('invalid_format');

    const badDv = validateCpf('529.982.247-99');
    expect(badDv.valid).toBe(false);
    expect(badDv.classification).toBe('invalid_check_digits');
  });

  it('separa validação rigorosa de produção e catálogo fechado de CPFs sintéticos do demo sem aceitar 000* genérico', () => {
    // CPF sintético catalogado do seed (Marina Azevedo: 000.222.333-11)
    const strictCheck = validateCpf('000.222.333-11', {
      allowKnownDemoSynthetic: false,
    });
    expect(strictCheck.valid).toBe(false);
    expect(strictCheck.classification).toBe('invalid_check_digits');

    const demoCheck = validateCpf('000.222.333-11', {
      allowKnownDemoSynthetic: true,
    });
    expect(demoCheck.valid).toBe(true);
    expect(demoCheck.classification).toBe('valid_demo_synthetic');

    // CPF genérico começando com 000 fora do catálogo do seed DEVE ser rejeitado mesmo no modo demo!
    const genericZeroPrefix = validateCpf('000.123.456-78', {
      allowKnownDemoSynthetic: true,
    });
    expect(genericZeroPrefix.valid).toBe(false);
    expect(genericZeroPrefix.classification).toBe('invalid_check_digits');
  });

  it('detecta duplicidade entre CPF mascarado e não mascarado na mesma Conta e impede duplicação', () => {
    const state = createInitialDemoState();
    const pessoasBefore = state.pessoas.length;

    // Marina já existe com '000.222.333-11'
    expect(normalizeCpf('000.222.333-11')).toBe('00022233311');
    expect(isSameNormalizedCpf('000.222.333-11', '00022233311')).toBe(true);
    expect(formatCpf('00022233311')).toBe('000.222.333-11');

    const found = findPessoaByNormalizedCpf(
      state.pessoas,
      state.conta.id,
      '00022233311'
    );
    expect(found?.id).toBe('pes_marina');

    // Tentativa de cadastrar nova pessoa com o mesmo CPF sem máscara deve ser rejeitada
    const dupRes = executeCriarReciboGuiado(state, {
      novoBeneficiario: {
        nome: 'Marina Duplicada',
        cpf: '00022233311',
      },
      pagadorIgualBeneficiario: true,
      descricaoServico: 'Sessão individual',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 240,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(dupRes.ok).toBe(false);
    if (dupRes.ok) return;
    expect(dupRes.code).toBe('CPF_DUPLICADO');
    expect(dupRes.existingPessoa?.id).toBe('pes_marina');
    expect(state.pessoas.length).toBe(pessoasBefore);

    // Reutilizar a pessoa existente funciona sem criar novo registro de Pessoa
    const reuseRes = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: dupRes.existingPessoa!.id,
      pagadorIgualBeneficiario: true,
      descricaoServico: 'Sessão individual',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 240,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(reuseRes.ok).toBe(true);
    if (!reuseRes.ok) return;
    expect(reuseRes.nextState.pessoas.length).toBe(pessoasBefore);
    expect(reuseRes.data.beneficiarioPessoaId).toBe('pes_marina');
  });

  it('impede cadastro simultâneo de novo beneficiário e novo pagador com o mesmo CPF normalizado', () => {
    const state = createInitialDemoState();
    const res = executeCriarReciboGuiado(state, {
      novoBeneficiario: { nome: 'Sofia Almeida', cpf: '529.982.247-25' },
      pagadorIgualBeneficiario: false,
      novoPagador: { nome: 'Sofia Almeida', cpf: '52998224725' },
      descricaoServico: 'Sessão individual',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 240,
      meioPagamento: 'pix',
      nivelConfirmacao: 'confirmado_por_evidencia',
    });

    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe('CPF_DUPLICADO');
  });
});

describe('AUD-A03 — Referência válida de adquirente sem fallback fixo inválido', () => {
  it('resolve adquirente padrão dinamicamente a partir de state.adquirentes e rejeita adq_stone legado', () => {
    const state = createInitialDemoState();
    expect(getDefaultAdquirente(state.adquirentes)?.id).toBe('adq_stone_demo');
    expect(getDefaultAdquirente([])).toBeUndefined();
    expect(resolveAdquirente(state.adquirentes, 'adq_stone')).toBeUndefined();
    expect(resolveAdquirente(state.adquirentes, 'adq_rede_demo')?.id).toBe(
      'adq_rede_demo'
    );
  });

  it('rejeita pagamento em cartão com adquirente inválida ou ausente sem mutar estado', () => {
    const state = createInitialDemoState();

    const invalidAdq = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_lucas',
      pagadorIgualBeneficiario: true,
      descricaoServico: 'Sessão cartão',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 240,
      meioPagamento: 'cartao_credito',
      nivelConfirmacao: 'transacao_capturada',
      adquirenteId: 'adq_stone', // ID legado inexistente!
      bandeira: 'Visa',
      parcelasCartao: 1,
    });

    expect(invalidAdq.ok).toBe(false);
    if (!invalidAdq.ok) expect(invalidAdq.code).toBe('ADQUIRENTE_INVALIDA');

    const missingAdq = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_lucas',
      pagadorIgualBeneficiario: true,
      descricaoServico: 'Sessão débito',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 240,
      meioPagamento: 'cartao_debito',
      nivelConfirmacao: 'transacao_capturada',
    });

    expect(missingAdq.ok).toBe(false);
    if (!missingAdq.ok) expect(missingAdq.code).toBe('ADQUIRENTE_INVALIDA');
  });

  it('aceita pagamento em cartão com adquirente válida de state.adquirentes', () => {
    const state = createInitialDemoState();

    const okCard = executeCriarReciboGuiado(state, {
      beneficiarioExistenteId: 'pes_lucas',
      pagadorIgualBeneficiario: true,
      descricaoServico: 'Sessão cartão válida',
      dataPrestacao: '2026-12-10',
      dataPagamento: '2026-12-10',
      valorBruto: 300,
      meioPagamento: 'cartao_credito',
      nivelConfirmacao: 'transacao_capturada',
      adquirenteId: 'adq_rede_demo',
      bandeira: 'Mastercard',
      parcelasCartao: 2,
    });

    expect(okCard.ok).toBe(true);
    if (!okCard.ok) return;
    const pag = okCard.nextState.pagamentos.find(
      (p) => p.id === okCard.data.pagamentoId
    );
    expect(pag?.adquirenteId).toBe('adq_rede_demo');
  });
});
