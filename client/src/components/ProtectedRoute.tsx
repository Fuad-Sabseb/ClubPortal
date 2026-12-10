import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { GlobalRole } from '../types/auth';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: GlobalRole[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="p-8 max-w-4xl mx-auto space-y-4">
        <div className="h-8 w-48 bg-gray-200 rounded animate-pulse" />
        <div className="h-32 bg-gray-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="max-w-lg mx-auto mt-16 bg-white rounded-xl border border-red-200 p-8 text-center shadow-sm">
        <ShieldAlert className="h-10 w-10 text-red-600 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-gray-900">Access Restricted</h2>
        <p className="mt-1 text-sm text-gray-600">
          Your account role does not have permission to view this page.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
