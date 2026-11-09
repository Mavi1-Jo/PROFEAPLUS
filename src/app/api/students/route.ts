import { NextResponse, NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json([], { status: 401 });
  }

  const courseId = req.nextUrl.searchParams.get("courseId");

  if (!courseId) {
    return NextResponse.json([], { status: 400 });
  }

  const { data, error } = await supabase
    .from("students")
    .select("id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status")
    .eq("course_id", courseId)
    .eq("user_id", user.id)
    .order("last_name", { ascending: true });

  if (error) {
    return NextResponse.json([], { status: 500 });
  }

  return NextResponse.json(data);
}
