import fs from "fs";
import path from "path";
import matter from "gray-matter";

const papersDir = path.join(process.cwd(), "content", "aqr-papers");

export type AqrPaper = {
  slug: string;
  titulo: string;
  tituloOriginal: string;
  fecha: string;
  autores: string;
  estado: string;
  pdf: string | null;
  fuenteRepo: string | null;
  resumen: string;
  hallazgos: string[];
  content: string;
};

export function getAqrPapers(): AqrPaper[] {
  if (!fs.existsSync(papersDir)) return [];
  return fs
    .readdirSync(papersDir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => {
      const slug = f.replace(/\.md$/, "");
      const raw = fs.readFileSync(path.join(papersDir, f), "utf8");
      const { data, content } = matter(raw);
      return {
        slug,
        titulo: data.titulo || slug,
        tituloOriginal: data.tituloOriginal || data.titulo || slug,
        fecha: data.fecha || "2026-01-01",
        autores: data.autores || "",
        estado: data.estado || "preprint",
        pdf: data.pdf || null,
        fuenteRepo: data.fuenteRepo || null,
        resumen: data.resumen || "",
        hallazgos: Array.isArray(data.hallazgos) ? data.hallazgos : [],
        content,
      };
    })
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
}

export function getAqrPaper(slug: string): AqrPaper | null {
  return getAqrPapers().find((p) => p.slug === slug) || null;
}
