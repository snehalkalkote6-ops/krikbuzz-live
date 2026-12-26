import { useCallback, useEffect, useState } from 'react';
import {
  getMe,
  login as apiLogin,
  setUnauthorizedHandler,
  signup as apiSignup,
} from '../lib/api.js';
import { AuthContext } from './authContextValue.js';

const TOKEN_STORAGE_KEY = 'krikbuzz.token';

function readStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

export function AuthProvider({ children }) {
  const [state, setState] = useState(() => {
    const existingToken = readStoredToken();
    return {
      user: null,
      token: existingToken,
      status: existingToken ? 'loading' : 'anonymous',
    };
  });

  const logout = useCallback(() => {
    writeStoredToken(null);
    setState({ user: null, token: null, status: 'anonymous' });
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    const storedToken = readStoredToken();
    if (!storedToken) {
      return;
    }

    const controller = new AbortController();

    getMe({ token: storedToken, signal: controller.signal })
      .then((data) => {
        setState({
          user: data.user,
          token: storedToken,
          status: 'authenticated',
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') {
          return;
        }
        if (err?.status === 401) {
          writeStoredToken(null);
        }
        setState({ user: null, token: null, status: 'anonymous' });
      });

    return () => controller.abort();
  }, []);

  const signup = useCallback(async ({ email, password, name }) => {
    const data = await apiSignup({ email, password, name });
    writeStoredToken(data.token);
    setState({
      user: data.user,
      token: data.token,
      status: 'authenticated',
    });
    return data.user;
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const data = await apiLogin({ email, password });
    writeStoredToken(data.token);
    setState({
      user: data.user,
      token: data.token,
      status: 'authenticated',
    });
    return data.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user: state.user,
        token: state.token,
        status: state.status,
        signup,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
