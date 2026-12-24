# qizheng-mcp

**Real-ephemeris Qizheng Siyu (七政四餘) positions for AI assistants — as a tiny MCP server.**

Three read-only tools give Claude Desktop, Cursor, or any MCP client exact astronomical data:
true solar time, Twenty-Eight Mansion (二十八宿) degrees, and the positions of the eleven Qizheng bodies.
Pure astronomy, MIT-licensed, no API keys, no network calls.

Numerics are aligned with the free interactive chart at **[goxingtang.com/chart](https://goxingtang.com/chart/)**;
mansion reference pages live at **[goxingtang.com/mansions](https://goxingtang.com/mansions/)**.

> **繁中簡介**：`qizheng-mcp` 是一個超輕量的 MCP 伺服器，讓 Claude Desktop、Cursor 等 AI 工具直接用真實天文星曆換算
> 真太陽時、二十八宿入宿度數與七政四餘十一曜位置（回歸黃道、整宮地支、真太陽時），數值與
> [共星閣七政排盤](https://goxingtang.com/chart/) 一致。只做天文換算，不含任何論命解讀。
> 二十八宿介紹見 [goxingtang.com/mansions](https://goxingtang.com/mansions/)。

---

## Why this exists

**Qizheng Siyu is an observational system.** Like Hellenistic / classical Western astrology, it is built on
where the Sun, Moon and planets *actually are* in the sky — not on calendar cycles. (Four Pillars / BaZi, by
contrast, is mostly calendrical: stems and branches can be derived from the date alone.) A Qizheng chart needs:

- geocentric ecliptic longitudes of the **Seven Regulators** (七政: Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn),
- the **Four Remainders** (四餘): Luo Hou 羅睺 and Ji Du 計都 (lunar nodes), Yue Po 月孛 (lunar apogee), Zi Qi 紫炁,
- each body's **mansion and degree** among the Twenty-Eight Mansions,
- **true (apparent) solar time** and the local **sunrise**, which fix the Ming Gong (命宮).

**Don't let an LLM compute this from memory.** Language models cannot integrate planetary orbits in their head:
they will confidently produce a Moon that is off by a whole sign, or a node position from the wrong decade.
The Moon moves ~13° a day and a mansion can be just 1° wide, so "roughly right" is wrong. Give the model a tool,
let it call real ephemeris code ([astronomy-engine](https://github.com/cosinekitty/astronomy)), and keep the
interpretation for the human.

## Install

Requires Node.js ≥ 18.

```bash
git clone <this repo> qizheng-mcp
cd qizheng-mcp
npm install
npm test        # optional: cross-checks against the goxingtang.com chart logic
```

### Claude Desktop

`~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or
`%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "qizheng": {
      "command": "node",
      "args": ["/absolute/path/to/qizheng-mcp/src/index.js"]
    }
  }
}
```

### Cursor

`~/.cursor/mcp.json` (global) or `.cursor/mcp.json` (per project):

```json
{
  "mcpServers": {
    "qizheng": {
      "command": "node",
      "args": ["/absolute/path/to/qizheng-mcp/src/index.js"]
    }
  }
}
```

Restart the client; you should see three tools under **qizheng**.

## Conventions

| Item | Convention |
| --- | --- |
| Zodiac | Tropical ecliptic of date (0° = March equinox) |
| Positions | Geocentric apparent (astronomy-engine), light-time & aberration corrected |
| Palaces | Whole-sign Earthly Branches: Aries = 戌, Taurus = 酉, … Pisces = 亥 |
| Mansions | 28 tropical-ecliptic boundaries as on goxingtang.com; interval = [start, next start) |
| Luo Hou / Ji Du | True node (Meeus main terms); Ji Du = ascending node, Luo Hou = +180° |
| Yue Po | Mean lunar apogee |
| Zi Qi | Uniform 28-year direct cycle, epoch 1957-04-09 00:00 |
| True solar time | Clock time + equation of time + (longitude − 15° × UTC offset) × 4 min |
| Ming Gong | Sun's branch + sunrise shichen − birth shichen (both in true solar time) |
| Input time | Local clock time + the UTC offset **actually in effect** (include DST yourself) |

---

## Tools

All tools are read-only (`readOnlyHint: true`) and return JSON with a `source` link back to goxingtang.com.

### 1. `get_true_solar_time`

| Param | Type | Example |
| --- | --- | --- |
| `datetime` | string `YYYY-MM-DD HH:MM` | `"1990-04-08 10:30"` |
| `timezoneOffsetHours` | number | `8` |
| `longitude` | number, east + | `121.5654` |

```json
{
  "apparentSolarTime": "10:34",
  "apparentSolarDate": "1990-04-08",
  "equationOfTimeMinutes": -2.017,
  "longitudeOffsetMinutes": 6.262,
  "totalCorrectionMinutes": 4.245,
  "shichen": { "branch": "巳", "zh": "巳時", "pinyin": "Si", "range": "09:00–11:00" },
  "source": "https://goxingtang.com/chart/"
}
```

### 2. `get_mansion_degree`

Either a longitude, **or** a moment (+ body).

| Param | Type | Notes |
| --- | --- | --- |
| `longitude` | number 0–360 | tropical ecliptic longitude; if given, other params ignored |
| `datetime` | string | `YYYY-MM-DD HH:MM` |
| `timezoneOffsetHours` | number | |
| `body` | enum | `Sun` (default), `Moon`, `Mercury`, `Venus`, `Mars`, `Jupiter`, `Saturn`, `LuoHou`, `JiDu`, `YuePo`, `ZiQi` |

```json
{
  "body": "Moon",
  "eclipticLongitude": 175.2839,
  "zodiacSign": "Virgo",
  "signDegree": 25.2839,
  "palaceBranch": "巳",
  "mansionZh": "翼",
  "mansionEn": "Wings",
  "mansionDegree": 1.5239,
  "mansionDegreeDMS": "1°31′",
  "mansionWidth": 16.94,
  "mansionElement": "火",
  "mansionElementEn": "Fire (Mars)",
  "source": "https://goxingtang.com/mansions/"
}
```

### 3. `get_qizheng_positions`

| Param | Type | Example |
| --- | --- | --- |
| `datetime` | string | `"1990-04-08 10:30"` |
| `timezoneOffsetHours` | number | `8` |
| `latitude` | number, north + | `25.033` |
| `longitude` | number, east + | `121.5654` |

```json
{
  "trueSolarTime": "10:34",
  "equationOfTimeMinutes": -2.017,
  "birthShichen": { "branch": "巳", "zh": "巳時" },
  "sun": {
    "sunriseClock": "05:39", "sunsetClock": "18:14",
    "sunriseTrueSolar": "05:44", "sunsetTrueSolar": "18:18",
    "isDaytime": true
  },
  "mingGong": { "branch": "申", "pinyin": "Shen", "sunriseShichen": { "branch": "卯" } },
  "bodies": [
    { "id": "Sun",    "zh": "太陽", "eclipticLongitude": 18.0036,  "zodiacSign": "Aries",     "palaceBranch": "戌", "mansionZh": "壁", "mansionEn": "Wall",       "mansionDegree": 7.7936, "retrograde": false },
    { "id": "Moon",   "zh": "月亮", "eclipticLongitude": 175.2839, "zodiacSign": "Virgo",     "palaceBranch": "巳", "mansionZh": "翼", "mansionEn": "Wings",      "mansionDegree": 1.5239, "retrograde": false },
    { "id": "Jupiter","zh": "木星", "eclipticLongitude": 93.5742,  "zodiacSign": "Cancer",    "palaceBranch": "未", "mansionZh": "參", "mansionEn": "Three Stars","mansionDegree": 8.9142, "retrograde": false },
    { "id": "LuoHou", "zh": "羅睺", "eclipticLongitude": 134.5579, "zodiacSign": "Leo",       "palaceBranch": "午", "mansionZh": "柳", "mansionEn": "Willow",     "mansionDegree": 3.8579, "retrograde": null },
    { "id": "ZiQi",   "zh": "紫炁", "eclipticLongitude": 64.2454,  "zodiacSign": "Gemini",    "palaceBranch": "申", "mansionZh": "昴", "mansionEn": "Hairy Head", "mansionDegree": 4.8554, "retrograde": null }
  ],
  "source": "https://goxingtang.com/chart/"
}
```

(`bodies` always lists all eleven; abbreviated here. `retrograde` is `null` for the Four Remainders, which are computed points.)

Want the full drawn chart, mansion lore, and more? → **[goxingtang.com/chart](https://goxingtang.com/chart/)** ·
**[goxingtang.com/mansions](https://goxingtang.com/mansions/)**

## Scope

This server intentionally does **astronomy only**: positions, time conversion, mansion lookup. It ships no
interpretive or predictive rules. Use it as a reliable data layer; bring your own reading.

## Library use

```js
import { qizhengPositions, trueSolarTime, describeLongitude } from 'qizheng-mcp';
console.log(describeLongitude(256.04).mansionZh); // 尾
```

## Tests

`npm test` checks three real moments (Taipei 1990, Tokyo 1985, London 2001) against the goxingtang.com chart
logic (tolerance < 0.05°), full 0–360° mansion coverage, absence of secrets, and an MCP `ListTools` /
`CallTool` round-trip over stdio. If a local checkout of the site is present (`GOXINGTANG_SITE`, default
`~/goxingtang-site`), the reference functions are loaded live from it; otherwise committed fixtures are used.

## License

[MIT](./LICENSE) © 2026 Goxingtang · Ephemeris by [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT).
