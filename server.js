const express = require('express');
const axios = require('axios');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// إعدادات من Environment Variables
const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;
const REDIRECT_URI = process.env.REDIRECT_URI;

// إنشاء ملف التوكنات إذا لم يكن موجوداً
if (!fs.existsSync('./tokens.json')) {
    fs.writeFileSync('./tokens.json', JSON.stringify([], null, 4));
}

// الصفحة الرئيسية
app.get('/', (req, res) => {
    res.send(`
        <html>
            <head>
                <title>Bot Online</title>
                <meta charset="UTF-8">
            </head>
            <body style="background:#2c2f33;color:white;font-family:Arial;text-align:center;padding-top:100px;">
                <h1>🤖 Bot is Online</h1>
                <p>OAuth2 Server is running successfully.</p>
            </body>
        </html>
    `);
});

// Endpoint لمنع النوم (UptimeRobot سيستخدمه)
app.get('/ping', (req, res) => {
    res.send('pong');
});

// OAuth2 Callback
app.get('/callback', async (req, res) => {
    const code = req.query.code;
    if (!code) return res.send('❌ No code provided.');

    try {
        const tokenResponse = await axios.post('https://discord.com/api/oauth2/token',
            new URLSearchParams({
                client_id: CLIENT_ID,
                client_secret: CLIENT_SECRET,
                grant_type: 'authorization_code',
                code: code,
                redirect_uri: REDIRECT_URI
            }),
            { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
        );

        const { access_token, refresh_token, expires_in } = tokenResponse.data;

        const userResponse = await axios.get('https://discord.com/api/users/@me', {
            headers: { Authorization: `Bearer ${access_token}` }
        });

        const user = userResponse.data;

        let tokens = JSON.parse(fs.readFileSync('./tokens.json'));
        tokens = tokens.filter(t => t.id !== user.id);
        
        tokens.push({
            id: user.id,
            username: user.username,
            globalName: user.global_name || user.username,
            avatar: user.avatar,
            accessToken: access_token,
            refreshToken: refresh_token,
            expiresAt: Date.now() + (expires_in * 1000),
            authorizedAt: new Date().toISOString()
        });

        fs.writeFileSync('./tokens.json', JSON.stringify(tokens, null, 4));

        res.send(`
            <html>
                <head>
                    <title>Success</title>
                    <meta charset="UTF-8">
                </head>
                <body style="background:#2c2f33;color:white;font-family:Arial;text-align:center;padding-top:100px;">
                    <h1>✅ Authorization Successful!</h1>
                    <h2>Welcome, ${user.username}</h2>
                    <p>You can close this window now.</p>
                </body>
            </html>
        `);

        console.log(`✅ Verified: ${user.username} (${user.id})`);
    } catch (err) {
        console.error('OAuth Error:', err.response?.data || err.message);
        res.send('❌ Error during authorization. Please try again.');
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🌐 Server running on port ${PORT}`);
});