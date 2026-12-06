
import type { Request, Response, NextFunction } from "express"
import type { SessionUser } from "@/services/session.service.ts"

declare global {
    namespace Express {
        interface Request {
            user?: SessionUser
        }
    }
}

function wantsJson(req: Request) {
    const accept = req.get('accept') || ''
    return accept.includes('application/json') || req.path.startsWith('/v2/') || req.originalUrl.startsWith('/v2/')
}

/**
 * The session is already resolved by root.middleware; any authenticated Pocket ID user is an admin.
 */
function requireAdmin(req: Request, res: Response, next: NextFunction) {
    if (!req.user) {
        if (wantsJson(req)) return res.status(401).json({ success: false, error: 'Unauthorized' })
        return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`)
    }

    return next()
}

export { requireAdmin }