const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DEFAULT_REDIRECT_URI = 'https://codencoffee.vercel.app/';

const CODE_REGEX = /^[A-Za-z0-9_-]{8,128}$/;
const SNOWFLAKE_REGEX = /^\d{17,20}$/;
const PERMISSIONS_REGEX = /^\d{1,20}$/;
const AVATAR_HASH_REGEX = /^[a-zA-Z0-9_-]{4,128}$/;

function isOriginAllowed(req) {
  const origin = req.headers?.origin;
  if (!origin) return true;
  try {
    const parsedOrigin = new URL(origin);
    const host = (req.headers?.['x-forwarded-host'] || req.headers?.host || '').toLowerCase();
    if (host && parsedOrigin.host.toLowerCase() === host) {
      return true;
    }
    const configuredRedirect = (process.env.DISCORD_REDIRECT_URI || DEFAULT_REDIRECT_URI).trim();
    const configuredOrigin = new URL(configuredRedirect).origin;
    if (parsedOrigin.origin === configuredOrigin) {
      return true;
    }
    if (parsedOrigin.origin === 'https://codencoffee.vercel.app') {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ verified: false, error: 'Method not allowed.' });
  }

  if (!isOriginAllowed(req)) {
    return res.status(403).json({ verified: false, error: 'Origin not allowed.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ verified: false, error: 'Invalid request payload.' });
    }
  }

  if (!body || typeof body !== 'object') {
    return res.status(400).json({ verified: false, error: 'Missing request payload.' });
  }

  const rawCode = typeof body.code === 'string' ? body.code.trim() : '';
  const rawGuildId = typeof body.guildId === 'string' ? body.guildId.trim() : '';
  const rawPermissions = typeof body.permissions === 'string' ? body.permissions.trim() : '';

  const validGuildId = SNOWFLAKE_REGEX.test(rawGuildId) ? rawGuildId : '';
  const validPermissions = PERMISSIONS_REGEX.test(rawPermissions) ? rawPermissions : '';

  if (rawCode && !CODE_REGEX.test(rawCode)) {
    return res.status(400).json({ verified: false, error: 'Invalid Discord verification code format.' });
  }

  const clientId = (process.env.DISCORD_CLIENT_ID || '').trim();
  const clientSecret = (process.env.DISCORD_CLIENT_SECRET || '').trim();
  const redirectUri = (process.env.DISCORD_REDIRECT_URI || DEFAULT_REDIRECT_URI).trim();
  const botToken = (process.env.DISCORD_BOT_TOKEN || '').trim();
  const envGuildId = (process.env.DISCORD_GUILD_ID || '').trim();
  const verifiedRoleId = (process.env.DISCORD_VERIFIED_ROLE_ID || '').trim();

  // If this was a bot invite redirect with guild_id and OAuth client secrets are not configured yet
  if ((!clientId || !clientSecret) && validGuildId) {
    return res.status(200).json({
      verified: true,
      mode: 'bot_invite',
      guildId: validGuildId,
      permissions: validPermissions || null,
      roleAssigned: false,
      message: 'Discord bot authorization completed.',
    });
  }

  if (!rawCode) {
    return res.status(400).json({ verified: false, error: 'Missing Discord authorization code.' });
  }

  if (!clientId || !clientSecret) {
    return res.status(200).json({
      verified: false,
      mode: 'setup_required',
      message:
        'Discord redirect received. Set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in Vercel Environment Variables to complete OAuth verification.',
    });
  }

  try {
    // 1. Exchange single-use authorization code on the server (secrets never leave the server)
    const tokenParams = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      code: rawCode,
      redirect_uri: redirectUri,
    });

    const tokenRes = await fetch(`${DISCORD_API_BASE}/oauth2/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: tokenParams.toString(),
    });

    if (!tokenRes.ok) {
      return res.status(400).json({
        verified: false,
        mode: 'error',
        error:
          'Discord verification code expired or redirect URI did not match. Please restart verification from Discord.',
      });
    }

    const tokenData = await tokenRes.json();
    const accessToken = typeof tokenData?.access_token === 'string' ? tokenData.access_token : '';

    if (!accessToken) {
      return res.status(400).json({
        verified: false,
        mode: 'error',
        error: 'Unable to obtain Discord verification session.',
      });
    }

    // 2. Fetch the verified Discord user's identity (if `identify` scope was granted)
    let userPayload = null;
    const meRes = await fetch(`${DISCORD_API_BASE}/users/@me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });

    if (meRes.ok) {
      const me = await meRes.json();
      const safeId = typeof me?.id === 'string' && SNOWFLAKE_REGEX.test(me.id) ? me.id : '';
      const safeUsername = typeof me?.username === 'string' ? me.username.slice(0, 64) : '';
      const safeGlobalName =
        typeof me?.global_name === 'string' ? me.global_name.slice(0, 64) : null;
      const safeAvatarHash =
        typeof me?.avatar === 'string' && AVATAR_HASH_REGEX.test(me.avatar) ? me.avatar : '';

      if (safeId && safeUsername) {
        userPayload = {
          id: safeId,
          username: safeUsername,
          globalName: safeGlobalName,
          avatarUrl: safeAvatarHash
            ? `https://cdn.discordapp.com/avatars/${safeId}/${safeAvatarHash}.png?size=128`
            : null,
        };
      }
    }

    // 3. Optional: Automatically assign the verified role via Discord Bot REST API
    let roleAssigned = false;
    const targetGuildId =
      validGuildId || (SNOWFLAKE_REGEX.test(envGuildId) ? envGuildId : '');

    if (
      userPayload &&
      botToken &&
      targetGuildId &&
      SNOWFLAKE_REGEX.test(verifiedRoleId)
    ) {
      try {
        const roleRes = await fetch(
          `${DISCORD_API_BASE}/guilds/${targetGuildId}/members/${userPayload.id}/roles/${verifiedRoleId}`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bot ${botToken}`,
              'X-Audit-Log-Reason': 'Verified via codencoffee.vercel.app',
            },
          }
        );
        if (roleRes.ok || roleRes.status === 204) {
          roleAssigned = true;
        }
      } catch {
        // Role assignment failure should not invalidate identity verification
      }
    }

    return res.status(200).json({
      verified: true,
      mode: userPayload ? 'oauth' : validGuildId ? 'bot_invite' : 'oauth',
      user: userPayload,
      guildId: targetGuildId || null,
      roleAssigned,
      message: roleAssigned
        ? 'Your Discord account is verified and your server role has been assigned.'
        : userPayload
        ? 'Your Discord account has been verified.'
        : 'Discord bot authorization completed.',
    });
  } catch {
    return res.status(500).json({
      verified: false,
      mode: 'error',
      error: 'Unable to reach Discord verification servers. Please try again.',
    });
  }
}
