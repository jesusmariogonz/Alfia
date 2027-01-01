import { HorizonPage } from "@/components/dashboard/horizon-page";

export default function PositionPage() {
  return (
    <HorizonPage
      horizonte="position"
      campoDiario="position"
      tituloContexto="Market Trend"
      tituloDiario="This Week"
      tituloRadar="Position Radar"
      campoRadar="position"
    />
  );
}
