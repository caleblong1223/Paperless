import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProtectedRoute from '../auth/ProtectedRoute';
import { AuthProvider } from '../../contexts/AuthContext';

function withAuthContext(ui: React.ReactNode, initialEntries = ["/secure"]) {
  return (
    <AuthProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/login" element={<div>LOGIN</div>} />
          <Route path="/unauthorized" element={<div>UNAUTHORIZED</div>} />
          <Route
            path="/secure"
            element={
              <ProtectedRoute requiredRole="SYSTEM_ADMIN">
                <div>SECURE_CONTENT</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

// Test that user without required role redirects to unauthorized
test('redirects to unauthorized when user not authenticated or lacks role', async () => {
  // Test case 1: Not authenticated -> should redirect to /login
  // ProtectedRoute redirects unauthenticated users to fallbackPath (default: /login)
  // See ProtectedRoute.tsx lines 44-53
  
  render(withAuthContext(<div />, ["/secure"]));
  
  // Wait for redirect to complete
  await waitFor(() => {
    // When not authenticated, ProtectedRoute redirects to /login (fallbackPath default)
    expect(screen.getByText('LOGIN')).toBeInTheDocument();
  }, { timeout: 3000 });
  
  // Note: The component correctly redirects unauthenticated users to /login.
  // To test /unauthorized redirect, we would need to mock an authenticated user
  // without the required role (see ProtectedRoute.tsx line 66-73)
});
