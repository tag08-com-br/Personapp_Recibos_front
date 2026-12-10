import type { Pessoa } from './types';

/**
 * Catálogo explícito e fechado dos CPFs sintéticos presentes no seed demonstrativo.
 *
 * Regra de segurança e honestidade (AUD-A03):
 * - Nunca liberar prefixos genéricos (como qualquer CPF iniciado em "000").
 * - A validação rigorosa de produção exige dígitos verificadores oficiais da RFB.
 * - O modo demonstrativo reconhece exclusivamente os CPFs sintéticos catalogados abaixo,
 *   classificando-os explicitamente como 'valid_demo_synthetic'.
 */
export const DEMO_SYNTHETIC_CPF_REGISTRY: ReadonlySet<string> = new Set([
  '00011122200', // Dra. Clara Nogueira (Perfil Demo)
  '00022233311', // Marina Azevedo
  '00022233322', // Roberto Azevedo
  '00033344433', // Lucas Mendes
  '00044455544', // Beatriz Farias
  '00055566655', // Helena Duarte
  '00066677766', // Gabriel Nogueira
  '00077788877', // Fernanda Lima
  '00088899988', // Daniela Costa
  '00099911199', // Rafael Tavares
  '00012134356', // Camila Rocha (Solicitação demo)
  '00012134301', // Sônia Rocha (Solicitação demo)
  '00031241510', // André Oliveira (Importação demo)
  '00045678912', // Sofia Carvalho (Importação demo)
  '00090180277', // Lucas Mendes homônimo (Importação demo)
  '00051261388', // Patrícia Vieira (Importação demo)
]);

export type CpfValidationClassification =
  | 'valid_official'
  | 'valid_demo_synthetic'
  | 'invalid_format'
  | 'invalid_check_digits';

export interface CpfValidationResult {
  valid: boolean;
  normalized: string;
  formatted: string;
  classification: CpfValidationClassification;
  error?: string;
}

export interface CpfValidationOptions {
  /**
   * Quando false (padrão rigoroso), exige dígitos verificadores oficiais.
   * Quando true, além de CPFs oficiais válidos, reconhece apenas o catálogo
   * fechado DEMO_SYNTHETIC_CPF_REGISTRY — nunca aceitando prefixos genéricos.
   */
  allowKnownDemoSynthetic?: boolean;
}

export function normalizeCpf(value: string): string {
  return value.replace(/\D/g, '');
}

export function formatCpf(value: string): string {
  const digits = normalizeCpf(value);
  if (digits.length !== 11) {
    return value.trim();
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

export function isValidCpfFormat(value: string): boolean {
  const digits = normalizeCpf(value);
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;
  return true;
}

export function isValidCpfCheckDigits(value: string): boolean {
  const digits = normalizeCpf(value);
  if (!isValidCpfFormat(digits)) return false;

  let sum1 = 0;
  for (let i = 0; i < 9; i += 1) {
    sum1 += Number(digits[i]) * (10 - i);
  }
  const rem1 = (sum1 * 10) % 11;
  const dv1 = rem1 === 10 ? 0 : rem1;
  if (dv1 !== Number(digits[9])) return false;

  let sum2 = 0;
  for (let i = 0; i < 10; i += 1) {
    sum2 += Number(digits[i]) * (11 - i);
  }
  const rem2 = (sum2 * 10) % 11;
  const dv2 = rem2 === 10 ? 0 : rem2;
  return dv2 === Number(digits[10]);
}

export function isKnownDemoSyntheticCpf(value: string): boolean {
  const digits = normalizeCpf(value);
  return DEMO_SYNTHETIC_CPF_REGISTRY.has(digits);
}

export function validateCpf(
  value: string,
  options: CpfValidationOptions = {}
): CpfValidationResult {
  const normalized = normalizeCpf(value);
  const formatted = formatCpf(normalized);

  if (!isValidCpfFormat(normalized)) {
    return {
      valid: false,
      normalized,
      formatted: value.trim(),
      classification: 'invalid_format',
      error: 'Informe um CPF com 11 dígitos válidos (não pode conter todos os dígitos iguais).',
    };
  }

  if (isValidCpfCheckDigits(normalized)) {
    return {
      valid: true,
      normalized,
      formatted,
      classification: 'valid_official',
    };
  }

  if (options.allowKnownDemoSynthetic && DEMO_SYNTHETIC_CPF_REGISTRY.has(normalized)) {
    return {
      valid: true,
      normalized,
      formatted,
      classification: 'valid_demo_synthetic',
    };
  }

  return {
    valid: false,
    normalized,
    formatted,
    classification: 'invalid_check_digits',
    error: 'CPF inválido: os dígitos verificadores não conferem.',
  };
}

export function isSameNormalizedCpf(a: string, b: string): boolean {
  const normA = normalizeCpf(a);
  const normB = normalizeCpf(b);
  return normA.length > 0 && normA === normB;
}

export function findPessoaByNormalizedCpf(
  pessoas: readonly Pessoa[],
  contaId: string,
  cpf: string
): Pessoa | undefined {
  const target = normalizeCpf(cpf);
  if (!target) return undefined;
  return pessoas.find(
    (p) => p.contaId === contaId && normalizeCpf(p.cpf) === target
  );
}
