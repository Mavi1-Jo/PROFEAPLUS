"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import {
  approveReferralService,
  closeObservationService,
  createObservationService,
  listObservationsService,
  saveReferralDraftService,
} from "@/lib/domains/wellbeing/wellbeing-service";

async function authed() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  return { supabase, userId: user.id };
}

export async function createWellbeingObservation(input: { studentId: string; type: string; severity: string; description: string; occurredOn?: string }) {
  const { supabase, userId } = await authed();
  const r = await createObservationService(supabase, userId, input);
  revalidatePath("/app/convivencia");
  return { id: r.id };
}

export async function saveWellbeingReferralDraft(input: { id: string; referralTo: string; draft: string }) {
  const { supabase, userId } = await authed();
  await saveReferralDraftService(supabase, userId, input.id, { referralTo: input.referralTo, draft: input.draft });
  revalidatePath("/app/convivencia");
}

/** `teacherApproved` debe ser exactamente true (confirmacion explicita del docente en la UI). */
export async function approveWellbeingReferral(input: { id: string; teacherApproved: boolean }) {
  const { supabase, userId } = await authed();
  await approveReferralService(supabase, userId, input.id, input.teacherApproved);
  revalidatePath("/app/convivencia");
}

export async function closeWellbeingObservation(id: string) {
  const { supabase, userId } = await authed();
  await closeObservationService(supabase, userId, id);
  revalidatePath("/app/convivencia");
}

export async function getWellbeingObservations(studentId?: string) {
  const { supabase, userId } = await authed();
  return listObservationsService(supabase, userId, studentId);
}
