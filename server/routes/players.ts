import { Router } from 'express';
import { sqlite } from '../lib/db';

const router = Router();

router.get('/', (req, res) => {
  const { position, search } = req.query as { position?: string; search?: string };
  let sql = 'SELECT * FROM players';
  const where: string[] = [];
  const params: any[] = [];

  if (position) {
    where.push('position = ?');
    params.push(position);
  }
  if (search) {
    where.push('LOWER(name) LIKE ?');
    params.push(`%${search.toLowerCase()}%`);
  }
  if (where.length) sql += ' WHERE ' + where.join(' AND ');
  sql += ' ORDER BY rank ASC';

  const rows = sqlite.prepare(sql).all(...params);
  res.json(rows);
});

router.get('/:id', (req, res) => {
  const row = sqlite.prepare('SELECT * FROM players WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(row);
});

export default router;