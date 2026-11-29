// Configuração do Chamados TI.
export const CONFIG = {
  // Quem digita só "eduardo" no login entra como eduardo@chamadosti.app.
  dominioLogin: 'chamadosti.app',
  // Banco no Supabase. A chave publicável é feita para ficar no app:
  // o que cada pessoa pode ver e mudar é decidido pelas regras do banco, não por ela.
  supabase: {
    url: 'https://bftfybqbczlazmpjveqe.supabase.co',
    chave: 'sb_publishable_FWj90Fe3bvYkFkaXmH3xkQ_b8STCAjs',
  },
  // Anexos: até 10 MB por arquivo (o banco também limita).
  anexoMaxBytes: 10 * 1024 * 1024,
};
