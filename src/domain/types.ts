export type NaturezaJuridica = 'PF' | 'PJ';

export interface ContaWorkspace {
  id: string;
  nome: string;
  modoDemonstracao: true;
  dataReferencia: string; // YYYY-MM-DD
  periodoAtual: string; // YYYY-MM
  ultimoSequencialAuxiliarPorAno?: Record<string, number>;
}

export interface Pessoa {
  id: string;
  contaId: string;
  nome: string;
  cpf: string;
  cnpjCadastral?: string;
  email?: string;
  telefone?: string;
  confirmadoEm?: string;
}

export interface ProfissionalExecutante {
  id: string;
  contaId: string;
  pessoaId: string;
  tipoProfissional: string;
  conselho: string;
  numeroRegistro: string;
  ufRegistro: string;
  especialidade: string;
  codigoOcupacaoConfiguravel: string;
}

/**
 * Restrição XOR formalizada no plano:
 * - naturezaJuridica === 'PF' => pessoaId obrigatório, entidadeJuridicaId nulo.
 * - naturezaJuridica === 'PJ' => entidadeJuridicaId obrigatório, pessoaId nulo.
 * Na 1ª demonstração, apenas PF é instanciada (EntidadeJuridica permanece conceitual).
 */
export interface PrestadorEmissorPF {
  id: string;
  contaId: string;
  naturezaJuridica: 'PF';
  pessoaId: string;
  entidadeJuridicaId: null;
  inscricaoMunicipal?: string;
  elegivelReceitaSaude: boolean;
  municipio: string;
  uf: string;
  descricaoPerfilFiscal: string;
}

export interface VinculoAtuacao {
  id: string;
  contaId: string;
  profissionalExecutanteId: string;
  prestadorEmissorId: string;
  vigenciaInicio: string;
  vigenciaFim: string | null;
  papelResponsabilidade: string;
}

export interface Servico {
  id: string;
  contaId: string;
  titulo: string;
  descricaoAdministrativa: string;
  duracaoMinutos?: number;
  valorPadrao: number;
}

export interface Plano {
  id: string;
  contaId: string;
  servicoId: string;
  beneficiarioPessoaId: string;
  pagadorHabitualPessoaId: string;
  titulo: string;
  quantidadeContratada: number;
  valorContratado: number;
  periodicidade: string;
  inicioEm: string;
  corAcento: 'lavender' | 'peach' | 'sky' | 'pink' | 'sun' | 'lime';
}

export type EstadoSessao = 'agendada' | 'realizada' | 'reagendada' | 'cancelada';

export interface SessaoRealizada {
  id: string;
  contaId: string;
  planoId?: string;
  servicoId: string;
  profissionalExecutanteId: string;
  beneficiarioPessoaId: string;
  dataAtendimento: string;
  duracaoMinutos?: number;
  estadoSessao: EstadoSessao;
}

export interface Cobranca {
  id: string;
  contaId: string;
  planoId?: string;
  prestadorEmissorId: string;
  beneficiarioPessoaId: string;
  pagadorPrevistoPessoaId: string;
  descricao: string;
  valorContratado: number;
  criadaEm: string;
  origemImportacaoLoteId?: string;
}

export interface Parcela {
  id: string;
  cobrancaId: string;
  numero: number;
  totalParcelas: number;
  vencimento: string;
  valorPrevisto: number;
}

export type MeioPagamento =
  | 'pix'
  | 'cartao_credito'
  | 'cartao_debito'
  | 'transferencia'
  | 'dinheiro';

export type EstadoConfirmacaoPagamento =
  | 'nao_confirmado'
  | 'declarado_profissional'
  | 'confirmado_por_evidencia'
  | 'transacao_capturada';

export interface EventoConfirmacaoPagamento {
  id: string;
  pagamentoId: string;
  sequenciaEvento: number;
  estadoAnterior: EstadoConfirmacaoPagamento | null;
  novoEstado: EstadoConfirmacaoPagamento;
  dataEfetivaConfirmacao: string; // YYYY-MM-DD
  registradoEm: string; // ISO datetime
  usuarioResponsavel: string;
  origemConfirmacao: string;
  evidenciaRef?: string;
  justificativaRetificacao?: string;
}

export interface Pagamento {
  id: string;
  contaId: string;
  pagadorPessoaId: string;
  dataEfetiva: string; // YYYY-MM-DD (imutável)
  valorBruto: number; // imutável
  meioPagamento: MeioPagamento;
  adquirenteId?: string;
  bandeira?: string;
  parcelasCartao?: number;
  identificadorTransacao?: string;
  origemImportacaoLoteId?: string;
}

