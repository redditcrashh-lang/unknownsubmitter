/**
 * ═══════════════════════════════════════════════════════════════
 *   QURAN BOT — QCF Font Text Retrieval
 * ═══════════════════════════════════════════════════════════════
 *
 *  Commands:
 *  /qcfv1 <surah> <ayah>  — returns QCF V1 glyph text for the verse
 *  /qcfv2 <surah> <ayah>  — returns QCF V2 glyph text for the verse
 *
 *  API: api.quran.com/api/v4  (public, no auth required)
 *
 *  ENV:  DISCORD_TOKEN   (required)
 *        BOT_OWNER_ID    (optional)
 *
 * ═══════════════════════════════════════════════════════════════
 */

require("dotenv").config();
const {
  Client, GatewayIntentBits, EmbedBuilder,
  SlashCommandBuilder, REST, Routes,
} = require("discord.js");

// ─────────────────────────────────────────────────────
//  CONSTANTS
// ─────────────────────────────────────────────────────
const API_BASE = "https://api.quran.com/api/v4";

// Surah names (1–114) for display
const SURAH_NAMES = [
  "", // index 0 unused
  "Al-Fatihah","Al-Baqarah","Ali 'Imran","An-Nisa","Al-Ma'idah",
  "Al-An'am","Al-A'raf","Al-Anfal","At-Tawbah","Yunus",
  "Hud","Yusuf","Ar-Ra'd","Ibrahim","Al-Hijr",
  "An-Nahl","Al-Isra","Al-Kahf","Maryam","Ta-Ha",
  "Al-Anbiya","Al-Hajj","Al-Mu'minun","An-Nur","Al-Furqan",
  "Ash-Shu'ara","An-Naml","Al-Qasas","Al-'Ankabut","Ar-Rum",
  "Luqman","As-Sajdah","Al-Ahzab","Saba","Fatir",
  "Ya-Sin","As-Saffat","Sad","Az-Zumar","Ghafir",
  "Fussilat","Ash-Shura","Az-Zukhruf","Ad-Dukhan","Al-Jathiyah",
  "Al-Ahqaf","Muhammad","Al-Fath","Al-Hujurat","Qaf",
  "Adh-Dhariyat","At-Tur","An-Najm","Al-Qamar","Ar-Rahman",
  "Al-Waqi'ah","Al-Hadid","Al-Mujadila","Al-Hashr","Al-Mumtahanah",
  "As-Saf","Al-Jumu'ah","Al-Munafiqun","At-Taghabun","At-Talaq",
  "At-Tahrim","Al-Mulk","Al-Qalam","Al-Haqqah","Al-Ma'arij",
  "Nuh","Al-Jinn","Al-Muzzammil","Al-Muddaththir","Al-Qiyamah",
  "Al-Insan","Al-Mursalat","An-Naba","An-Nazi'at","'Abasa",
  "At-Takwir","Al-Infitar","Al-Mutaffifin","Al-Inshiqaq","Al-Buruj",
  "At-Tariq","Al-A'la","Al-Ghashiyah","Al-Fajr","Al-Balad",
  "Ash-Shams","Al-Layl","Ad-Duha","Ash-Sharh","At-Tin",
  "Al-'Alaq","Al-Qadr","Al-Bayyinah","Az-Zalzalah","Al-'Adiyat",
  "Al-Qari'ah","At-Takathur","Al-'Asr","Al-Humazah","Al-Fil",
  "Quraysh","Al-Ma'un","Al-Kawthar","Al-Kafirun","An-Nasr",
  "Al-Masad","Al-Ikhlas","Al-Falaq","An-Nas",
];

// Ayah counts per surah (1–114) for validation
const AYAH_COUNTS = [
  0,  7,286,200,176,120,165,206,75,129,109,
  123,111,43,52,99,128,111,110,98,135,
  112,78,118,64,77,227,93,88,69,60,
  34,30,73,54,45,83,182,88,75,85,
  54,53,89,59,37,35,38,29,18,45,
  60,49,62,55,78,96,29,22,24,13,
  14,11,11,18,12,12,30,52,52,44,
  28,28,20,56,40,31,50,40,46,42,
  29,15,29,10,85,6,17,19,26,30,
  20,15,21,11,8,8,19,5,8,8,
  11,11,8,3,9,5,4,7,3,6,
  3,5,4,5,6,
];

// ─────────────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────────────
function errEmbed(msg) {
  return new EmbedBuilder()
    .setColor(0xB71C1C)
    .setTitle("Error")
    .setDescription(msg)
    .setFooter({ text: "quran bot" });
}

function validateReference(surah, ayah) {
  if (surah < 1 || surah > 114)
    return `Surah must be between 1 and 114. You entered **${surah}**.`;
  if (ayah < 1 || ayah > AYAH_COUNTS[surah])
    return `Surah ${surah} (${SURAH_NAMES[surah]}) has **${AYAH_COUNTS[surah]}** ayahs. You entered **${ayah}**.`;
  return null;
}

