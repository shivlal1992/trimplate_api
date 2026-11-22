
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Leaf, LockKeyhole } from 'lucide-react';
import { adminLogin } from '../api/api';

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();

    setLoading(true);
    setError('');

    try {
      const response = await adminLogin(email, password);

      sessionStorage.setItem(
        'admin_token',
        response.data.token
      );

      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Invalid email or password'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <div className="login-logo">
          <Leaf size={40} />
        </div>

        <h1>TrimPlate Admin</h1>
        <p>Login to manage customer orders</p>

        {error && (
          <div className="error-box">{error}</div>
        )}

        <label>Email Address</label>
        <input
          type="email"
          placeholder="Enter admin email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <label>Password</label>
        <input
          type="password"
          placeholder="Enter password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <button
          className="primary-btn login-btn"
          type="submit"
          disabled={loading}
        >
          <LockKeyhole size={18} />
          {loading ? 'Signing In...' : 'Login'}
        </button>
      </form>
    </div>
  );
}
