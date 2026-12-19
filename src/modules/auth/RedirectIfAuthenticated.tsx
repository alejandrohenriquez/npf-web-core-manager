import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { resolveSafeRedirectTarget, useAuth } from './AuthContext';

export const RedirectIfAuthenticated: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (isAuthenticated) {
    const state = location.state as { from?: unknown } | null;
    const target = resolveSafeRedirectTarget(state?.from);
    return <Navigate to={target} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};
