import { Router } from 'express';
import { requireAuth } from '../lib/auth';
import { sqlite } from '../lib/db';

const router = Router();

router.get('/:leagueId', requireAuth, (req: any, res) => {
  const roster = sqlite
    .prepare('SELECT * FROM rosters WHERE leagueId = ? AND userId = ?')
    .get(req.params.leagueId, req.user.id);
  if (!roster) return res.json(null);
  res.json(roster);
});

router.post('/', requireAuth, (req: any, res) => {
  const { leagueId, players } = req.body || {};
  if (!leagueId) return res.status(400).json({ error: 'leagueId required' });
  const info = sqlite
    .prepare('INSERT INTO rosters (userId, leagueId, players) VALUES (?, ?, ?)')
    .run(req.user.id, leagueId, JSON.stringify(players || []));
  const roster = sqlite.prepare('SELECT * FROM rosters WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(roster);
});

router.patch('/:id', requireAuth, (req: any, res) => {
  const { players } = req.body || {};
  const existing = sqlite
    .prepare('SELECT * FROM rosters WHERE id = ? AND userId = ?')
    .get(req.params.id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  sqlite
    .prepare("UPDATE rosters SET players = ?, updatedAt = datetime('now') WHERE id = ?")
    .run(JSON.stringify(players || []), req.params.id);
  const roster = sqlite.prepare('SELECT * FROM rosters WHERE id = ?').get(req.params.id);
  res.json(roster);
});

export default router;