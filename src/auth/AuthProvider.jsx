import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react';

import { supabase } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const loadEmployee = useCallback(async (authUser) => {
    if (!authUser?.id) {
      setEmployee(null);
      return null;
    }

    const { data, error } = await supabase
      .from('employees')
      .select('id, user_id, full_name, email, username, role, is_active, must_change_password')
      .eq('user_id', authUser.id)
      .maybeSingle();

    if (error) throw error;

    if (!data || !data.is_active) {
      await supabase.auth.signOut();
      setUser(null);
      setEmployee(null);
      throw new Error('This account is not an active Madras employee. Contact the manager.');
    }

    setEmployee(data);
    return data;
  }, []);

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (data.session) {
          const authUser = data.session.user;
          if (mounted) setUser(authUser);
          await loadEmployee(authUser);
        }
      } catch (error) {
        if (mounted) setAuthError(error.message || 'Unable to restore your session.');
      } finally {
        if (mounted) setLoading(false);
      }
    }

    initialize();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;

      setUser(session?.user ?? null);

      if (!session) {
        setEmployee(null);
        return;
      }

      setTimeout(async () => {
        if (!mounted) return;

        try {
          await loadEmployee(session.user);
        } catch (error) {
          if (mounted) setAuthError(error.message || 'Employee verification failed.');
        }
      }, 0);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadEmployee]);

  const signIn = useCallback(async (username, password) => {
    setAuthError('');
    if (!username?.trim()) throw new Error('Username is required.');

    const { data, error } = await supabase.functions.invoke('staff-login', {
      body: {
        username: username.trim(),
        password
      }
    });

    if (error) throw error;
    if (!data?.session?.access_token || !data?.session?.refresh_token) {
      throw new Error(data?.error || 'The login service returned an invalid session.');
    }

    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token
    });
    if (sessionError) throw sessionError;

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error('Authenticated employee could not be restored.');

    try {
      await loadEmployee(userData.user);
      setUser(userData.user);
      return userData.user;
    } catch (profileError) {
      await supabase.auth.signOut();
      throw profileError;
    }
  }, [loadEmployee]);

  const signOut = useCallback(async () => {
    setAuthError('');
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setUser(null);
    setEmployee(null);
  }, []);

  const value = useMemo(() => ({
    user,
    employee,
    loading,
    authError,
    setAuthError,
    signIn,
    signOut
  }), [user, employee, loading, authError, signIn, signOut]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