export interface AlocacaoPagamento {
  id: string;
  pagamentoId: string;
  parcelaId: string; // sempre exatamente 1 Parcela (zero polimorfismo)
  valorAlocado: number;
  dataAlocacao: string;
  estadoAlocacao: 'ativa' | 'cancelada';
}

export type EstadoLiquidacao =
  | 'nao_aplicavel'
  | 'aguardando_liquidacao'
  | 'liquidacao_futura_programada'
  | 'liquidado_confirmado'
  | 'antecipado'
  | 'liquidado_com_divergencia';

export type EstadoConciliacao =
  | 'nao_exigivel'
  | 'pendente'
  | 'conciliado'
  | 'divergente'
  | 'ajustado_com_justificativa';

export interface LiquidacaoFinanceira {
  id: string;
  pagamentoId: string;
  dataPrevista: string; // YYYY-MM-DD
  dataEfetiva?: string; // YYYY-MM-DD
  valorPrevisto: number;
  valorEfetivamenteLiquidado?: number;
  estadoLiquidacao: EstadoLiquidacao;
  estadoConciliacao: EstadoConciliacao;
  evidenciaRef?: string;
  justificativaAjuste?: string;
}

export type NaturezaEventoFinanceiro =
  | 'taxa_adquirencia'
  | 'custo_antecipacao'
  | 'ajuste_financeiro'
  | 'estorno'
  | 'chargeback'
  | 'recuperacao_chargeback'
  | 'outro_desconto_ou_credito';

export interface EventoFinanceiro {
  id: string;
  pagamentoId: string;
  liquidacaoId?: string;
  natureza: NaturezaEventoFinanceiro;
  direcao: 'debito' | 'credito';
  valor: number;
  dataEfetiva: string; // YYYY-MM-DD
  estado: 'estimado' | 'efetivado' | 'cancelado';
  referencia: string;
  origem: string;
  evidencia?: string;
  conciliado: boolean;
}

export type TipoDocumento =
  | 'recibo_auxiliar'
  | 'recibo_receita_saude'
  | 'nfse'
  | 'danfse'
  | 'comprovante_financeiro'
  | 'relatorio_contabil'
  | 'arquivo_escrituracao';

export type EstadoDocumento =
  | 'nao_preparado'
  | 'auxiliar_preparado'
  | 'auxiliar_revisado'
  | 'substituido'
  | 'cancelado_auxiliar'
  | 'referencia_registrada_sem_verificacao'
  | 'recebido_externo'
  | 'vinculado';

export interface Documento {
  id: string;
  contaId: string;
  numeroAuxiliar: string;
  tipo: TipoDocumento;
  estadoDocumento: EstadoDocumento;
  prestadorEmissorId: string;
  profissionalExecutanteId: string;
  vinculoAtuacaoId: string; // preserva o vínculo temporal da operação
  beneficiarioPessoaId: string;
  pagadorPessoaId: string;
  pagamentoId: string;
  planoId?: string;
  sessaoIds: string[];
  descricaoServico: string;
  dataPrestacao: string;
  dataPagamento: string;
  valorBruto: number;
  meioPagamento: MeioPagamento;
  criadoEm: string;
  alertaRevisao?: string;
}

export type EstadoSolicitacaoPaciente =
  | 'criada'
  | 'enviada'
  | 'email_validado_demo'
  | 'recebida'
  | 'em_revisao'
  | 'dados_confirmados'
  | 'devolvida_ajuste'
  | 'expirada'
  | 'revogada';

export interface DadosDeclaradosPaciente {
  emailVerificadoDemo: string;
  beneficiarioNome: string;
  beneficiarioCpf: string;
  beneficiarioTelefone?: string;
  pagadorIgualBeneficiario: boolean;
  pagadorNome: string;
  pagadorCpf: string;
  vinculoPagador?: string;
  periodoInformado: string;
  observacaoAdministrativa?: string;
}

export interface SolicitacaoPaciente {
  id: string;
  contaId: string;
  profissionalExecutanteId: string;
  beneficiarioPessoaId?: string;
  tokenSeguro: string;
  criadaEm: string;
  expiraEm: string;
  estadoSolicitacao: EstadoSolicitacaoPaciente;
  respondidaEm?: string;
  revogadaEm?: string;
  origemInformacao: string;
  dadosDeclarados?: DadosDeclaradosPaciente;
  historicoRevisao: {
    em: string;
    acao: string;
    responsavel: string;
    nota?: string;
  }[];
}

