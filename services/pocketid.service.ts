
import { Buffer } from "node:buffer"
import crypto from "node:crypto"
import process from "node:process"
import axios from "axios"

export interface PocketIdUser {
    sub: string
    name: string
    email: string
    groups: string[]
}

interface OidcDiscovery {
    authorization_endpoint: string
    token_endpoint: string
    userinfo_endpoint: string
}

const DISCOVERY_TTL = 60 * 60 * 1000
let cachedDiscovery: { data: OidcDiscovery; expiresAt: number } | null = null

export function isPocketIdConfigured() {
    return Boolean(process.env.POCKETID_URL && process.env.POCKETID_CLIENT_ID)
}

function getIssuerUrl() {
    return String(process.env.POCKETID_URL ?? "").replace(/\/+$/, "")
}

async function getDiscovery(): Promise<OidcDiscovery> {
    if (cachedDiscovery && Date.now() < cachedDiscovery.expiresAt) {
        return cachedDiscovery.data
    }

    const issuer = getIssuerUrl()
    const { data } = await axios.get<OidcDiscovery>(`${issuer}/.well-known/openid-configuration`)

    if (!data?.authorization_endpoint || !data?.token_endpoint || !data?.userinfo_endpoint) {
        throw new Error("Invalid Pocket ID OIDC discovery document")
    }

    cachedDiscovery = { data, expiresAt: Date.now() + DISCOVERY_TTL }
    return data
}

export async function createAuthUrl(redirectUri: string) {
    const discovery = await getDiscovery()
    const state = crypto.randomBytes(24).toString("hex")
    const codeVerifier = crypto.randomBytes(32).toString("base64url")
    const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url")

    const params = new URLSearchParams({
        response_type: "code",
        client_id: process.env.POCKETID_CLIENT_ID!,
        redirect_uri: redirectUri,
        scope: "openid profile email groups",
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256"
    })

    return {
        url: `${discovery.authorization_endpoint}?${params.toString()}`,
        state,
        codeVerifier
    }
}

export async function exchangeCode(code: string, codeVerifier: string, redirectUri: string): Promise<PocketIdUser> {
    const discovery = await getDiscovery()

    const body = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: process.env.POCKETID_CLIENT_ID!,
        code_verifier: codeVerifier
    })

    if (process.env.POCKETID_CLIENT_SECRET) {
        body.set("client_secret", process.env.POCKETID_CLIENT_SECRET)
    }

    const { data: tokenRes } = await axios.post(discovery.token_endpoint, body.toString(), {
        headers: { "Content-Type": "application/x-www-form-urlencoded" }
    })

    if (!tokenRes?.access_token) {
        throw new Error("Pocket ID did not return an access token")
    }

    const { data: userinfo } = await axios.get(discovery.userinfo_endpoint, {
        headers: { Authorization: `Bearer ${tokenRes.access_token}` }
    })

    if (!userinfo?.sub) {
        throw new Error("Pocket ID userinfo missing sub claim")
    }

    return {
        sub: String(userinfo.sub),
        name: String(userinfo.preferred_username || userinfo.name || userinfo.email || userinfo.sub),
        email: String(userinfo.email ?? ""),
        groups: Array.isArray(userinfo.groups) ? userinfo.groups.map(String) : []
    }
}

export function isAllowedAdmin(user: PocketIdUser) {
    const requiredGroup = process.env.POCKETID_ADMIN_GROUP?.trim()
    if (!requiredGroup) return true
    return user.groups.includes(requiredGroup)
}

export function statesEqual(a: string, b: string) {
    const bufA = Buffer.from(a)
    const bufB = Buffer.from(b)
    if (bufA.length !== bufB.length) return false
    return crypto.timingSafeEqual(bufA, bufB)
}
