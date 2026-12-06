
import { userAuth, requirePermission } from "@/middlewares/auth.middleware.ts"
import { getCurrentWeekDoc, setCurrentWeekOverride } from "@/util/weeks.ts"
import { broadcastScheduleNotify } from "@/services/notify.service.ts"
import { countPushSubscriptions } from "@/services/push.service.ts"
import Announcement from "@/models/Announcement.ts"
import { scraper } from "@/index.ts"

import { Router } from 'express'
const router = Router()

router.post(`/refreshDatabase`, userAuth, requirePermission('admin'), (_req, res) => {
    console.warn("Manual database refresh from panel")

    scraper.reparseAllWeeksInDatabase()

    res.redirect('/admin')
})

router.post(`/refreshWeeks`, userAuth, requirePermission('admin'), (_req, res) => {
    console.warn("Manual week refresh from panel")

    scraper.storeAllWeeksToDatabase()

    res.redirect('/admin')
})

router.post(`/sendTestNotification`, userAuth, requirePermission('admin'), async (_req, res) => {
    console.warn("Manual test notification sent from panel")

    const effectiveWeek = (await getCurrentWeekDoc())?.id ?? scraper.currentWeek
    const result = await broadcastScheduleNotify({
        week: effectiveWeek,
        type: "test",
        changes: [
            { day: "Pirmdiena", period: 1, from: "Subject A", to: "Subject B", class: "all", teachers: ["all"], classroom: "all" },
            { day: "Otrdiena", period: 3, from: "Subject C", to: "Subject D", class: "all", teachers: ["all"], classroom: "all" }
        ]
    })

    res.json({
        success: true,
        sent: result.pushSent,
        wsSent: result.wsSent,
        pushSubs: await countPushSubscriptions()
    })
})

router.post(`/sendSpecificTestNotification`, userAuth, requirePermission('admin'), async (req, res) => {
    const { week, clazz, type } = req.body
    console.warn("Manual test notification sent from panel")

    const result = await broadcastScheduleNotify({
        week: week,
        type,
        changes: [
            { day: "Pirmdiena", period: 1, from: "Subject A", to: "Subject B", class: String(clazz), teachers: [], classroom: "" }
        ]
    })

    res.json({
        success: true,
        sent: result.pushSent,
        wsSent: result.wsSent,
        pushSubs: await countPushSubscriptions()
    })
})

router.post(`/announcement`, userAuth, requirePermission('admin'), async (req, res) => {
    const text = String(req.body?.text ?? "").trim().slice(0, 500)

    const existing = await Announcement.findOne()
    if (existing) {
        existing.text = text
        existing.updatedAt = new Date()
        await existing.save()
    } else if (text) {
        await Announcement.create({ text })
    }

    res.redirect('/admin')
})

router.post(`/currentWeek`, userAuth, requirePermission('admin'), async (req, res) => {
    const weekId = req.body?.clear ? "" : String(req.body?.weekId ?? "")
    await setCurrentWeekOverride(weekId, scraper?.currentWeek ?? "0")

    res.redirect('/admin')
})

export default router