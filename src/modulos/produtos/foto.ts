import { ambiente } from '../../servicos/ambiente';
import { ErroApp } from '../../servicos/mensagens-erro';
import { rpc, tokenAtual } from '../../servicos/supabase';

/**
 * Fotos de produto (RF-09, 18.4): reduzidas no aparelho (lado maior 1000 px, WebP 0,78; miniatura
 * quadrada de 240 px). Redesenhar no canvas também remove a localização GPS (13.4). Uma foto por vez,
 * liberando a memória no fim. O Safari pode não gerar WebP: confere o tipo e usa JPEG.
 */
const TIPOS_ACEITOS = ['image/jpeg', 'image/png', 'image/webp'];

export interface FotoReduzida { imagem: Blob; miniatura: Blob; extensao: 'webp' | 'jpg' }

function paraBlob(canvas: HTMLCanvasElement, tipo: string, qualidade: number): Promise<Blob | null> {
  return new Promise((resolver) => { canvas.toBlob(resolver, tipo, qualidade); });
}

async function codificar(canvas: HTMLCanvasElement, preferirJpeg: boolean): Promise<{ blob: Blob; extensao: 'webp' | 'jpg' }> {
  if (!preferirJpeg) {
    const webp = await paraBlob(canvas, 'image/webp', 0.78);
    if (webp?.type === 'image/webp') return { blob: webp, extensao: 'webp' };
  }
  const jpeg = await paraBlob(canvas, 'image/jpeg', 0.8);
  if (!jpeg) throw new ErroApp('FOTO_FORMATO');
  return { blob: jpeg, extensao: 'jpg' };
}

export async function reduzirFoto(arquivo: File): Promise<FotoReduzida> {
  if (!TIPOS_ACEITOS.includes(arquivo.type)) throw new ErroApp('FOTO_FORMATO');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch {
    throw new ErroApp('FOTO_FORMATO');
  }
  const canvas = document.createElement('canvas');
  try {
    const escala = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ErroApp('FOTO_FORMATO');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const grande = await codificar(canvas, false);

    const lado = Math.min(bitmap.width, bitmap.height);
    canvas.width = 240;
    canvas.height = 240;
    ctx.drawImage(bitmap, (bitmap.width - lado) / 2, (bitmap.height - lado) / 2, lado, lado, 0, 0, 240, 240);
    const mini = await codificar(canvas, grande.extensao === 'jpg');
    return { imagem: grande.blob, miniatura: mini.blob, extensao: grande.extensao };
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function enviarArquivo(caminho: string, blob: Blob, sinal?: AbortSignal): Promise<void> {
  const token = await tokenAtual();
  let resposta: Response;
  try {
    resposta = await fetch(`${ambiente.supabaseUrl}/storage/v1/object/produtos/${caminho}`, {
      method: 'POST',
      headers: {
        apikey: ambiente.supabaseChave,
        Authorization: `Bearer ${token ?? ''}`,
        'content-type': blob.type,
        'cache-control': 'max-age=31536000',
        'x-upsert': 'false',
      },
      body: blob,
      signal: sinal ?? null,
    });
  } catch (e) {
    throw new ErroApp('FOTO_FALHOU', (e as Error).message);
  }
  if (!resposta.ok) throw new ErroApp('FOTO_FALHOU', `envio ${String(resposta.status)}`);
}

/**
 * Envia a foto e a miniatura com nome novo, e só depois grava os caminhos no produto. Cada tentativa
 * usa arquivos novos, então cada tentativa tem a sua própria chave.
 */
export async function enviarFoto(produtoId: string, foto: FotoReduzida, sinal?: AbortSignal): Promise<void> {
  const nome = crypto.randomUUID();
  const imagem = `${produtoId}/${nome}.${foto.extensao}`;
  const miniatura = `${produtoId}/${nome}-mini.${foto.extensao}`;
  await enviarArquivo(imagem, foto.imagem, sinal);
  await enviarArquivo(miniatura, foto.miniatura, sinal);
  await rpc('definir_imagem_produto', { p_chave: crypto.randomUUID(), p_id: produtoId, p_imagem: imagem, p_miniatura: miniatura });
}

export function enderecoFoto(caminho: string): string {
  return `${ambiente.supabaseUrl}/storage/v1/object/public/produtos/${caminho}`;
}
