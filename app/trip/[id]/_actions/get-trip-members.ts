"use server";

import { isTripId } from "@/lib/supabase";
import { createClient } from "@/lib/supabase/server";
import type { TripMembers } from "@/lib/types";
import { ActionResult } from "@/types/action-result";

/** Null when the trip doesn't exist or the user isn't a member (RLS hides it) */
export type GetTripMembersResult = ActionResult<TripMembers | null>;

export async function getTripMembers(
  tripId: string,
): Promise<GetTripMembersResult> {
  // Not a trip id → no such trip, instead of a PostgREST error
  if (!isTripId(tripId)) return { success: true, data: null };

  try {
    const supabase = await createClient();

    // trip has two paths to profile (owner_id and guest_trip), so the owner
    // embed names its foreign key
    const { data, error } = await supabase
      .from("trip")
      .select(
        "owner:profile!trip_owner_id_fkey(id, name, color), guest_trip(profile(id, name, color))",
      )
      .eq("id", tripId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }

    if (!data) {
      return { success: true, data: null };
    }

    return {
      success: true,
      data: {
        owner: data.owner,
        guests: data.guest_trip.map((row) => row.profile),
      },
    };
  } catch (error) {
    console.error("getTripMembers failed:", error);
    return {
      success: false,
      error: "Failed to fetch trip members",
    };
  }
}
