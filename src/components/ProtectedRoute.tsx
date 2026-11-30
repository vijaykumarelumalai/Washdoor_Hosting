import React from 'react';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f4f8ff', color: '#1e3a5f', fontFamily: 'Inter, sans-serif' }}>
        <div>Loading session...</div>
      </div>
    );
  }
  if (!isAuthenticated) return null;
  return children;
}
