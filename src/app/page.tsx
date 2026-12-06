import { RaffleApp } from "@/components/RaffleApp";
import { getConfig } from "@/lib/config";
import { arsToCents } from "@/lib/money";
import { parseOrderIdParam } from "@/lib/order-id";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const config = getConfig();
  const { order } = await searchParams;
  return (
    <RaffleApp
      raffleName={config.raffleName}
      startNumber={config.startNumber}
      totalNumbers={config.totalNumbers}
      unitPriceCents={arsToCents(config.pricePerNumberArs)}
      reservationMinutes={config.reservationMinutes}
      maxNumbersPerOrder={config.maxNumbersPerOrder}
      initialOrderId={parseOrderIdParam(order)}
    />
  );
}
