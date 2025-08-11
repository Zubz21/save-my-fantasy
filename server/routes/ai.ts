import { Router } from 'express';
import OpenAI from 'openai';
import { requireAuth } from '../lib/auth';
import { sqlite } from '../lib/db';

const router = Router();

function ensureTokensAvailable(user: any) {
  if (user.tokensUsed >= user.tokenLimit) {
    const err: any = new Error('Token limit reached');
    err.status = 402;
    throw err;
  }
}

router.post('/trade-analyze', requireAuth, async (req: any, res) => {
  const { myPlayers = [], targetPlayers = [], context = {} } = req.body || {};
  ensureTokensAvailable(req.user);

  let tokensUsed = 0;
  let result = {
    grade: 'C',
    recommendation: 'hold',
    analysis: 'No analysis available',
    keyPoints: ['OpenAI key missing; using fallback']
  };

  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (apiKey) {
      const openai = new OpenAI({ apiKey });
      const sys = 'You are a fantasy football expert providing concise and data-driven trade analysis.';
      const prompt = {
        myPlayers,
        targetPlayers,
        context
      };
      const r = await openai.chat.completions.create({
        model: 'gpt-4o',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: `Return JSON with fields grade (A-F), recommendation (buy/sell/hold), analysis, keyPoints[]. Input: ${JSON.stringify(prompt)}` }
        ],
        max_tokens: 1000
      });
      const txt = r.choices[0]?.message?.content || '{}';
      tokensUsed = (r.usage?.total_tokens as number) || 0;
      result = JSON.parse(txt);
    } else {
      tokensUsed = 300;
      result = {
        grade: 'B-',
        recommendation: 'hold',
        analysis: 'Heuristic fallback: compare average projection and positional scarcity.',
        keyPoints: ['No OpenAI key set']
      };
    }
  } catch (e) {
    return res.status(500).json({ error: 'AI error', details: (e as any).message });
  }

  sqlite
    .prepare('INSERT INTO ai_queries (userId, type, input, output, tokensUsed) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, 'trade', JSON.stringify({ myPlayers, targetPlayers, context }), JSON.stringify(result), tokensUsed);

  sqlite.prepare('UPDATE users SET tokensUsed = tokensUsed + ? WHERE id = ?').run(tokensUsed, req.user.id);

  res.json({ ...result, tokensUsed });
});

router.post('/lineup-advise', requireAuth, async (req: any, res) => {
  const { roster = [], matchups = [] } = req.body || {};
  ensureTokensAvailable(req.user);

  let tokensUsed = 0;
  let advice = 'No advice available';

  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (apiKey) {
      const openai = new OpenAI({ apiKey });
      const sys = 'You are a fantasy football expert. Provide concise start/sit advice.';
      const r = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: `Roster: ${JSON.stringify(roster)}\nMatchups: ${JSON.stringify(matchups)}\nWrite concise, actionable advice (bulleted).` }
        ],
        max_tokens: 500
      });
      advice = r.choices[0]?.message?.content || advice;
      tokensUsed = (r.usage?.total_tokens as number) || 0;
    } else {
      tokensUsed = 200;
      advice = '- Start your highest-projection players.\n- Monitor injuries and bye weeks.\n- No OpenAI key set; using fallback.';
    }
  } catch (e) {
    return res.status(500).json({ error: 'AI error', details: (e as any).message });
  }

  sqlite
    .prepare('INSERT INTO ai_queries (userId, type, input, output, tokensUsed) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, 'lineup', JSON.stringify({ roster, matchups }), JSON.stringify({ advice }), tokensUsed);

  sqlite.prepare('UPDATE users SET tokensUsed = tokensUsed + ? WHERE id = ?').run(tokensUsed, req.user.id);

  res.json({ advice, tokensUsed });
});

export default router;