import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ApolloProvider } from '@apollo/client/react/index.js';
import client from './services/apollo-client';
import RegisterPage from './pages/RegisterPage';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import './index.css';

function App() {
  const user = JSON.parse(localStorage.getItem('user'));

  return (
    <ApolloProvider client={client}>
      <Router>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/"
            element={
              user ? <DashboardPage /> : <Navigate to="/login" />
            }
          />
        </Routes>
      </Router>
    </ApolloProvider>
  );
}

export default App;
