
import { countPushSubscriptions, isPushReady } from "@/services/push.service.ts"
import { userAuth, requirePermission } from "@/middlewares/auth.middleware.ts"
import { getAnnouncementText } from "@/models/Announcement.ts"

import { Router } from 'express'
const router = Router()

router.get('/', userAuth, requirePermission('admin'), async (_req, res) => {
    res.render("admin/index", {
        pushReady: isPushReady(),
        pushSubs: await countPushSubscriptions(),
        announcement: await getAnnouncementText()
    })
})

export default router
