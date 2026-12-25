"use client";

import { useLocale } from "next-intl";
import { createContext, useContext, useMemo } from "react";

import type { TripAccess } from "@/lib/trip-access";
import type { Person, Profile, TripMembers } from "@/lib/types";

type TripContextValue = TripAccess & {
  tripId: string;
  /** Owner and guests: me first, then the owner, then the other guests by name */
  people: Person[];
};

const TripContext = createContext<TripContextValue | null>(null);

export function useTrip() {
  const ctx = useContext(TripContext);
  if (!ctx) throw new Error("useTrip must be used inside <TripProvider>");
  return ctx;
}

function toPeople(
  { owner, guests }: TripMembers,
  myId: string,
  locale: string,
): Person[] {
  const toPerson = (p: Profile): Person => ({
    key: p.id,
    name: p.name,
    color: p.color,
    isMe: p.id === myId,
    isOwner: p.id === owner.id,
  });
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  const me = [owner, ...guests].filter((p) => p.id === myId);
  const ownerAfterMe = owner.id === myId ? [] : [owner];
  // Same names fall back to the id so the order stays stable
  const otherGuests = guests
    .filter((p) => p.id !== myId)
    .sort(
      (a, b) =>
        collator.compare(a.name, b.name) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  return [...me, ...ownerAfterMe, ...otherGuests].map(toPerson);
}

export function TripProvider({
  access,
  members,
  children,
}: {
  access: TripAccess;
  members: TripMembers;
  children: React.ReactNode;
}) {
  const { trip, profile } = access;
  const locale = useLocale();

  const people = useMemo(
    () => toPeople(members, profile.id, locale),
    [members, profile.id, locale],
  );

  const value: TripContextValue = {
    ...access,
    tripId: trip.id,
    people,
  };

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}
