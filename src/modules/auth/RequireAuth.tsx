import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

interface RequireAuthProps {
  children?: React.ReactNode;
  allowPasswordChange?: boolean;
}

export const RequireAuth: React.FC<RequireAuthProps> = ({
  children,
  allowPasswordChange = false,
}) => {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const mustChangePassword = Boolean(user?.must_change_password);
  if (allowPasswordChange) {
    if (!mustChangePassword) {
      return <Navigate to="/" replace />;
    }
    return children ? <>{children}</> : <Outlet />;
  }

  if (mustChangePassword) {
    return <Navigate to="/change-password" state={{ from: location }} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};