export interface ImportacaoLinha {
  id: string;
  linhaNumero: number;
  beneficiarioNome: string;
  beneficiarioCpf: string;
  pagadorNome: string;
  pagadorCpf: string;
  dataAtendimento: string;
  dataPagamento: string;
  valorBruto: number | null;
  meioPagamento: MeioPagamento | '';
  servicoDescricao: string;
  chaveDuplicidade: string;
  statusLinha: 'valida' | 'erro' | 'duplicada' | 'importada';
  erros: string[];
  avisoMesmoNome?: string;
}

export interface ImportacaoLote {
  id: string;
  contaId: string;
  nomeArquivo: string;
  formato: 'CSV' | 'XLSX';
  assinaturaLote: string;
  criadoEm: string;
  mapeamentoColunas: Record<string, string>;
  linhas: ImportacaoLinha[];
  importadoEm?: string;
  tentativasReimportacao: number;
}

export interface ColunasContabeisConfig {
  beneficiario: boolean;
  pagador: boolean;
  prestadorExecutante: boolean;
  servicoESessoes: boolean;
  duracaoSessoes: boolean;
  datasPrestacaoEPagamento: boolean;
  meioEAdquirente: boolean;
  bandeiraEParcelamento: boolean;
  taxasEAntecipacoes: boolean;
  liquidoPrevistoELiquidado: boolean;
  estornosEChargebacks: boolean;
  referenciaDocumento: boolean;
}

export interface PerfilContabilVersionado {
  id: string;
  chavePerfil: 'padrao' | 'dominio_prep' | 'alterdata_prep';
  nome: string;
  versao: number;
  criadoEm: string;
  formatoEntrega: 'CSV' | 'Prévia XLSX + Dossiê';
  planoContasReceita: string;
  historicoPadrao: string;
  centroCusto: string;
  regraAgrupamento: 'por_pagamento' | 'por_competencia';
  avisoHomologacao: string;
  colunas: ColunasContabeisConfig;
}

export type EstadoExportacaoFiscalDemo = 'previa_demonstrativa' | 'arquivo_demo_gerado';

export type EstadoExportacaoContabil =
  | 'arquivo_gerado'
  | 'compartilhado'
  | 'recebido_escritorio'
  | 'importado_erp'
  | 'aceito'
  | 'aceito_parcialmente'
  | 'rejeitado'
  | 'conciliado';

export interface ExportacaoItem {
  id: string;
  loteId: string;
  entidadeTipo: 'pagamento' | 'documento' | 'evento_financeiro';
  entidadeId: string;
  resultadoItem: 'incluido' | 'pendente_validacao' | 'rejeitado' | 'conciliado';
  erros: string[];
}

export interface ExportacaoLote {
  id: string;
  contaId: string;
  tipoExportacao: 'fiscal' | 'contabil';
  periodo: string;
  versaoLeiaute: string;
  perfilContabilVersaoId?: string;
  perfilContabilVersaoNumero?: number;
  perfilContabilNome?: string;
  estadoFiscalDemo?: EstadoExportacaoFiscalDemo;
  estadoContabil?: EstadoExportacaoContabil;
  criadoEm: string;
  arquivoNome: string;
  itens: ExportacaoItem[];
}

export interface ConfigAdquirente {
  id: string;
  nome: string;
  taxaDebitoPct: number;
  taxaCreditoAvistaPct: number;
  taxaCreditoParceladoPct: number;
  taxaAntecipacaoMensalPct: number;
  prazoDebitoDias: number;
  prazoCreditoDias: number;
}

export interface DemoState {
  conta: ContaWorkspace;
  pessoas: Pessoa[];
  executante: ProfissionalExecutante;
  emissor: PrestadorEmissorPF;
  vinculoAtuacao: VinculoAtuacao;
  servicos: Servico[];
  planos: Plano[];
  sessoes: SessaoRealizada[];
  cobrancas: Cobranca[];
  parcelas: Parcela[];
  pagamentos: Pagamento[];
  eventosConfirmacao: EventoConfirmacaoPagamento[];
  alocacoes: AlocacaoPagamento[];
  liquidacoes: LiquidacaoFinanceira[];
  eventosFinanceiros: EventoFinanceiro[];
  documentos: Documento[];
  solicitacoes: SolicitacaoPaciente[];
  importacaoLotes: ImportacaoLote[];
  perfisContabeis: PerfilContabilVersionado[];
  exportacaoLotes: ExportacaoLote[];
  adquirentes: ConfigAdquirente[];
}
