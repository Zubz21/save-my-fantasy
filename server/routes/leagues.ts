import { Router } from 'express';
import { requireAuth } from '../lib/auth';
import { sqlite } from '../lib/db';

const router = Router();

router.get('/', requireAuth, (req: any, res) => {
  const leagues = sqlite
    .prepare('SELECT * FROM leagues WHERE userId = ? ORDER BY createdAt DESC')
    .all(req.user.id);
  res.json(leagues);
});

router.post('/', requireAuth, (req: any, res) => {
  const { name, teamName, platform, scoringFormat, leagueType, lineupFormat, teamCount, settings } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name required' });
  const info = sqlite
    .prepare(
      `INSERT INTO leagues (userId, name, teamName, platform, scoringFormat, leagueType, lineupFormat, teamCount, settings)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      name,
      teamName || null,
      platform || null,
      scoringFormat || null,
      leagueType || null,
      lineupFormat || null,
      teamCount || null,
      settings ? JSON.stringify(settings) : null
    );
  const league = sqlite.prepare('SELECT * FROM leagues WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(league);
});

router.get('/:id', requireAuth, (req: any, res) => {
  const league = sqlite.prepare('SELECT * FROM leagues WHERE id = ? AND userId = ?').get(req.params.id, req.user.id);
  if (!league) return res.status(404).json({ error: 'Not found' });
  res.json(league);
});

export default router;