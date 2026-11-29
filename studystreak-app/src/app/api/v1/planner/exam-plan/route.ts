import { ApiError, unwrap, withApi } from '@/lib/api/handler';
import { dayKey, zonedToIso } from '@/lib/domain/dates';
import { userTimeZone } from '@/lib/api/user-tz';
import { buildExamPlan } from '@/lib/domain/studytools';
import { examPlanRequest } from '@/lib/validation';

/** Generates (or regenerates) an exam preparation plan as planner blocks linked to the exam. */
export const POST = withApi({ schema: examPlanRequest, rateLimit: { bucket: 'exam_plan', max: 20, windowSeconds: 600 } }, async ({ supabase, user, body }) => {
  const exam = unwrap(await supabase.from('exams').select('*').eq('id', body.exam_id).maybeSingle());
  if (!exam) throw new ApiError(404, 'Exam not found');
  const topics: string[] = exam.topics?.length ? exam.topics : [exam.title];
  const tz = await userTimeZone(supabase, user.id);
  const today = dayKey(new Date(), tz);
  const plan = buildExamPlan({ topics, examDay: exam.exam_date, today, dailyMinutes: body.daily_minutes });
  if (plan.length === 0) throw new ApiError(422, 'The exam date must be in the future');

  unwrap(await supabase.from('planner_blocks').delete().eq('exam_id', exam.id));
  const cursor = new Map<string, number>();
  const rows = plan.map((p) => {
    const start = cursor.get(p.day) ?? body.start_minute;
    cursor.set(p.day, start + p.minutes + 10);
    return {
      user_id: user.id,
      exam_id: exam.id,
      subject_id: exam.subject_id,
      title: p.title.slice(0, 120),
      kind: p.kind,
      starts_at: zonedToIso(p.day, Math.min(start, 1435), tz),
      duration_minutes: p.minutes,
    };
  });
  unwrap(await supabase.from('planner_blocks').insert(rows));
  return { created: rows.length };
});
