import { RaffleApp } from "@/components/RaffleApp";
import { RaffleComingSoon } from "@/components/RaffleComingSoon";
import { getConfig } from "@/lib/config";
import { parseOrderIdParam } from "@/lib/order-id";
import { currentRaffleName, getPublishedRaffle } from "@/lib/raffle";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const raffle = getPublishedRaffle();
  if (!raffle) return <RaffleComingSoon raffleName={currentRaffleName()} />;
  const { order } = await searchParams;
  return (
    <RaffleApp
      raffleName={raffle.raffleName}
      raffleDescription={raffle.raffleDescription}
      shareUrl={getConfig().appBaseUrl ?? null}
      startNumber={raffle.startNumber}
      totalNumbers={raffle.totalNumbers}
      unitPriceCents={raffle.unitPriceCents}
      reservationMinutes={raffle.reservationMinutes}
      maxNumbersPerOrder={raffle.maxNumbersPerOrder}
      initialOrderId={parseOrderIdParam(order)}
    />
  );
}
