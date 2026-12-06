
import CurrentWeekOverride from "@/models/CurrentWeekOverride.ts"
import Week from "@/models/Week.ts"
import cache from "@/util/cache.ts"

import { scraper } from "@/index.ts"

export const TTL = 5 * 60 * 1000
const OVERRIDE_KEY = "current-week-override"

export async function getCurrentWeekOverride(): Promise<{ weekId: string; edupageWeek: string }> {
    const hit = cache.get(OVERRIDE_KEY)
    if (hit) return hit

    const doc = await CurrentWeekOverride.findOne().lean()
    const state = {
        weekId: doc?.weekId ?? "",
        edupageWeek: doc?.edupageWeek ?? ""
    }

    cache.set(OVERRIDE_KEY, state, TTL)
    return state
}

export async function setCurrentWeekOverride(weekId: string, edupageWeek: string) {
    const trimmed = weekId.trim()
    if (!trimmed) {
        await CurrentWeekOverride.deleteMany({})
        cache.invalidate(OVERRIDE_KEY)
        return
    }

    const baseline = edupageWeek && edupageWeek !== "0" ? String(edupageWeek) : ""
    await CurrentWeekOverride.updateOne(
        {},
        { $set: { weekId: trimmed, edupageWeek: baseline, updatedAt: new Date() } },
        { upsert: true }
    )
    cache.invalidate(OVERRIDE_KEY)
}

export async function syncCurrentWeekOverride(edupageWeek: string) {
    const current = String(edupageWeek ?? "").trim()
    if (!current || current === "0") return

    const doc = await CurrentWeekOverride.findOne()
    if (!doc?.weekId) return

    if (!doc.edupageWeek) {
        doc.edupageWeek = current
        await doc.save()
        cache.invalidate(OVERRIDE_KEY)
        return
    }

    if (doc.edupageWeek !== current) {
        console.info(`Edupage current week changed (${doc.edupageWeek} -> ${current}), clearing override (${doc.weekId})`)
        await CurrentWeekOverride.deleteMany({})
        cache.invalidate(OVERRIDE_KEY)
    }
}

export async function getWeekDoc(week: string) {
    const cacheKey = `week-doc-${week}`

    const hit = cache.get(cacheKey)
    if (hit) return hit

    const doc = await Week.findOne({ id: week })
    if (doc) cache.set(cacheKey, doc, TTL)

    return doc
}

export async function getCurrentWeekDoc() {
    const { weekId } = await getCurrentWeekOverride()
    if (weekId) {
        const doc = await getWeekDoc(weekId)
        if (doc) return doc
    }

    const current = scraper?.currentWeek

    if (current && current !== "0") {
        const doc = await getWeekDoc(current)
        if (doc) return doc
    }

    const cacheKey = "week-doc-latest"

    const hit = cache.get(cacheKey)
    if (hit) return hit

    const doc = await Week.findOne().sort({ dateFrom: -1 })
    if (doc) cache.set(cacheKey, doc, TTL)

    return doc
}