import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import './index.css';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <Toaster position="top-right" toastOptions={{
          style: { borderRadius: 14, background: '#0b1528', color: '#fff', fontSize: 14 },
          success: { iconTheme: { primary: '#22e58b', secondary: '#0b1528' } },
        }} />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
