// Supabase Edge Function: validate-roster
// Server-side roster coverage validation endpoint for Datastraw RosterFlow.
// Deploy with: supabase functions deploy validate-roster

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { rosterId } = await req.json();
    if (!rosterId) {
      return new Response(JSON.stringify({ error: "rosterId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const [
      { data: roster },
      { data: entries },
      { data: assignments },
      { data: processes },
      { data: brands },
      { data: rules },
      { data: holidays },
      { data: leaves },
    ] = await Promise.all([
      supabase.from("rosters").select("*").eq("id", rosterId).single(),
      supabase.from("roster_entries").select("*").eq("roster_id", rosterId),
      supabase.from("roster_entry_assignments").select("*").eq("roster_id", rosterId),
      supabase.from("processes").select("*").eq("is_active", true),
      supabase.from("brands").select("*").eq("is_active", true),
      supabase.from("operating_rules").select("*"),
      supabase.from("public_holidays").select("*"),
      supabase.from("leave_requests").select("*").eq("status", "approved"),
    ]);

    if (!roster) {
      return new Response(JSON.stringify({ error: "Roster not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const brandMap = new Map((brands ?? []).map((b) => [b.id, b]));
    const ruleMap = new Map((rules ?? []).map((r) => [`${r.brand_id}:${r.process_id}`, r]));
    const holidayByDate = new Map<string, typeof holidays>();
    for (const h of holidays ?? []) {
      const list = holidayByDate.get(h.holiday_date) ?? [];
      list.push(h);
      holidayByDate.set(h.holiday_date, list);
    }

    const daysInMonth = new Date(roster.year, roster.month, 0).getDate();
    const conflicts: Record<string, unknown>[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${roster.year}-${String(roster.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const dayShort = DAY_NAMES[new Date(`${dateStr}T00:00:00Z`).getUTCDay()];
      const dayHolidays = holidayByDate.get(dateStr) ?? [];

      for (const proc of processes ?? []) {
        const brand = brandMap.get(proc.brand_id);
        if (!brand) continue;
        if (roster.scope_type === "pod" && roster.pod_id && brand.pod_id !== roster.pod_id) continue;

        const rule = ruleMap.get(`${proc.brand_id}:${proc.id}`);
        const opDays = rule?.operating_days ?? brand.operating_days ?? [];
        const requiredByDay = opDays.includes(dayShort);
        const applicableHoliday = dayHolidays.find(
          (h) => h.applies_to_all_brands || (h.brand_ids ?? []).includes(brand.id)
        );
        const holidayOff = Boolean(applicableHoliday && (rule?.holiday_rule ?? "off") === "off");
        if (!requiredByDay || holidayOff) continue;

        const assignedCount = (assignments ?? []).filter(
          (a) => a.entry_date === dateStr && a.brand_id === brand.id && a.process_id === proc.id
        ).length;

        if (assignedCount < proc.min_staffing) {
          conflicts.push({
            id: `CNF-${rosterId}-${dateStr}-${proc.id}`,
            roster_id: rosterId,
            conflict_date: dateStr,
            brand_id: brand.id,
            process_id: proc.id,
            employee_id: null,
            conflict_type: assignedCount === 0 ? "no_employee_available" : "insufficient_staffing",
            severity: "critical",
            explanation: `${brand.name} (${proc.code}) requires ${proc.min_staffing} staff on ${dateStr}, but only ${assignedCount} assigned.`,
            suggested_resolution: "Assign an eligible cross-trained backup employee from the same pod.",
            status: "open",
          });
        }
      }

      // Leave overlap check
      for (const entry of (entries ?? []).filter((e) => e.entry_date === dateStr && e.status === "WORKING")) {
        const onLeave = (leaves ?? []).find(
          (l) => l.employee_id === entry.employee_id && l.start_date <= dateStr && l.end_date >= dateStr
        );
        if (onLeave) {
          conflicts.push({
            id: `CNF-${rosterId}-${dateStr}-LV-${entry.employee_id}`,
            roster_id: rosterId,
            conflict_date: dateStr,
            employee_id: entry.employee_id,
            conflict_type: "assigned_on_leave",
            severity: "critical",
            explanation: `Employee ${entry.employee_id} is scheduled WORKING on ${dateStr} despite approved ${onLeave.leave_type}.`,
            suggested_resolution: "Move employee to LEAVE/COMP-OFF and assign a backup.",
            status: "open",
          });
        }
      }
    }

    return new Response(
      JSON.stringify({ rosterId, validatedAt: new Date().toISOString(), conflictCount: conflicts.length, conflicts }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
