import { describe, expect, it } from 'vitest';
import { createInitialDemoState, DEMO_STORAGE_KEY } from '../seed';
import {
  CURRENT_STORAGE_SCHEMA_VERSION,
  DEMO_STORAGE_BACKUP_KEY,
  loadVersionedDemoState,
  validateDemoStateStructure,
  type StorageLike,
} from '../storage';
import type { DemoState } from '../types';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

function cloneState(): DemoState {
  return JSON.parse(JSON.stringify(createInitialDemoState())) as DemoState;
}

function wrapV2(data: unknown): string {
  return JSON.stringify({
    schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
    savedAt: '2026-12-10T15:00:00Z',
    data,
  });
}

function assertCorruptedWithoutOverwrite(mutated: unknown) {
  expect(validateDemoStateStructure(mutated)).toBe(false);

  const raw = wrapV2(mutated);
  const storage = createMemoryStorage({ [DEMO_STORAGE_KEY]: raw });
  const loaded = loadVersionedDemoState(storage);

  expect(loaded.status).toBe('corrupted');
  expect(loaded.canPersist).toBe(false);
  // Jamais sobrescrever dados inválidos no localStorage
  expect(storage.getItem(DEMO_STORAGE_KEY)).toBe(raw);
}

describe('REC-F1-COR-01.1 (Correção B) — Validação estrutural e referencial profunda do armazenamento local', () => {
  it('aceita estado sintético válido, preserva campos opcionais ausentes e migra v1 com backup', () => {
    const valid = cloneState();
    // Remover campos opcionais válidos para garantir que não sejam rejeitados indevidamente
    valid.cobrancas = valid.cobrancas.map((c) => {
      const copy = { ...c };
      delete copy.planoId;
      return copy;
    });
    valid.pagamentos = valid.pagamentos.map((p) => {
      const copy = { ...p };
      if (copy.meioPagamento === 'pix' || copy.meioPagamento === 'dinheiro') {
        delete copy.adquirenteId;
      }
      return copy;
    });
    valid.solicitacoes = valid.solicitacoes.map((s) => {
      const copy = { ...s };
      delete copy.beneficiarioPessoaId;
      return copy;
    });

    expect(validateDemoStateStructure(valid)).toBe(true);

    // Migração v1 sem envelope
    const rawV1 = JSON.stringify(valid);
    const storage = createMemoryStorage({ [DEMO_STORAGE_KEY]: rawV1 });
    const migrated = loadVersionedDemoState(storage, {
      nowIso: '2026-12-10T16:00:00Z',
    });
    expect(migrated.status).toBe('migrated');
    expect(migrated.canPersist).toBe(true);
    expect(storage.getItem(DEMO_STORAGE_BACKUP_KEY)).toBe(rawV1);
  });

  it('rejeita registros nulos dentro de coleções essenciais sem sobrescrever o storage', () => {
    const s1 = cloneState();
    (s1.pessoas as unknown[]).push(null);
    assertCorruptedWithoutOverwrite(s1);

    const s2 = cloneState();
    (s2.pagamentos as unknown[]).push(null);
    assertCorruptedWithoutOverwrite(s2);

    const s3 = cloneState();
    (s3.documentos as unknown[]).push(null);
    assertCorruptedWithoutOverwrite(s3);

    const s4 = cloneState();
    (s4.solicitacoes as unknown[]).push(null);
    assertCorruptedWithoutOverwrite(s4);
  });

  it('rejeita identificadores ausentes ou duplicados sem sobrescrever o storage', () => {
    // ID vazio em pessoa
    const missingId = cloneState();
    missingId.pessoas[0].id = '   ';
    assertCorruptedWithoutOverwrite(missingId);

    // ID duplicado em pessoas
    const dupPessoa = cloneState();
    dupPessoa.pessoas.push({ ...dupPessoa.pessoas[0] });
    assertCorruptedWithoutOverwrite(dupPessoa);

    // ID duplicado em parcelas
    const dupParcela = cloneState();
    dupParcela.parcelas.push({ ...dupParcela.parcelas[0] });
    assertCorruptedWithoutOverwrite(dupParcela);

    // Token duplicado em solicitações
    const dupToken = cloneState();
    if (dupToken.solicitacoes.length >= 2) {
      dupToken.solicitacoes[1].tokenSeguro = dupToken.solicitacoes[0].tokenSeguro;
      assertCorruptedWithoutOverwrite(dupToken);
    }
  });

  it('rejeita campos obrigatórios inválidos (valores monetários, enums, titularidade PF XOR e numeração de parcelas)', () => {
    // Pagamento com valor abaixo de R$ 0,01
    const tinyValor = cloneState();
    tinyValor.pagamentos[0].valorBruto = 0.004;
    assertCorruptedWithoutOverwrite(tinyValor);

    // Parcela com valor negativo
    const negParcela = cloneState();
    negParcela.parcelas[0].valorPrevisto = -10;
    assertCorruptedWithoutOverwrite(negParcela);

    // Parcela com numero > totalParcelas
    const badParcelaNum = cloneState();
    badParcelaNum.parcelas[0].numero = badParcelaNum.parcelas[0].totalParcelas + 1;
    assertCorruptedWithoutOverwrite(badParcelaNum);

    // Meio de pagamento fora do domínio
    const badMeio = cloneState();
    (badMeio.pagamentos[0] as unknown as Record<string, unknown>).meioPagamento = 'cripto';
    assertCorruptedWithoutOverwrite(badMeio);

    // Violação de titularidade exclusiva PF do PrestadorEmissor
    const badEmissor = cloneState();
    (badEmissor.emissor as unknown as Record<string, unknown>).entidadeJuridicaId =
      'pj_invalida';
    assertCorruptedWithoutOverwrite(badEmissor);
  });

  it('rejeita referências obrigatórias inexistentes em executante, emissor, cobranças, parcelas, pagamentos, alocações, liquidações, eventos, documentos e solicitações', () => {
    const badExec = cloneState();
    badExec.executante.pessoaId = 'pes_inexistente';
    assertCorruptedWithoutOverwrite(badExec);

    const badEmissor = cloneState();
    badEmissor.emissor.pessoaId = 'pes_inexistente';
    assertCorruptedWithoutOverwrite(badEmissor);

    const badCob = cloneState();
    badCob.cobrancas[0].beneficiarioPessoaId = 'pes_inexistente';
    assertCorruptedWithoutOverwrite(badCob);

    const badPar = cloneState();
    badPar.parcelas[0].cobrancaId = 'cob_inexistente';
    assertCorruptedWithoutOverwrite(badPar);

    const badPag = cloneState();
    badPag.pagamentos[0].pagadorPessoaId = 'pes_inexistente';
    assertCorruptedWithoutOverwrite(badPag);

    const badPagAdq = cloneState();
    badPagAdq.pagamentos[0].adquirenteId = 'adq_inexistente';
    assertCorruptedWithoutOverwrite(badPagAdq);

    const badAloc = cloneState();
    badAloc.alocacoes[0].parcelaId = 'par_inexistente';
    assertCorruptedWithoutOverwrite(badAloc);

    const badLiq = cloneState();
    badLiq.liquidacoes[0].pagamentoId = 'pag_inexistente';
    assertCorruptedWithoutOverwrite(badLiq);

    const badEvFin = cloneState();
    badEvFin.eventosFinanceiros[0].pagamentoId = 'pag_inexistente';
    assertCorruptedWithoutOverwrite(badEvFin);

    const badDoc = cloneState();
    badDoc.documentos[0].pagamentoId = 'pag_inexistente';
    assertCorruptedWithoutOverwrite(badDoc);

    const badSol = cloneState();
    badSol.solicitacoes[0].beneficiarioPessoaId = 'pes_inexistente';
    assertCorruptedWithoutOverwrite(badSol);
  });

  it('rejeita inconsistências cruzadas entre Documento, Pagamento, Alocação e EventoFinanceiro', () => {
    // EventoFinanceiro apontando para liquidação de outro pagamento
    const crossEvFin = cloneState();
    const evWithLiq = crossEvFin.eventosFinanceiros.find((e) => e.liquidacaoId);
    const otherLiq = evWithLiq
      ? crossEvFin.liquidacoes.find((l) => l.pagamentoId !== evWithLiq.pagamentoId)
      : undefined;
    expect(evWithLiq).toBeDefined();
    expect(otherLiq).toBeDefined();
    evWithLiq!.liquidacaoId = otherLiq!.id;
    assertCorruptedWithoutOverwrite(crossEvFin);

    // Documento com pagadorPessoaId diferente do Pagamento vinculado
    const crossDocPagador = cloneState();
    const doc0 = crossDocPagador.documentos[0];
    const outroPagador = crossDocPagador.pessoas.find(
      (p) => p.id !== doc0.pagadorPessoaId
    )!;
    doc0.pagadorPessoaId = outroPagador.id;
    assertCorruptedWithoutOverwrite(crossDocPagador);

    // Documento com beneficiarioPessoaId incompatível com a cobrança da alocação ativa do pagamento
    const crossDocBen = cloneState();
    const docBen = crossDocBen.documentos[0];
    const outroBen = crossDocBen.pessoas.find(
      (p) => p.id !== docBen.beneficiarioPessoaId
    )!;
    docBen.beneficiarioPessoaId = outroBen.id;
    assertCorruptedWithoutOverwrite(crossDocBen);
  });
});