async function fetchVerseWords(surah, ayah, field) {
  const key = `${surah}:${ayah}`;
  const url = `${API_BASE}/verses/by_key/${key}?words=true&word_fields=${field},text_qpc_hafs`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`API returned ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

// Build the glyph string from words array for a given field
function buildGlyphText(words, field) {
  return words
    .filter(w => w.char_type_name === "word" || w.char_type_name === "end")
    .map(w => w[field] ?? w.text_qpc_hafs ?? "")
    .join(" ");
}

// ─────────────────────────────────────────────────────
//  EMBED BUILDERS
// ─────────────────────────────────────────────────────
function qcfEmbed(version, surah, ayah, glyphText, pageNumber) {
  const surahName = SURAH_NAMES[surah] || `Surah ${surah}`;
  const label = version === 1 ? "QCF V1" : "QCF V2";
  const color = version === 1 ? 0x1B5E20 : 0x1A237E;
  const fontNote =
    version === 1
      ? `Render with page font: \`p${pageNumber}.woff2\` from QCF V1 CDN`
      : `Render with page font: \`p${pageNumber}.woff2\` from QCF V2 CDN`;

  return new EmbedBuilder()
    .setColor(color)
    .setAuthor({ name: `${label} — ${surahName} ${surah}:${ayah}` })
    .setTitle(`${surahName} — Ayah ${ayah}`)
    .setDescription(`\`\`\`\n${glyphText || "(no glyph data returned)"}\n\`\`\``)
    .addFields(
      { name: "Verse Key",    value: `${surah}:${ayah}`,   inline: true },
      { name: "Page Number",  value: `${pageNumber ?? "—"}`, inline: true },
      { name: "Font Version", value: label,                  inline: true },
      { name: "Font Note",    value: fontNote,               inline: false },
    )
    .setFooter({ text: `quran bot  •  Source: api.quran.com` })
    .setTimestamp();
}

// ─────────────────────────────────────────────────────
//  COMMAND DEFINITIONS
// ─────────────────────────────────────────────────────
const COMMANDS = [
  new SlashCommandBuilder()
    .setName("qcfv1")
    .setDescription("Get QCF V1 glyph text for a verse (for use with QCF V1 Mushaf font)")
    .addIntegerOption(o =>
      o.setName("surah").setDescription("Surah number (1–114)").setRequired(true).setMinValue(1).setMaxValue(114)
    )
    .addIntegerOption(o =>
      o.setName("ayah").setDescription("Ayah number").setRequired(true).setMinValue(1)
    ),

  new SlashCommandBuilder()
    .setName("qcfv2")
    .setDescription("Get QCF V2 glyph text for a verse (for use with QCF V2 Mushaf font)")
    .addIntegerOption(o =>
      o.setName("surah").setDescription("Surah number (1–114)").setRequired(true).setMinValue(1).setMaxValue(114)
    )
    .addIntegerOption(o =>
      o.setName("ayah").setDescription("Ayah number").setRequired(true).setMinValue(1)
    ),
].map(c => c.toJSON());

// ─────────────────────────────────────────────────────
//  CLIENT
// ─────────────────────────────────────────────────────
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

async function registerCommands() {
  if (!process.env.DISCORD_TOKEN) return;
  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);
  try {
    const app = await rest.get(Routes.currentApplication());
    await rest.put(Routes.applicationCommands(app.id), { body: COMMANDS });
    console.log(`✓ Registered ${COMMANDS.length} commands`);
  } catch (e) {
    console.error("Command registration failed:", e);
  }
}

client.once("ready", async () => {
  console.log(`✓ Bot ready: ${client.user.tag}`);
  client.user.setPresence({
    activities: [{ name: "/qcfv1 /qcfv2", type: 3 }],
    status: "online",
  });
  await registerCommands();
});

// ─────────────────────────────────────────────────────
//  INTERACTION HANDLER
// ─────────────────────────────────────────────────────
client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;

  const cmd   = interaction.commandName;
  const surah = interaction.options.getInteger("surah");
  const ayah  = interaction.options.getInteger("ayah");

  if (cmd !== "qcfv1" && cmd !== "qcfv2") return;

  // Validate
  const validationError = validateReference(surah, ayah);
  if (validationError) {
    return interaction.reply({ embeds: [errEmbed(validationError)], ephemeral: true });
  }

  await interaction.deferReply();

  const version = cmd === "qcfv1" ? 1 : 2;
  const field   = version === 1 ? "code_v1" : "code_v2";

  try {
    const data      = await fetchVerseWords(surah, ayah, field);
    const verse     = data.verse;
    const words     = verse?.words ?? [];
    const pageNum   = verse?.page_number ?? words[0]?.page_number ?? null;
    const glyphText = buildGlyphText(words, field);

    await interaction.editReply({
      embeds: [qcfEmbed(version, surah, ayah, glyphText, pageNum)],
    });
  } catch (err) {
    console.error(`[${cmd}] Error for ${surah}:${ayah} —`, err.message);
    await interaction.editReply({
      embeds: [errEmbed(`Failed to fetch verse **${surah}:${ayah}**.\n\`${err.message}\``)],
    });
  }
});

// ─────────────────────────────────────────────────────
//  START
// ─────────────────────────────────────────────────────
if (!process.env.DISCORD_TOKEN) {
  console.error("DISCORD_TOKEN not set in .env");
  process.exit(1);
}
client.login(process.env.DISCORD_TOKEN);
