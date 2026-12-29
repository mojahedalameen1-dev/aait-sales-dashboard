import { createSign } from 'node:crypto';

const serviceAccessTokens = new Map();
const base64Url = value => Buffer.from(value).toString('base64url');

/** An access token for the project's service account, cached per scope. */
export async function getServiceAccountAccessToken(scope) {
    const cached = serviceAccessTokens.get(scope);
    if (cached?.value && cached.expiresAt > Date.now() + 30000) return cached.value;
    let account;
    try { account = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || ''); }
    catch { account = null; }
    if (!account?.client_email || !account?.private_key) throw Object.assign(new Error('تخزين Firebase غير مهيأ'), { statusCode: 503 });
    if (account.token_uri && account.token_uri !== 'https://oauth2.googleapis.com/token') {
        throw Object.assign(new Error('عنوان خدمة Firebase غير صالح'), { statusCode: 503 });
    }
    const tokenUri = 'https://oauth2.googleapis.com/token';
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64Url(JSON.stringify({
        iss: account.client_email,
        scope,
        aud: tokenUri,
        iat: now,
        exp: now + 3600
    }))}`;
    const signer = createSign('RSA-SHA256');
    signer.update(unsigned);
    signer.end();
    const assertion = `${unsigned}.${signer.sign(account.private_key).toString('base64url')}`;
    const response = await fetch(tokenUri, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
        signal: AbortSignal.timeout(8000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.access_token) throw Object.assign(new Error('تعذر الاتصال بخدمة Firebase'), { statusCode: 502 });
    const token = { value: result.access_token, expiresAt: Date.now() + (Number(result.expires_in) || 3600) * 1000 };
    serviceAccessTokens.set(scope, token);
    return token.value;
}
