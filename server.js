const express = require("express");
const app = express();

const PORT = process.env.PORT || 3000;
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;
const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;
const GUILD_ID = process.env.DISCORD_GUILD_ID;
const REDIRECT_URI = process.env.DISCORD_REDIRECT_URI; // e.g. https://your-bot-app.onrender.com/auth/discord/callback
const FRONTEND_URL = process.env.FRONTEND_URL; // e.g. https://your-cad-site.netlify.app

// 1. Redirect user to Discord OAuth2 consent screen
app.get("/auth/discord", (req, res) => {
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: "identify guilds"
  });
  res.redirect(`https://discord.com/api/oauth2/authorize?${params.toString()}`);
});

// 2. Exchange code for token, verify guild membership & roles via Bot Token, and redirect back to CAD
app.get("/auth/discord/callback", async (req, res) => {
  const code = req.query.code;
  if (!code) {
    return res.redirect(`${FRONTEND_URL}/?discord_error=missing_code`);
  }

  try {
    const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) {
      return res.redirect(`${FRONTEND_URL}/?discord_error=token_failed`);
    }

    const userRes = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const userData = await userRes.json();
    if (!userData.id) {
      return res.redirect(`${FRONTEND_URL}/?discord_error=user_failed`);
    }

    const memberRes = await fetch(`https://discord.com/api/guilds/${GUILD_ID}/members/${userData.id}`, {
      headers: { Authorization: `Bot ${BOT_TOKEN}` }
    });

    if (!memberRes.ok) {
      return res.redirect(`${FRONTEND_URL}/?discord_error=not_in_server`);
    }

    const memberData = await memberRes.json();
    const roles = Array.isArray(memberData.roles) ? memberData.roles : [];
    res.redirect(`${FRONTEND_URL}/?discord_roles=${encodeURIComponent(JSON.stringify(roles))}`);
  } catch (err) {
    console.error("Discord OAuth error:", err);
    res.redirect(`${FRONTEND_URL}/?discord_error=server_error`);
  }
});

app.listen(PORT, () => {
  console.log(`Discord CAD Auth server listening on port ${PORT}`);
});
