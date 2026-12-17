import React, { useState } from 'react';
import { useAuth } from './AuthProvider';

export default function LoginScreen() {
  const { signIn, authError, setAuthError } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setAuthError('');
    setSubmitting(true);

    try {
      await signIn(username, password);
    } catch (err) {
      setError(err.message || 'Login failed. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-brand">
          <div className="brandmark">M</div>
          <div>
            <strong>MADRAS</strong>
            <small>HOTEL & APARTMENTS</small>
          </div>
        </div>

        <span className="kicker">STAFF WORKSPACE</span>
        <h1>Welcome back</h1>
        <p>Sign in using the account issued to you by Madras management.</p>

        <label className="auth-field">
          <span>Username</span>
          <input
            type="text"
            autoComplete="username"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Enter your staff username"
          />
        </label>

        <label className="auth-field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
          />
        </label>

        {(error || authError) && (
          <div className="auth-error" role="alert">
            {error || authError}
          </div>
        )}

        <button type="submit" className="primary auth-submit" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign in securely'}
        </button>

        <small className="auth-footer">
          Access is restricted to authorized Madras employees.
          Contact your manager if you cannot access your account.
        </small>
      </form>
    </main>
  );
}
