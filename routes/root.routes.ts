
import { SESSION_COOKIE, SESSION_TTL, createSession, destroySession } from "../services/session.service.ts"
import { createAuthUrl, exchangeCode, isAllowedAdmin, isPocketIdConfigured, statesEqual } from "../services/pocketid.service.ts"
import { LANG_COOKIE, LANG_TTL, isLang } from "../util/i18n.ts"
import { getAnnouncementText } from "../models/Announcement.ts"
import { times, timesWeekend } from "../util/time.ts"
import getClientIp from "../util/realip.ts"

import { Router, type Request } from 'express'
import process from "node:process"
import path from "node:path"

const router = Router()

const PUBLIC = path.join(import.meta.dirname!, '..', 'public')
const OIDC_COOKIE = "oidc_state"
const IS_PROD = process.env.NODE_ENV === 'prod' || process.env.ENV === 'prod'

const SESSION_COOKIE_OPTS = {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'lax' as const,
    maxAge: SESSION_TTL
}

const OIDC_COOKIE_OPTS = {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'lax' as const,
    maxAge: 10 * 60 * 1000
}

function safeReturnTo(value: unknown, fallback = '/admin') {
    const str = String(value ?? '')
    return str.startsWith('/') && !str.startsWith('//') ? str : fallback
}

function getRedirectUri(req: Request) {
    return process.env.POCKETID_REDIRECT_URI?.trim() || `${req.protocol}://${req.get('host')}/auth/callback`
}

// ===========================================================
router.get('/login', async (req, res) => {
    const next = safeReturnTo(req.query.next)
    if (req.user) return res.redirect(next)

    if (!isPocketIdConfigured()) {
        console.error("Pocket ID is not configured (missing POCKETID_URL or POCKETID_CLIENT_ID)")
        return res.status(503).render("error")
    }

    try {
        const { url, state, codeVerifier } = await createAuthUrl(getRedirectUri(req))
        res.cookie(OIDC_COOKIE, JSON.stringify({ state, codeVerifier, next }), OIDC_COOKIE_OPTS)
        return res.redirect(url)
    } catch (err) {
        console.error(`Failed to start Pocket ID login: ${err}`)
        return res.status(500).render("error")
    }
})

router.get('/auth/callback', async (req, res) => {
    const rawCookie = req.cookies?.[OIDC_COOKIE]
    res.clearCookie(OIDC_COOKIE)

    if (req.query.error) {
        console.warn(`Pocket ID login denied: ${req.query.error}`)
        return res.status(401).render("error")
    }

    const code = String(req.query.code ?? "")
    const state = String(req.query.state ?? "")
    if (!code || !state || !rawCookie) {
        return res.status(400).render("error")
    }

    let saved: { state?: string; codeVerifier?: string; next?: string }
    try {
        saved = JSON.parse(rawCookie)
    } catch {
        return res.status(400).render("error")
    }

    if (!saved.state || !saved.codeVerifier || !statesEqual(state, saved.state)) {
        return res.status(400).render("error")
    }

    try {
        const user = await exchangeCode(code, saved.codeVerifier, getRedirectUri(req))
        if (!isAllowedAdmin(user)) {
            console.warn(`Pocket ID user ${user.name} (${user.sub}) is not in required admin group`)
            return res.status(403).render("error")
        }

        const token = await createSession(user, {
            userAgent: req.get("user-agent") ?? "unknown",
            ip: String(getClientIp(req) ?? "unknown")
        })

        res.cookie(SESSION_COOKIE, token, SESSION_COOKIE_OPTS)
        return res.redirect(safeReturnTo(saved.next))
    } catch (err) {
        console.error(`Pocket ID callback failed: ${err}`)
        return res.status(500).render("error")
    }
})

router.get('/logout', async (req, res) => {
    const token = req.cookies?.[SESSION_COOKIE]
    if (token) await destroySession(token)

    res.clearCookie(SESSION_COOKIE)
    res.redirect('/')
})

router.get('/lang/:lang', (req, res) => {
    const lang = req.params.lang

    if (isLang(lang)) {
        res.cookie(LANG_COOKIE, lang, {
            httpOnly: false,
            secure: IS_PROD,
            sameSite: 'lax' as const,
            maxAge: LANG_TTL
        })
    }

    res.redirect(safeReturnTo(req.query.back, '/'))
})

router.get('/class', (_, res) => {
    res.render("lookup/class")
})

router.get('/classroom', (_, res) => {
    res.render("lookup/classroom")
})

router.get('/teacher', (_, res) => {
    res.render("lookup/teacher")
})

// ===========================================================
router.get('/times', (_, res) => {
    res.render("times", { times, timesWeekend })
})

router.get('/', async (_, res) => {
    res.render("index", { announcement: await getAnnouncementText() })
})

router.get('/favicon.ico', (_, res) => {
    res.sendFile(path.join(PUBLIC, 'favicon.ico'))
})

router.get('/sw.js', (_, res) => {
    res.set("Service-Worker-Allowed", "/")
    res.set("Cache-Control", "no-cache")
    res.type("application/javascript").sendFile(path.join(PUBLIC, 'sw.js'))
})

router.get('/site.webmanifest', (_, res) => {
    res.type('application/manifest+json').sendFile(path.join(PUBLIC, 'site.webmanifest'))
})

router.get('/teapot', (_, res) => {
    res.status(418).render("error")
})

export default router