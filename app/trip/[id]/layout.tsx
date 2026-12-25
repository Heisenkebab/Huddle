import { redirect } from "next/navigation";

import Sidebar from "@/components/Sidebar";
import TabBar from "@/components/TabBar";
import { getTripAccess, NO_ACCESS_PATH } from "@/lib/trip-access";
import { TripProvider } from "@/lib/trip-context";

import { getTripMembers } from "./_actions/get-trip-members";

export default async function TripLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // Not signed in or no access to the trip → home page (see getTripAccess)
  const access = await getTripAccess(id);

  // After getTripAccess, so the id is valid and the user a member
  const membersResult = await getTripMembers(id);
  if (!membersResult.success) throw new Error(membersResult.error);
  // Lost access in between (e.g. removed from the trip)
  if (!membersResult.data) redirect(NO_ACCESS_PATH);

  return (
    <TripProvider access={access} members={membersResult.data}>
      <div className="min-h-dvh bg-background lg:flex">
        <Sidebar />
        <div className="min-w-0 flex-1">
          <main className="mx-auto max-w-[480px] px-4 pt-5 pb-[calc(180px+env(safe-area-inset-bottom))] lg:max-w-[920px] lg:px-10 lg:pt-10 lg:pb-16">
            {children}
          </main>
        </div>
        <TabBar />
      </div>
    </TripProvider>
  );
}
