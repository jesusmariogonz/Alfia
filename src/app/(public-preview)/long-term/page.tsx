import { HorizonPage } from "@/components/dashboard/horizon-page";

export default function LongTermPage() {
  return (
    <HorizonPage
      titulo="Long Term"
      descripcion="Horizonte de meses a años: el panorama de fondo, sin predicciones ni recomendaciones de compra/venta."
      campoDiario="long_term"
      tituloDiario="Structural View"
      tituloRadar="Themes to Watch"
      campoRadar="longTerm"
      tituloMensual="Thesis Changes"
    />
  );
}
