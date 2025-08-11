import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DB_PATH = process.env.DATABASE_URL && process.env.DATABASE_URL.trim() !== ''
  ? process.env.DATABASE_URL
  : path.resolve(process.cwd(), 'local.db');

export let sqlite: Database.Database;

export async function initDatabase() {
  const dbFile = DB_PATH.startsWith('file:') ? DB_PATH.replace('file:', '') : DB_PATH;
  const dir = path.dirname(dbFile);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  sqlite = new Database(dbFile);
  sqlite.pragma('journal_mode = WAL');
  createSchema();
}

function createSchema() {
  // Users
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      username TEXT,
      password TEXT NOT NULL,
      provider TEXT,
      providerId TEXT,
      stripeCustomerId TEXT,
      stripeSubscriptionId TEXT,
      plan TEXT DEFAULT 'trial',
      tokenLimit INTEGER DEFAULT 200000,
      tokensUsed INTEGER DEFAULT 0,
      trialEndsAt TEXT,
      createdAt TEXT DEFAULT (datetime('now'))
    );
  `);

  // Leagues
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS leagues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      name TEXT NOT NULL,
      teamName TEXT,
      platform TEXT,
      scoringFormat TEXT,
      leagueType TEXT,
      lineupFormat TEXT,
      teamCount INTEGER,
      settings TEXT,
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(userId) REFERENCES users(id)
    );
  `);

  // Rosters
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS rosters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      leagueId INTEGER NOT NULL,
      players TEXT NOT NULL DEFAULT '[]',
      createdAt TEXT DEFAULT (datetime('now')),
      updatedAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(userId) REFERENCES users(id),
      FOREIGN KEY(leagueId) REFERENCES leagues(id)
    );
  `);

  // Players
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      position TEXT,
      team TEXT,
      opponent TEXT,
      gameTime TEXT,
      status TEXT,
      projection REAL,
      rank INTEGER,
      adp REAL,
      byeWeek INTEGER,
      news TEXT,
      isStarter INTEGER DEFAULT 0,
      injuryNotes TEXT,
      createdAt TEXT DEFAULT (datetime('now')),
      updatedAt TEXT DEFAULT (datetime('now'))
    );
  `);

  // AI Queries
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS ai_queries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      type TEXT NOT NULL,
      input TEXT NOT NULL,
      output TEXT,
      tokensUsed INTEGER DEFAULT 0,
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(userId) REFERENCES users(id)
    );
  `);

  // Lineups
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS lineups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      leagueId INTEGER NOT NULL,
      name TEXT NOT NULL,
      players TEXT NOT NULL DEFAULT '[]',
      isActive INTEGER DEFAULT 0,
      createdAt TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(userId) REFERENCES users(id),
      FOREIGN KEY(leagueId) REFERENCES leagues(id)
    );
  `);
}

export async function seedPlayersIfEmpty() {
  const row = sqlite.prepare('SELECT COUNT(1) as cnt FROM players').get() as { cnt: number };
  if (row.cnt > 0) return;

  const positions = ['QB', 'RB', 'WR', 'TE', 'K', 'DST'] as const;
  const teams = ['BUF','KC','SF','DAL','PHI','BAL','DET','MIA','CIN','GB','NYJ','NYG','NE','PIT','CLE','MIN','CHI','LAR','SEA','ARI','LV','LAC','DEN','HOU','IND','JAX','TEN','ATL','CAR','NO','TB','WSH'];

  const insert = sqlite.prepare(`INSERT INTO players (id, name, position, team, opponent, gameTime, status, projection, rank, adp, byeWeek, news, isStarter, injuryNotes) VALUES (@id, @name, @position, @team, @opponent, @gameTime, @status, @projection, @rank, @adp, @byeWeek, @news, @isStarter, @injuryNotes)`);
  const now = new Date();

  const fakePlayers: any[] = [];
  let id = 100000;
  // Generate ~700 players
  for (let i = 0; i < 700; i++) {
    const position = positions[i % positions.length];
    const team = teams[i % teams.length];
    const opponent = teams[(i + 7) % teams.length];
    const name = `${position} Player ${i + 1}`;
    const projection = Math.round((Math.random() * 20 + 3) * 10) / 10;
    const rank = i + 1;
    const adp = Math.round((i + 10 + Math.random() * 50) * 10) / 10;
    const byeWeek = (i % 14) + 1;
    const isStarter = Math.random() > 0.7 ? 1 : 0;

    fakePlayers.push({
      id: id++,
      name,
      position,
      team,
      opponent,
      gameTime: new Date(now.getTime() + (i % 7) * 24 * 3600 * 1000).toISOString(),
      status: 'active',
      projection,
      rank,
      adp,
      byeWeek,
      news: '',
      isStarter,
      injuryNotes: ''
    });
  }

  const tx = sqlite.transaction((rows: any[]) => {
    for (const r of rows) insert.run(r);
  });
  tx(fakePlayers);
  // eslint-disable-next-line no-console
  console.log(`Seeded players: ${fakePlayers.length}`);
}