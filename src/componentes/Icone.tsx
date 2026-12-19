/** Ícones em SVG embutido, sempre acompanhados de texto visível (5.1). */
const caminhos = {
  inicio: 'M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  ajustes: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8.6 4a8.6 8.6 0 0 0-.1-1.3l2-1.6-2-3.4-2.4 1a8 8 0 0 0-2.2-1.3L15.5 3h-4l-.4 2.4a8 8 0 0 0-2.2 1.3l-2.4-1-2 3.4 2 1.6a8.6 8.6 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-1a8 8 0 0 0 2.2 1.3l.4 2.4h4l.4-2.4a8 8 0 0 0 2.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3z',
  diagnostico: 'M3 12h4l3-8 4 16 3-8h4',
  sair: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h11',
  clientes: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a6 6 0 0 0-4-5.6',
  produtos: 'M6 3h12l3 6-9 12L3 9zM3 9h18M9 3l3 6 3-6M12 9v12',
  receber: 'M3 7h18v12H3zM3 11h18M7 15h4',
  mais: 'M5 12h.01M12 12h.01M19 12h.01',
  nova: 'M12 5v14M5 12h14',
  vendas: 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5',
  financeiro: 'M12 2c1.3 0 2.6 0 3.8.1M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0z',
  relatorios: 'M19 11H5m14 0a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2m14 0V9a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2M19 11H5',
  ajuda: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01',
  olho: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  olhoFechado: 'M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.5M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7a10 10 0 0 0 5.4-1.6',
} as const;

export type NomeIcone = keyof typeof caminhos;

export function Icone({ nome, tamanho = 24, className }: { nome: NomeIcone; tamanho?: number; className?: string }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      <path d={caminhos[nome]} />
    </svg>
  );
}
