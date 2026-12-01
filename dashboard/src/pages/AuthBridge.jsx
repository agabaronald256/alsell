import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../lib/api';
import useAuthStore, { ADMIN_ROLES } from '../store/auth';

export default function AuthBridge() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { login, setStatus } = useAuthStore();

  useEffect(() => {
    const code = params.get('code');

    if (!code) {
      navigate('/login', { replace: true });
      return;
    }
    window.history.replaceState({}, '', '/auth');

    (async () => {
      try {
        const { user, token } = await api.post('/auth/handoff/redeem', { code });
        login(user, token);
        const status = await api.get('/user/status');
        setStatus(status);

        if (ADMIN_ROLES.includes(status.role)) {
          navigate(status.role === 'superadmin' ? '/admin/overview' : '/admin/listings', { replace: true });
        } else if (status.has_seller_activity) {
          navigate('/seller', { replace: true });
        } else {
          navigate('/buyer', { replace: true });
        }
      } catch {
        useAuthStore.getState().logout();
        navigate('/login', { replace: true });
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ minHeight: '100vh', background: 'var(--black)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 13 }}>Authenticating...</div>
    </div>
  );
}
