import { RaffleApp } from "@/components/RaffleApp";
import { getConfig } from "@/lib/config";
import { arsToCents } from "@/lib/money";

export const dynamic = "force-dynamic";

export default function Home() {
  const config = getConfig();
  return (
    <RaffleApp
      raffleName={config.raffleName}
      totalNumbers={config.totalNumbers}
      unitPriceCents={arsToCents(config.pricePerNumberArs)}
      reservationMinutes={config.reservationMinutes}
    />
  );
}
