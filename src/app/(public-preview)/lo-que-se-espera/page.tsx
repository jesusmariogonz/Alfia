import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";

export default function LoQueSeEsperaPage() {
  return (
    <PulsoReportPage
      titulo="Lo que se espera esta semana"
      descripcion="Proyecciones verificables para la semana que arranca, contrastables después contra lo que realmente pasó."
      tipo="lo_que_se_espera"
      campos={[
        { clave: "bajada", etiqueta: "Resumen" },
        { clave: "proyecciones", etiqueta: "Proyecciones" },
        { clave: "conceptoTitulo", etiqueta: "Concepto de la semana" },
        { clave: "conceptoTexto", etiqueta: "" },
        { clave: "cierre", etiqueta: "" },
        { clave: "fuentesDatos", etiqueta: "Fuentes de datos" },
      ]}
    />
  );
}
