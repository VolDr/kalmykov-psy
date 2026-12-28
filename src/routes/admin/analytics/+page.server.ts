import { requireAuth } from '#lib/server/protected.js';
import { aiReport, stages } from '#lib/server/aiReport.js';
import type { PageServerLoad } from './$types';
import { desc, sql, count, inArray, and } from 'drizzle-orm';
import { analyticsEvents } from '../../../db/schema';
import { db } from '../../..';

export const load: PageServerLoad = async (event) => {
	requireAuth(event);
	const rows = await db
		.select({
			goal: analyticsEvents.goal,
			page: analyticsEvents.page,
			visit: sql<string | null>`${analyticsEvents.params}->>'aiVisit'`,
			source: sql<string | null>`${analyticsEvents.params}->>'source'`
		})
		.from(analyticsEvents)
		.where(
			and(
				inArray(analyticsEvents.goal, [...stages]),
				sql`${analyticsEvents.createdAt} >= now() - interval '30 days'`,
				sql`${analyticsEvents.params}->>'aiVisit' is not null`
			)
		);
	const topGoals = await db
		.select({
			goal: analyticsEvents.goal,
			total: count()
		})
		.from(analyticsEvents)
		.groupBy(analyticsEvents.goal)
		.orderBy(desc(count()));

	const recent = await db
		.select()
		.from(analyticsEvents)
		.orderBy(desc(analyticsEvents.createdAt))
		.limit(50);

	const byDay = await db.execute(sql`
    select
      date_trunc('day', created_at) as day,
      goal,
      count(*)::int as total
    from analytics_events
    where created_at > now() - interval '7 days'
    group by 1, 2
    order by 1
  `);

	return { topGoals, recent, byDay: byDay.rows, ai: aiReport(rows) };
};
