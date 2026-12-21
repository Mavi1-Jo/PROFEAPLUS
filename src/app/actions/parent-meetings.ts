"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import {
  approveMinutesService,
  cancelMeetingService,
  createMeetingService,
  getMeetingDetailService,
  listMeetingsService,
  recordResponseService,
  saveMinutesDraftService,
  type MeetingResponse,
} from "@/lib/domains/meetings/meeting-service";

async function authed() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");
  return { supabase, userId: user.id };
}

export async function createParentMeeting(input: { courseId: string; title: string; scheduledAt: string }) {
  const { supabase, userId } = await authed();
  const m = await createMeetingService(supabase, userId, input);
  revalidatePath("/app/reuniones");
  return { id: m.id };
}

export async function recordParentMeetingResponse(input: { meetingId: string; studentId: string; response: MeetingResponse; note?: string }) {
  const { supabase, userId } = await authed();
  await recordResponseService(supabase, userId, input);
  revalidatePath(`/app/reuniones/${input.meetingId}`);
}

export async function saveParentMeetingMinutes(input: { meetingId: string; summary: string; agreements: unknown }) {
  const { supabase, userId } = await authed();
  await saveMinutesDraftService(supabase, userId, input);
  revalidatePath(`/app/reuniones/${input.meetingId}`);
}

/** Aprobacion docente explicita de la minuta (unica via a "realizada"). */
export async function approveParentMeetingMinutes(input: { meetingId: string; teacherApproved: boolean }) {
  const { supabase, userId } = await authed();
  await approveMinutesService(supabase, userId, input.meetingId, input.teacherApproved);
  revalidatePath(`/app/reuniones/${input.meetingId}`);
  revalidatePath("/app/reuniones");
}

export async function cancelParentMeeting(meetingId: string) {
  const { supabase, userId } = await authed();
  await cancelMeetingService(supabase, userId, meetingId);
  revalidatePath("/app/reuniones");
}

export async function getParentMeetings() {
  const { supabase, userId } = await authed();
  return listMeetingsService(supabase, userId);
}

export async function getParentMeetingDetail(meetingId: string) {
  const { supabase, userId } = await authed();
  return getMeetingDetailService(supabase, userId, meetingId);
}
