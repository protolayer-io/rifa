import { RaffleApp } from "@/components/RaffleApp";
import { RaffleComingSoon } from "@/components/RaffleComingSoon";
import { getConfig } from "@/lib/config";
import { getDb } from "@/lib/db";
import { listImages } from "@/lib/images";
import { getStory } from "@/lib/story";
import { getDraw, isDrawToday, isSalesClosedByDraw } from "@/lib/draw";
import { listPaymentMethods } from "@/lib/payment-methods";
import { isTransferEnabled } from "@/lib/transfers";
import { listUpdates } from "@/lib/updates";
import { getDonationSettings } from "@/lib/donations";
import { getGoal, getRaisedCents } from "@/lib/goal";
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
  const draw = getDraw(getDb());
  return (
    <RaffleApp
      raffleName={raffle.raffleName}
      raffleDescription={raffle.raffleDescription}
      shareUrl={getConfig().appBaseUrl ?? null}
      images={listImages(getDb())}
      story={getStory(getDb())}
      draw={draw}
      isSalesClosed={isSalesClosedByDraw(draw)}
      isDrawToday={isDrawToday(draw)}
      paymentMethods={listPaymentMethods(getDb())}
      isTransferEnabled={isTransferEnabled(getDb())}
      updates={listUpdates(getDb())}
      isDonationEnabled={getDonationSettings(getDb()).enabled}
      goal={getGoal(getDb())}
      raisedCents={getRaisedCents(getDb())}
      startNumber={raffle.startNumber}
      totalNumbers={raffle.totalNumbers}
      unitPriceCents={raffle.unitPriceCents}
      reservationMinutes={raffle.reservationMinutes}
      maxNumbersPerOrder={raffle.maxNumbersPerOrder}
      initialOrderId={parseOrderIdParam(order)}
    />
  );
}
