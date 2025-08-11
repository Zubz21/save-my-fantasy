import { Router } from 'express';
import passport from 'passport';
import bcrypt from 'bcrypt';
import { sqlite } from '../lib/db';

const router = Router();

router.post('/signup', (req, res) => {
  const { email, password, username } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  const existing = sqlite.prepare('SELECT id FROM users WHERE email = ?').get(email) as any;
  if (existing) return res.status(409).json({ error: 'Email already registered' });

  const hash = bcrypt.hashSync(password, 10);
  const trialEndsAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  const info = sqlite
    .prepare(
      `INSERT INTO users (email, username, password, plan, tokenLimit, tokensUsed, trialEndsAt)
       VALUES (?, ?, ?, 'trial', 200000, 0, ?)`
    )
    .run(email, username || null, hash, trialEndsAt);
  const user = sqlite
    .prepare('SELECT id, email, username, plan, tokenLimit, tokensUsed FROM users WHERE id = ?')
    .get(info.lastInsertRowid) as any;
  // auto-login
  req.login(user, (err) => {
    if (err) return res.status(500).json({ error: 'Login after signup failed' });
    res.json({ user });
  });
});

router.post('/login', (req, res, next) => {
  passport.authenticate('local', (err, user, info) => {
    if (err) return next(err);
    if (!user) return res.status(401).json({ error: info?.message || 'Invalid credentials' });
    req.login(user, (err2) => {
      if (err2) return next(err2);
      res.json({ user });
    });
  })(req, res, next);
});

router.post('/logout', (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    req.session.destroy(() => {
      res.clearCookie('connect.sid');
      res.json({ message: 'Logged out' });
    });
  });
});

router.get('/me', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  res.json({ user: req.user });
});

export default router;