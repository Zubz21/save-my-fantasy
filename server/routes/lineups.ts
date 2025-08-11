import { Router } from 'express';
import { requireAuth } from '../lib/auth';
import { sqlite } from '../lib/db';
import OpenAI from 'openai';

const router = Router();

function ensureTokensAvailable(user: any) {
  if (user.tokensUsed >= user.tokenLimit) {
    const err: any = new Error('Token limit reached');
    err.status = 402;
    throw err;
  }
}

router.get('/:leagueId', requireAuth, (req: any, res) => {
  const rows = sqlite
    .prepare('SELECT * FROM lineups WHERE leagueId = ? AND userId = ? ORDER BY createdAt DESC')
    .all(req.params.leagueId, req.user.id);
  res.json(rows);
});

router.post('/', requireAuth, (req: any, res) => {
  const { leagueId, name, players } = req.body || {};
  if (!leagueId || !name) return res.status(400).json({ error: 'leagueId and name required' });
  const info = sqlite
    .prepare('INSERT INTO lineups (userId, leagueId, name, players, isActive) VALUES (?, ?, ?, ?, 0)')
    .run(req.user.id, leagueId, name, JSON.stringify(players || []));
  const row = sqlite.prepare('SELECT * FROM lineups WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(row);
});

router.post('/:id/activate', requireAuth, (req: any, res) => {
  const lineup = sqlite
    .prepare('SELECT * FROM lineups WHERE id = ? AND userId = ?')
    .get(req.params.id, req.user.id);
  if (!lineup) return res.status(404).json({ error: 'Not found' });
  const leagueId = lineup.leagueId;
  sqlite.prepare('UPDATE lineups SET isActive = 0 WHERE leagueId = ? AND userId = ?').run(leagueId, req.user.id);
  sqlite.prepare('UPDATE lineups SET isActive = 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.post('/optimize', requireAuth, async (req: any, res) => {
  const { leagueId, rosterPlayers, strategy } = req.body || {};
  if (!leagueId || !Array.isArray(rosterPlayers)) return res.status(400).json({ error: 'leagueId and rosterPlayers required' });
  ensureTokensAvailable(req.user);

  let tokensUsed = 0;
  let suggestions: any = {
    summary: 'No model response; returning heuristic suggestions',
    start: [],
    sit: [],
    notes: []
  };

  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (apiKey) {
      const openai = new OpenAI({ apiKey });
      const sys = 'You are a fantasy football expert. Provide concise, actionable lineup optimization advice.';
      const userContent = `Roster: ${JSON.stringify(rosterPlayers)}\nStrategy: ${strategy || 'balanced'}. Return a JSON with fields: start[], sit[], notes[], and a one-sentence summary.`;
      const r = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: userContent }
        ],
        response_format: { type: 'json_object' },
        max_tokens: 500
      });
      const txt = r.choices[0]?.message?.content || '{}';
      tokensUsed = (r.usage?.total_tokens as number) || 0;
      suggestions = JSON.parse(txt);
    } else {
      // Fallback heuristic without OpenAI
      tokensUsed = 200;
      const starters = rosterPlayers.filter((p: any) => p.isStarter).map((p: any) => p.playerId);
      suggestions = { start: starters, sit: [], notes: ['OpenAI key missing; using fallback'], summary: 'Fallback suggestions' };
    }
  } catch (e) {
    return res.status(500).json({ error: 'AI error', details: (e as any).message });
  }

  // Persist AI query and token usage
  sqlite
    .prepare('INSERT INTO ai_queries (userId, type, input, output, tokensUsed) VALUES (?, ?, ?, ?, ?)')
    .run(
      req.user.id,
      'lineup',
      JSON.stringify({ leagueId, rosterPlayers, strategy }),
      JSON.stringify(suggestions),
      tokensUsed
    );
  sqlite
    .prepare('UPDATE users SET tokensUsed = tokensUsed + ? WHERE id = ?')
    .run(tokensUsed, req.user.id);

  res.json({ suggestions, tokensUsed });
});

export default router;