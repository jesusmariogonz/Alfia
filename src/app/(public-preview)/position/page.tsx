import { HorizonPage } from "@/components/dashboard/horizon-page";

export default function PositionPage() {
  return (
    <HorizonPage
      titulo="Position"
      descripcion="Horizonte de semanas a meses: tesis en construcción y catalizadores a vigilar, sin predicciones ni recomendaciones de compra/venta."
      campoDiario="position"
      tituloContexto="Market Trend"
      tituloDiario="This Week"
      tituloRadar="Position Radar"
      campoRadar="position"
    />
  );
}
