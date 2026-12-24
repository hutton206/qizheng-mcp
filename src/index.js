#!/usr/bin/env node
// qizheng-mcp — MCP stdio server exposing three read-only astronomical tools.
// Attribution: https://goxingtang.com/chart/ · https://goxingtang.com/mansions/

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { BODY_IDS, trueSolarTime, mansionDegree, qizhengPositions } from './astronomy.js';

export const VERSION = '0.1.0';

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const datetime = z
  .string()
  .regex(/^\s*-?\d{1,4}-\d{1,2}-\d{1,2}[ T]\d{1,2}:\d{2}(:\d{2})?\s*$/, 'Use "YYYY-MM-DD HH:MM" (local clock time)')
  .describe('Local clock date-time, "YYYY-MM-DD HH:MM" (24h).');
const tz = z
  .number()
  .min(-14)
  .max(14)
  .describe('UTC offset in hours actually in effect at that moment, including daylight saving (e.g. Taipei 8, Tokyo 9, London winter 0 / summer 1).');
const lon = z.number().min(-180).max(180).describe('Geographic longitude in degrees, east positive.');
const lat = z.number().min(-90).max(90).describe('Geographic latitude in degrees, north positive.');

function ok(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], structuredContent: data };
}
function fail(err) {
  return { content: [{ type: 'text', text: `Error: ${err?.message ?? err}` }], isError: true };
}

export function createServer() {
  const server = new McpServer({ name: 'qizheng-mcp', version: VERSION });

  server.registerTool(
    'get_true_solar_time',
    {
      title: 'True (apparent) solar time',
      description:
        'Convert a local clock time to apparent (true) solar time: equation of time + longitude correction, ' +
        'plus the resulting Chinese double-hour (時辰). Pure astronomy. Source: https://goxingtang.com/chart/',
      inputSchema: { datetime, timezoneOffsetHours: tz, longitude: lon },
      annotations: READ_ONLY,
    },
    async (args) => {
      try { return ok(trueSolarTime(args)); } catch (e) { return fail(e); }
    },
  );

  server.registerTool(
    'get_mansion_degree',
    {
      title: 'Twenty-Eight Mansion degree',
      description:
        'Locate a tropical ecliptic longitude in the Twenty-Eight Lunar Mansions (二十八宿, tropical-ecliptic boundaries ' +
        'as used by goxingtang.com). Give either `longitude` (0–360), or `datetime` + `timezoneOffsetHours` (+ optional `body`, ' +
        'default Sun) to compute the body position first. Returns sign, whole-sign branch, mansion (zh/en), degree within ' +
        'mansion. Source: https://goxingtang.com/mansions/',
      inputSchema: {
        longitude: z.number().optional().describe('Tropical ecliptic longitude in degrees (0–360). If given, datetime is ignored.'),
        datetime: datetime.optional(),
        timezoneOffsetHours: tz.optional(),
        body: z.enum(BODY_IDS).optional().describe('Body to locate when using datetime. Default "Sun".'),
      },
      annotations: READ_ONLY,
    },
    async (args) => {
      try { return ok(mansionDegree(args)); } catch (e) { return fail(e); }
    },
  );

  server.registerTool(
    'get_qizheng_positions',
    {
      title: 'Qizheng Siyu eleven-body positions',
      description:
        'Real-ephemeris positions of the Seven Regulators and Four Remainders (七政四餘: Sun, Moon, Mercury, Venus, Mars, ' +
        'Jupiter, Saturn, Luo Hou, Ji Du, Yue Po, Zi Qi) for a birth moment and place: tropical longitude, whole-sign ' +
        'Earthly Branch palace, Twenty-Eight Mansion and degree, true solar time, sunrise/sunset & day/night, and the ' +
        'Ming Gong (命宮) branch. Astronomy only — no interpretation. Full chart: https://goxingtang.com/chart/',
      inputSchema: { datetime, timezoneOffsetHours: tz, latitude: lat, longitude: lon },
      annotations: READ_ONLY,
    },
    async (args) => {
      try { return ok(qizhengPositions(args)); } catch (e) { return fail(e); }
    },
  );

  return server;
}

async function main() {
  const server = createServer();
  await server.connect(new StdioServerTransport());
}

const isEntry = (() => {
  try {
    return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch { return false; }
})();

if (isEntry && !process.env.QIZHENG_MCP_NO_AUTOSTART) {
  main().catch((err) => {
    console.error('[qizheng-mcp] fatal:', err);
    process.exit(1);
  });
}
