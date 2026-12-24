import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { resolveSafeRedirectTarget, useAuth } from './AuthContext';

export const RedirectIfAuthenticated: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (isAuthenticated) {
    const state = location.state as { from?: unknown } | null;
    const target = resolveSafeRedirectTarget(state?.from);
    if (Boolean(user?.must_change_password)) {
      return <Navigate to="/change-password" state={{ from: target }} replace />;
    }
    return <Navigate to={target} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};
