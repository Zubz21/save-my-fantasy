import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import bcrypt from 'bcrypt';
import { sqlite } from './db';

export type SessionUser = {
  id: number;
  email: string;
  username?: string | null;
  plan: string;
  tokenLimit: number;
  tokensUsed: number;
};

passport.serializeUser((user: any, done) => {
  done(null, user.id);
});

passport.deserializeUser((id: number, done) => {
  try {
    const user = sqlite
      .prepare(
        'SELECT id, email, username, plan, tokenLimit, tokensUsed FROM users WHERE id = ?'
      )
      .get(id) as SessionUser | undefined;
    if (!user) return done(null, false);
    done(null, user);
  } catch (e) {
    done(e as any);
  }
});

passport.use(
  new LocalStrategy(
    { usernameField: 'email', passwordField: 'password', session: true },
    (email, password, done) => {
      try {
        const row = sqlite
          .prepare('SELECT * FROM users WHERE email = ?')
          .get(email) as any;
        if (!row) return done(null, false, { message: 'Invalid credentials' });
        const ok = bcrypt.compareSync(password, row.password);
        if (!ok) return done(null, false, { message: 'Invalid credentials' });
        const user: SessionUser = {
          id: row.id,
          email: row.email,
          username: row.username,
          plan: row.plan,
          tokenLimit: row.tokenLimit,
          tokensUsed: row.tokensUsed
        };
        return done(null, user);
      } catch (e) {
        return done(e as any);
      }
    }
  )
);

export function requireAuth(req: any, res: any, next: any) {
  if (req.isAuthenticated && req.isAuthenticated()) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}