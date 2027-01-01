import { HorizonPage } from "@/components/dashboard/horizon-page";

export default function SwingPage() {
  return (
    <HorizonPage
      titulo="Swing"
      descripcion="Horizonte de días a semanas: qué vigilar en el corto plazo, sin predicciones ni recomendaciones de compra/venta."
      campoDiario="swing"
      tituloContexto="Market Context"
      tituloDiario="Today's Setups"
      tituloRadar="Swing Radar"
      campoRadar="swing"
    />
  );
}
