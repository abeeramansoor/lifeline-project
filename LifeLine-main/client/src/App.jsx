import { AuthProvider } from './context/AuthContext.jsx';
import ServiceWorkerUpdate from './components/ServiceWorkerUpdate.jsx';
import AppRoutes from './routes/AppRoutes.jsx';

export default function App() {
  return (
    <AuthProvider>
      <ServiceWorkerUpdate />
      <AppRoutes />
    </AuthProvider>
  );
}
