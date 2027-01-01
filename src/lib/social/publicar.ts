/* Publicación de una imagen con texto en la página de Facebook y en el perfil
   de LinkedIn. Portado de jgonzalez.app (lib/facebook.js y lib/linkedin.js).
   El token de LinkedIn dura ~60 días: se renueva en /api/linkedin/setup. */

const GRAPH_API = "https://graph.facebook.com/v21.0";
const LI_VERSION = "202601";
// LinkedIn trata estos caracteres como formato: si van literales se escapan.
const RESERVADOS = /[\\{}@[\]()<>#*_~|]/g;

export const VARIABLES_REDES = [
  "FB_PAGE_ID",
  "FB_PAGE_ACCESS_TOKEN",
  "LINKEDIN_PERSON_URN",
  "LINKEDIN_ACCESS_TOKEN",
] as const;

/** Escapa el texto sin tocar las URL, para que LinkedIn las reconozca. */
export function escaparPreservandoUrls(texto: string): string {
  return texto
    .split(/(https?:\/\/[^\s]+)/g)
    .map((parte, i) => (i % 2 === 1 ? parte : parte.replace(RESERVADOS, (c) => `\\${c}`)))
    .join("");
}

export async function publicarEnFacebook(caption: string, imagenUrl: string): Promise<void> {
  const res = await fetch(`${GRAPH_API}/${process.env.FB_PAGE_ID}/photos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: imagenUrl, caption, access_token: process.env.FB_PAGE_ACCESS_TOKEN }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error?.message || `Facebook respondió ${res.status}`);
  }
}

export async function publicarEnLinkedIn(caption: string, imagenUrl: string): Promise<void> {
  const autor = process.env.LINKEDIN_PERSON_URN;
  const cabeceras = {
    Authorization: `Bearer ${process.env.LINKEDIN_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
    "LinkedIn-Version": LI_VERSION,
    "X-Restli-Protocol-Version": "2.0.0",
  };

  const inicio = await fetch("https://api.linkedin.com/rest/images?action=initializeUpload", {
    method: "POST",
    headers: cabeceras,
    body: JSON.stringify({ initializeUploadRequest: { owner: autor } }),
  });
  const datos = await inicio.json().catch(() => ({}));
  if (!inicio.ok) throw new Error(datos?.message || `LinkedIn respondió ${inicio.status} al iniciar la imagen`);

  const imagen = await fetch(imagenUrl);
  if (!imagen.ok) throw new Error(`No se pudo leer la imagen (${imagen.status})`);
  const subida = await fetch(datos.value.uploadUrl, {
    method: "PUT",
    headers: { Authorization: cabeceras.Authorization },
    body: Buffer.from(await imagen.arrayBuffer()),
  });
  if (!subida.ok) throw new Error(`LinkedIn respondió ${subida.status} al subir la imagen`);

  const res = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: cabeceras,
    body: JSON.stringify({
      author: autor,
      commentary: escaparPreservandoUrls(caption),
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      content: { media: { title: "Alfia", id: datos.value.image } },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    }),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error?.message || `LinkedIn respondió ${res.status}`);
  }
}
