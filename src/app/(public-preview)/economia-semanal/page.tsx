import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";

export default function EconomiaSemanalPage() {
  return (
    <PulsoReportPage
      titulo="Lo más importante de esta semana"
      descripcion="La nota semanal de economía: qué pasó y qué significa, con la tensión real detrás del titular oficial."
      tipo="economia_semanal"
      campos={[
        { clave: "bajada", etiqueta: "Resumen" },
        { clave: "bullets", etiqueta: "Lo más relevante" },
        { clave: "panorama", etiqueta: "Panorama general" },
        { clave: "lectura", etiqueta: "Mi lectura de la semana" },
        { clave: "implicaciones", etiqueta: "Qué significa para negocios y consumidores" },
        { clave: "conceptoTitulo", etiqueta: "Concepto de la semana" },
        { clave: "conceptoTexto", etiqueta: "" },
        { clave: "ideasClave", etiqueta: "Ideas clave" },
        { clave: "fuentesDatos", etiqueta: "Fuentes de datos" },
      ]}
    />
  );
}
