
import { countPushSubscriptions, isPushReady } from "@/services/push.service.ts"
import { userAuth, requirePermission } from "@/middlewares/auth.middleware.ts"
import { getCurrentWeekDoc, getCurrentWeekOverride } from "@/util/weeks.ts"
import { getAnnouncementText } from "@/models/Announcement.ts"
import Week from "@/models/Week.ts"
import { scraper } from "@/index.ts"

import { Router } from 'express'
const router = Router()

router.get('/', userAuth, requirePermission('admin'), async (_req, res) => {
    res.render("admin/index", {
        pushReady: isPushReady(),
        pushSubs: await countPushSubscriptions(),
        announcement: await getAnnouncementText(),
        currentWeek: (await getCurrentWeekDoc())?.id ?? "0",
        edupageWeek: scraper?.currentWeek ?? "0",
        weekOverride: await getCurrentWeekOverride(),
        weeks: await Week.find().select('id dateFrom -_id').sort({ dateFrom: -1 }).lean()
    })
})

export default router
