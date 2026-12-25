"use client";

import { createContext, useContext, useMemo } from "react";

import type { TripAccess } from "@/lib/trip-access";
import type { Person, Profile, TripMembers } from "@/lib/types";

type TripContextValue = TripAccess & {
  tripId: string;
  /** Owner and guests: me first, the owner last, other guests in between */
  people: Person[];
};

const TripContext = createContext<TripContextValue | null>(null);

export function useTrip() {
  const ctx = useContext(TripContext);
  if (!ctx) throw new Error("useTrip must be used inside <TripProvider>");
  return ctx;
}

function toPeople({ owner, guests }: TripMembers, myId: string): Person[] {
  const toPerson = (p: Profile): Person => ({
    key: p.id,
    name: p.name,
    color: p.color,
    isMe: p.id === myId,
    isOwner: p.id === owner.id,
  });
  const me = [owner, ...guests].filter((p) => p.id === myId);
  const otherGuests = guests.filter((p) => p.id !== myId);
  const ownerLast = owner.id === myId ? [] : [owner];
  return [...me, ...otherGuests, ...ownerLast].map(toPerson);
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

  const people = useMemo(
    () => toPeople(members, profile.id),
    [members, profile.id],
  );

  const value: TripContextValue = {
    ...access,
    tripId: trip.id,
    people,
  };

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}
