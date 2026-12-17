import React from 'react';
import { useAuth } from './AuthProvider';
import LoginScreen from './LoginScreen';

export default function AuthGate({ children }) {
  const { user, employee, loading, signOut } = useAuth();

  if (loading) {
    return (
      <main className="auth-loading">
        <div className="auth-spinner" />
        <p>Securely loading your Madras workspace...</p>
      </main>
    );
  }

  if (!user) return <LoginScreen />;
  if (!employee || !employee.is_active) return <LoginScreen />;

  return React.cloneElement(children, { employee, onSignOut: signOut });
}
