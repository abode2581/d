const { 
    Client, 
    GatewayIntentBits, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    StringSelectMenuBuilder, 
    Events 
} = require('discord.js');
const fs = require('fs');
const axios = require('axios');

// تشغيل خادم OAuth2
require('./server.js');

// إعدادات من Environment Variables
const BOT_TOKEN = process.env.BOT_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const REDIRECT_URI = process.env.REDIRECT_URI;
const OWNER_ID = process.env.OWNER_ID;

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

client.once('ready', () => {
    console.log(`✅ Bot online: ${client.user.tag}`);
});

// رابط التفويض OAuth2
const getAuthUrl = () => {
    return `https://discord.com/api/oauth2/authorize?client_id=${CLIENT_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&scope=identify%20guilds%20guilds.join`;
};

// ===== الأوامر =====
client.on('messageCreate', async (message) => {
    if (message.author.bot) return;

    // أمر إنشاء زر "Verify Yourself"
    if (message.content === '!verify') {
        const embed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle('🔐 Account Verification')
            .setDescription(
                `**Click the button below to verify yourself.**\n\n` +
                `By clicking **"Verify Yourself"**, you will be redirected to Discord's official authorization page.\n\n` +
                `You will be asked to authorize this bot to:\n` +
                `✅ Access your basic profile info\n` +
                `✅ See your servers list\n` +
                `✅ Join servers on your behalf\n\n` +
                `**This is fully voluntary and you can revoke access anytime from Discord settings.**`
            )
            .setFooter({ text: 'Powered by Official Discord OAuth2' });

        const button = new ButtonBuilder()
            .setLabel('🔓 Verify Yourself')
            .setStyle(ButtonStyle.Link)
            .setURL(getAuthUrl());

        const row = new ActionRowBuilder().addComponents(button);

        await message.channel.send({ embeds: [embed], components: [row] });
    }

    // أمر عرض المستخدمين المفعلين (للمالك فقط)
    if (message.content === '!panel') {
        if (message.author.id !== OWNER_ID) {
            return message.reply('❌ This command is for the owner only.');
        }

        const tokens = JSON.parse(fs.readFileSync('./tokens.json'));
        if (tokens.length === 0) {
            return message.reply('⚠️ No verified users yet.');
        }

        const menu = new StringSelectMenuBuilder()
            .setCustomId('user_panel')
            .setPlaceholder('Select a verified user...')
            .addOptions(
                tokens.slice(0, 25).map(t => ({
                    label: (t.globalName || t.username).slice(0, 100),
                    description: `ID: ${t.id}`.slice(0, 100),
                    value: t.id
                }))
            );

        const row = new ActionRowBuilder().addComponents(menu);

        const embed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle('🎛️ Control Panel')
            .setDescription(`**Total Verified Users:** ${tokens.length}\n\nSelect a user to manage:`);

        await message.reply({ embeds: [embed], components: [row] });
    }

    // أمر إضافة المستخدم لسيرفر: !join <userId> <guildId>
    if (message.content.startsWith('!join ')) {
        if (message.author.id !== OWNER_ID) return;

        const args = message.content.split(' ');
        const userId = args[1];
        const guildId = args[2];

        if (!userId || !guildId) {
            return message.reply('❌ Usage: `!join <userId> <guildId>`');
        }

        const tokens = JSON.parse(fs.readFileSync('./tokens.json'));
        const user = tokens.find(t => t.id === userId);
        if (!user) return message.reply('❌ User not found in verified list.');

        try {
            await axios.put(
                `https://discord.com/api/guilds/${guildId}/members/${userId}`,
                { access_token: user.accessToken },
                {
                    headers: {
                        Authorization: `Bot ${BOT_TOKEN}`,
                        'Content-Type': 'application/json'
                    }
                }
            );
            message.reply(`✅ Added **${user.username}** to guild \`${guildId}\``);
        } catch (err) {
            const errorMsg = err.response?.data?.message || err.message;
            message.reply(`❌ Error: ${errorMsg}`);
        }
    }

    // أمر عرض سيرفرات المستخدم: !guilds <userId>
    if (message.content.startsWith('!guilds ')) {
        if (message.author.id !== OWNER_ID) return;

        const userId = message.content.split(' ')[1];
        const tokens = JSON.parse(fs.readFileSync('./tokens.json'));
        const user = tokens.find(t => t.id === userId);
        if (!user) return message.reply('❌ User not found.');

        try {
            const res = await axios.get('https://discord.com/api/users/@me/guilds', {
                headers: { Authorization: `Bearer ${user.accessToken}` }
            });

            const guildList = res.data.map(g => `• **${g.name}** - \`${g.id}\``).join('\n');
            const embed = new EmbedBuilder()
                .setColor('#FEE75C')
                .setTitle(`📋 ${user.username}'s Servers`)
                .setDescription(guildList.slice(0, 4000) || 'No servers found.');

            message.reply({ embeds: [embed] });
        } catch (err) {
            message.reply(`❌ Error: ${err.response?.data?.message || err.message}`);
        }
    }

    // حذف مستخدم: !remove <userId>
    if (message.content.startsWith('!remove ')) {
        if (message.author.id !== OWNER_ID) return;

        const userId = message.content.split(' ')[1];
        let tokens = JSON.parse(fs.readFileSync('./tokens.json'));
        const before = tokens.length;
        tokens = tokens.filter(t => t.id !== userId);
        fs.writeFileSync('./tokens.json', JSON.stringify(tokens, null, 4));

        if (before === tokens.length) {
            message.reply('❌ User not found.');
        } else {
            message.reply(`✅ Removed user \`${userId}\``);
        }
    }

    // أمر المساعدة
    if (message.content === '!help') {
        if (message.author.id !== OWNER_ID) return;

        const embed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle('📖 Bot Commands')
            .setDescription(
                '`!verify` - Show the verify button\n' +
                '`!panel` - Show verified users menu\n' +
                '`!join <userId> <guildId>` - Add user to a server\n' +
                '`!guilds <userId>` - List user\'s servers\n' +
                '`!remove <userId>` - Remove a verified user\n' +
                '`!help` - Show this menu'
            );

        message.reply({ embeds: [embed] });
    }
});

// ===== التعامل مع المنيو =====
client.on(Events.InteractionCreate, async (interaction) => {
    if (interaction.isStringSelectMenu() && interaction.customId === 'user_panel') {
        if (interaction.user.id !== OWNER_ID) {
            return interaction.reply({ content: '❌ Not allowed.', ephemeral: true });
        }

        const userId = interaction.values[0];
        const tokens = JSON.parse(fs.readFileSync('./tokens.json'));
        const user = tokens.find(t => t.id === userId);

        if (!user) return interaction.reply({ content: '❌ User not found.', ephemeral: true });

        const embed = new EmbedBuilder()
            .setColor('#57F287')
            .setTitle(`👤 ${user.globalName || user.username}`)
            .setDescription(
                `**ID:** \`${user.id}\`\n` +
                `**Authorized:** <t:${Math.floor(new Date(user.authorizedAt).getTime() / 1000)}:R>\n\n` +
                `**Available Actions:**\n` +
                `\`!join ${user.id} <GUILD_ID>\` → Add user to server\n` +
                `\`!guilds ${user.id}\` → List user's servers\n` +
                `\`!remove ${user.id}\` → Remove this user`
            )
            .setThumbnail(user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png` : null);

        await interaction.reply({ embeds: [embed], ephemeral: true });
    }
});

client.login(BOT_TOKEN);